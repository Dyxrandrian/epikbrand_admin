import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  AcceptInvitationDto,
  ChangePasswordDto,
  EmailDto,
  InviteUserDto,
  LoginDto,
  RegisterCompanyDto,
  RequestEmailChangeDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from '../../dto/auth/index.js';
import { uuidPipe } from '../../dto/index.js';
import { UserRole } from '../../enums/app.enums.js';
import {
  ClientMeta,
  CurrentUser,
  Public,
  RateLimit,
  Roles,
} from '../../security/index.js';
import type {
  AuthenticatedUser,
  ClientMetadata,
} from '../../security/index.js';
import { AccountService } from '../../services/auth/account.service.js';
import { AuthService } from '../../services/auth/auth.service.js';
import { InvitationService } from '../../services/auth/invitation.service.js';
import { RefreshCookieService } from '../../services/auth/refresh-cookie.service.js';
import type { SessionTokens } from '../../services/auth/session.service.js';
import { NotAuthenticatedException } from '../../exceptions/index.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly account: AccountService,
    private readonly invitations: InvitationService,
    private readonly refreshCookie: RefreshCookieService,
  ) {}

  /** Le jeton de rafraîchissement part dans le cookie httpOnly, jamais dans le corps de la réponse. */
  private withCookie<T extends SessionTokens>(
    response: Response,
    tokens: T,
  ): Omit<T, 'refresh_token'> {
    const { refresh_token: refreshToken, ...body } = tokens;
    this.refreshCookie.set(response, refreshToken);
    return body;
  }

  // ---------- Publiques ----------

  @Public()
  @RateLimit({ limit: 5, windowSeconds: 3600 })
  @Post('register')
  register(@Body() dto: RegisterCompanyDto) {
    return this.auth.registerCompany(dto);
  }

  @Public()
  @RateLimit({ limit: 10, windowSeconds: 900 })
  @HttpCode(200)
  @Post('verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyEmail(dto);
  }

  @Public()
  @RateLimit({ limit: 5, windowSeconds: 900 })
  @HttpCode(200)
  @Post('resend-verification')
  resendVerification(@Body() dto: EmailDto) {
    return this.account.resendVerification(dto);
  }

  @Public()
  @RateLimit({ limit: 10, windowSeconds: 60 })
  @HttpCode(200)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @ClientMeta() meta: ClientMetadata,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.withCookie(response, await this.auth.login(dto, meta));
  }

  @Public()
  @RateLimit({ limit: 30, windowSeconds: 60 })
  @HttpCode(200)
  @Post('refresh')
  async refresh(
    @Req() request: Request,
    @ClientMeta() meta: ClientMetadata,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = this.refreshCookie.read(request);
    try {
      if (!token)
        throw new NotAuthenticatedException(
          'Session invalide, veuillez vous reconnecter.',
        );
      return this.withCookie(response, await this.auth.refresh(token, meta));
    } catch (error) {
      // Jeton refusé : on efface le cookie. Une panne (5xx) le laisse en place pour un nouvel essai.
      if (error instanceof NotAuthenticatedException)
        this.refreshCookie.clear(response);
      throw error;
    }
  }

  @Public()
  @RateLimit({ limit: 30, windowSeconds: 60 })
  @HttpCode(204)
  @Post('logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = this.refreshCookie.read(request);
    this.refreshCookie.clear(response);
    if (token) await this.auth.logout(token);
  }

  @Public()
  @RateLimit({ limit: 5, windowSeconds: 900 })
  @HttpCode(200)
  @Post('forgot-password')
  forgotPassword(@Body() dto: EmailDto) {
    return this.account.forgotPassword(dto);
  }

  @Public()
  @RateLimit({ limit: 10, windowSeconds: 900 })
  @HttpCode(200)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.account.resetPassword(dto);
  }

  @Public()
  @RateLimit({ limit: 10, windowSeconds: 900 })
  @HttpCode(200)
  @Post('accept-invitation')
  acceptInvitation(@Body() dto: AcceptInvitationDto) {
    return this.invitations.accept(dto);
  }

  // ---------- Utilisateur connecté ----------

  @HttpCode(204)
  @Post('logout-all')
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.refreshCookie.clear(response);
    await this.auth.logoutAll(user.id);
  }

  @RateLimit({ limit: 5, windowSeconds: 900, scope: 'user' })
  @HttpCode(200)
  @Post('change-password')
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.account.changePassword(user.id, dto);
  }

  @RateLimit({ limit: 5, windowSeconds: 3600, scope: 'user' })
  @HttpCode(200)
  @Post('email-change')
  requestEmailChange(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestEmailChangeDto,
  ) {
    return this.account.requestEmailChange(user.id, dto);
  }

  @HttpCode(204)
  @Delete('email-change')
  cancelEmailChange(@CurrentUser() user: AuthenticatedUser) {
    return this.account.cancelEmailChange(user.id);
  }

  @Public()
  @RateLimit({ limit: 10, windowSeconds: 900, scope: 'ip' })
  @HttpCode(200)
  @Post('email-change/confirm')
  confirmEmailChange(@Body() dto: VerifyEmailDto) {
    return this.account.confirmEmailChange(dto.token);
  }

  @Get('sessions')
  sessions(@CurrentUser() user: AuthenticatedUser) {
    return this.account.listSessions(user.id);
  }

  @HttpCode(204)
  @Delete('sessions/:sessionId')
  revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', uuidPipe('sessionId')) sessionId: string,
  ) {
    return this.account.revokeSession(user.id, sessionId);
  }

  // ---------- Admin ----------

  @Roles(UserRole.ADMIN)
  @RateLimit({ limit: 30, windowSeconds: 3600, scope: 'user' })
  @Post('invitations')
  invite(@CurrentUser() admin: AuthenticatedUser, @Body() dto: InviteUserDto) {
    return this.invitations.invite(admin, dto);
  }

  @Roles(UserRole.ADMIN)
  @RateLimit({ limit: 30, windowSeconds: 3600, scope: 'user' })
  @HttpCode(200)
  @Post('invitations/:userId/resend')
  resendInvitation(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('userId', uuidPipe('userId')) userId: string,
  ) {
    return this.invitations.resend(admin, userId);
  }
}
