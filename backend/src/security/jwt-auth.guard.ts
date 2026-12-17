import { Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity.js';
import { NotAuthenticatedException } from '../exceptions/app.exception.js';
import { ErrorCode } from '../exceptions/error-codes.js';
import { AccessTokenService } from './access-token.service.js';
import type { AuthenticatedRequest } from './authenticated-user.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';
import { workspaceFrom } from './workspace.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accessTokens: AccessTokenService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearerToken(request);
    if (!token) throw new NotAuthenticatedException();

    const payload = await this.accessTokens.verify(token);

    request.tokenExpiresAt = payload.exp ? payload.exp * 1000 : undefined;

    // Relecture en base : désactivation et changement de rôle effectifs immédiatement
    const user = await this.users.findOne({
      where: { id: payload.sub, companyId: payload.cid },
      select: {
        id: true,
        companyId: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        isVerified: true,
        isPlatformAdmin: true,
        company: { id: true, status: true, slug: true },
      },
      relations: { company: true },
    });

    if (!user || !user.isActive || !user.isVerified) {
      throw new NotAuthenticatedException('Compte indisponible.');
    }
    // Suspension effective immédiatement ; le super-admin garde l'accès à sa console.
    if (user.company?.status === 'suspended' && !user.isPlatformAdmin) {
      throw new NotAuthenticatedException(
        "L'accès de votre entreprise est suspendu.",
        ErrorCode.COMPANY_SUSPENDED,
      );
    }

    // Un jeton n'est accepté que depuis l'espace de son entreprise (ou le domaine principal).
    const workspace = workspaceFrom(request.headers);
    if (workspace && user.company?.slug !== workspace) {
      throw new NotAuthenticatedException(
        'Cette session appartient à un autre espace.',
        ErrorCode.WORKSPACE_MISMATCH,
      );
    }

    request.user = {
      id: user.id,
      companyId: user.companyId,
      role: user.role,
      name: user.name,
      email: user.email,
      isPlatformAdmin: user.isPlatformAdmin,
    };
    return true;
  }

  private extractBearerToken(request: AuthenticatedRequest): string | undefined {
    const header = request.headers.authorization;
    if (!header) return undefined;
    const [scheme, token] = header.split(' ');
    return scheme?.toLowerCase() === 'bearer' && token ? token : undefined;
  }
}