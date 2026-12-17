import { Injectable, Logger } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import type { EntityManager } from 'typeorm';
import type {
  AddPlatformAdminDto,
  UpdatePlatformAdminDto,
} from '../../dto/platform/platform-company.dto.js';
import { Company } from '../../entities/company.entity.js';
import { RefreshToken } from '../../entities/refresh-token.entity.js';
import { User } from '../../entities/user.entity.js';
import { UserRole, UserTokenPurpose } from '../../enums/app.enums.js';
import { AuditAction, AuditEntityType } from '../../enums/audit.enums.js';
import {
  BusinessRuleException,
  ConflictAppException,
  ErrorCode,
  ResourceNotFoundException,
} from '../../exceptions/index.js';
import { INVITATION_TTL_DAYS } from '../../security/index.js';
import { AuditService } from '../audit/audit.service.js';
import { UserTokenService } from '../auth/user-token.service.js';
import { MailService } from '../mail/mail.service.js';

export function toPlatformAdmin(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    is_active: user.isActive,
    invitation_pending: user.passwordHash === null,
    last_login_at: user.lastLoginAt,
    created_at: user.createdAt,
  };
}

const ADMIN_FIELDS = {
  id: true,
  companyId: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  passwordHash: true,
  lastLoginAt: true,
  createdAt: true,
} as const;

/**
 * Administrateurs d'une entreprise, vus de la console du super-admin : ajout par invitation,
 * correction d'adresse avant activation, retrait ou désactivation. Jamais de suppression
 * (l'historique de l'entreprise reste intact) ni de changement d'adresse d'un compte actif.
 * Tout est tracé dans le journal de l'entreprise, sans nommer le super-admin (« Système »).
 */
@Injectable()
export class PlatformAdminService {
  private readonly logger = new Logger(PlatformAdminService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly userTokens: UserTokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  async list(companyId: string) {
    await this.company(companyId);
    const admins = await this.dataSource.manager.find(User, {
      where: { companyId, role: UserRole.ADMIN },
      select: ADMIN_FIELDS,
      order: { isActive: 'DESC', createdAt: 'ASC' },
    });
    return admins.map(toPlatformAdmin);
  }

  async add(companyId: string, dto: AddPlatformAdminDto) {
    const company = await this.company(companyId);
    await this.assertEmailFree(this.dataSource.manager, dto.email);

    const { admin, token } = await this.dataSource.transaction(
      async (manager) => {
        const admin = await manager.save(
          manager.create(User, {
            companyId,
            name: dto.name,
            email: dto.email,
            passwordHash: null,
            role: UserRole.ADMIN,
            isActive: true,
            isVerified: false,
          }),
        );
        await manager.query(
          'INSERT INTO user_preferences (user_id) VALUES ($1)',
          [admin.id],
        );
        const token = await this.invite(manager, admin.id);
        await this.trace(
          manager,
          companyId,
          AuditAction.CREATE,
          admin.id,
          null,
          {
            name: admin.name,
            email: admin.email,
            role: admin.role,
          },
        );
        return { admin, token };
      },
    );

    this.sendInvitation(admin.email, admin.name, company.name, token);
    return toPlatformAdmin(admin);
  }

  async update(companyId: string, userId: string, dto: UpdatePlatformAdminDto) {
    const company = await this.company(companyId);

    const result = await this.dataSource.transaction(async (manager) => {
      const admin = await manager.findOne(User, {
        where: { id: userId, companyId, role: UserRole.ADMIN },
        select: ADMIN_FIELDS,
        lock: { mode: 'pessimistic_write' },
      });
      if (!admin) throw new ResourceNotFoundException('Administrateur');

      const before = {
        email: admin.email,
        role: admin.role,
        is_active: admin.isActive,
      };
      let token: string | null = null;

      if (dto.email !== undefined && (dto.email !== admin.email || admin.passwordHash === null)) {
        // Seulement avant activation : changer l'adresse d'un compte actif reviendrait à s'en emparer.
        // Même adresse sur un compte en attente : l'invitation est simplement renvoyée.
        if (admin.passwordHash !== null) {
          throw new ConflictAppException(
            'Ce compte est déjà activé : seul son titulaire peut changer son adresse (Sécurité du compte). Ajoutez plutôt un nouvel administrateur.',
            ErrorCode.INVALID_STATE,
          );
        }
        await this.assertEmailFree(manager, dto.email, admin.id);
        admin.email = dto.email;
        token = await this.invite(manager, admin.id); // l'ancien lien ne marche plus
      }

      const leaves = dto.role !== undefined || dto.is_active === false;
      if (leaves && admin.isActive)
        await this.assertAnotherActiveAdmin(manager, companyId, admin.id);

      if (dto.role !== undefined) admin.role = dto.role as UserRole;
      if (dto.is_active !== undefined) admin.isActive = dto.is_active;

      await manager.update(
        User,
        { id: admin.id },
        { email: admin.email, role: admin.role, isActive: admin.isActive },
      );
      if (
        dto.is_active === false ||
        (dto.role !== undefined && before.role !== admin.role)
      ) {
        // Désactivé ou rôle réduit : ses sessions sont fermées.
        await manager.update(
          RefreshToken,
          { userId: admin.id, revokedAt: IsNull() },
          { revokedAt: new Date() },
        );
      }

      const after = {
        email: admin.email,
        role: admin.role,
        is_active: admin.isActive,
      };
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        await this.trace(
          manager,
          companyId,
          AuditAction.UPDATE,
          admin.id,
          before,
          after,
        );
      }
      return { admin, token };
    });

    if (result.token) {
      this.sendInvitation(
        result.admin.email,
        result.admin.name,
        company.name,
        result.token,
      );
    }
    return toPlatformAdmin(result.admin);
  }

  private async company(id: string) {
    const company = await this.dataSource.manager.findOne(Company, {
      where: { id },
      select: { id: true, name: true },
    });
    if (!company) throw new ResourceNotFoundException('Entreprise');
    return company;
  }

  private invite(manager: EntityManager, userId: string) {
    return this.userTokens.issue(
      manager,
      userId,
      UserTokenPurpose.INVITATION,
      INVITATION_TTL_DAYS * 86_400_000,
    );
  }

  private async assertEmailFree(
    manager: EntityManager,
    email: string,
    exceptId?: string,
  ) {
    const taken = await manager.findOne(User, {
      where: { email },
      select: { id: true },
    });
    if (taken && taken.id !== exceptId) {
      throw new ConflictAppException(
        'Un compte existe déjà avec cette adresse e-mail.',
        ErrorCode.DUPLICATE_RESOURCE,
        { field: 'email' },
      );
    }
  }

  /** Même règle que dans l'entreprise : il reste toujours un autre administrateur actif. */
  private async assertAnotherActiveAdmin(
    manager: EntityManager,
    companyId: string,
    targetId: string,
  ) {
    // FOR UPDATE ne se combine pas avec COUNT : on verrouille les lignes, puis on compte.
    const others = await manager
      .createQueryBuilder(User, 'u')
      .select('u.id')
      .where('u.companyId = :companyId', { companyId })
      .andWhere('u.role = :role', { role: UserRole.ADMIN })
      .andWhere('u.isActive = true')
      .andWhere('u.id <> :targetId', { targetId })
      .setLock('pessimistic_write')
      .getMany();
    if (others.length === 0) {
      throw new BusinessRuleException(
        "Opération impossible : l'entreprise doit conserver au moins un administrateur actif.",
        ErrorCode.LAST_ADMIN,
      );
    }
  }

  private trace(
    manager: EntityManager,
    companyId: string,
    action: AuditAction,
    userId: string,
    before: Record<string, unknown> | null,
    after: Record<string, unknown>,
  ) {
    return this.audit.record(
      {
        action,
        entityType: AuditEntityType.USER,
        entityId: userId,
        companyId,
        userId: null,
        ip: null,
        changes: {
          ...(before ? { before } : {}),
          after: { ...after, by: 'platform' },
        },
      },
      manager,
    );
  }

  private sendInvitation(
    email: string,
    name: string,
    companyName: string,
    token: string,
  ) {
    void this.mail
      .sendInvitation(email, name, 'Tupleo', companyName, token)
      .catch((error: unknown) =>
        this.logger.error("Échec d'envoi de l'invitation", error as Error),
      );
  }
}
