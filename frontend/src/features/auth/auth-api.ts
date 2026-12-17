import { api } from '@/api/client';
import { unwrap, unwrapVoid } from '@/api/unwrap';
import type { components } from '@/api/schema';

type Schemas = components['schemas'];
export type LoginInput = Schemas['LoginDto'];
export type ChangePasswordInput = Schemas['ChangePasswordDto'];
export type EmailChangeInput = Schemas['RequestEmailChangeDto'];
export type SessionInfo = Schemas['Session'];
/** Le jeton de rafraîchissement n'y figure pas : il vit dans un cookie httpOnly posé par le serveur. */
export type Tokens = Schemas['SessionTokens'];

export const authApi = {
  async login(body: LoginInput): Promise<Tokens> {
    return unwrap(await api.POST('/auth/login', { body }));
  },
  /** Sans corps : le navigateur joint le cookie httpOnly (credentials: 'include' sur /auth/*). */
  async refresh(): Promise<Tokens> {
    return unwrap(await api.POST('/auth/refresh'));
  },
  async logout(): Promise<void> {
    unwrapVoid(await api.POST('/auth/logout'));
  },
  async resendVerification(email: string): Promise<void> {
    unwrap(await api.POST('/auth/resend-verification', { body: { email } }));
  },
  async logoutAll(): Promise<void> {
    unwrapVoid(await api.POST('/auth/logout-all'));
  },
  async verifyEmail(token: string): Promise<void> {
    unwrap(await api.POST('/auth/verify-email', { body: { token } }));
  },
  async forgotPassword(email: string): Promise<void> {
    unwrap(await api.POST('/auth/forgot-password', { body: { email } }));
  },
  async resetPassword(token: string, newPassword: string): Promise<void> {
    unwrap(await api.POST('/auth/reset-password', { body: { token, new_password: newPassword } }));
  },
  async acceptInvitation(token: string, password: string): Promise<void> {
    unwrap(await api.POST('/auth/accept-invitation', { body: { token, password } }));
  },
  async changePassword(body: ChangePasswordInput): Promise<void> {
    unwrap(await api.POST('/auth/change-password', { body }));
  },
  async requestEmailChange(body: EmailChangeInput) {
    return unwrap(await api.POST('/auth/email-change', { body }));
  },
  async cancelEmailChange(): Promise<void> {
    unwrapVoid(await api.DELETE('/auth/email-change'));
  },
  async confirmEmailChange(token: string) {
    return unwrap(await api.POST('/auth/email-change/confirm', { body: { token } }));
  },
  async sessions(): Promise<SessionInfo[]> {
    return unwrap(await api.GET('/auth/sessions'));
  },
  async revokeSession(sessionId: string): Promise<void> {
    unwrapVoid(await api.DELETE('/auth/sessions/{sessionId}', { params: { path: { sessionId } } }));
  },
  async me() {
    return unwrap(await api.GET('/me'));
  },
};
