import type { components } from '@/api/schema';

/** Données de test typées d'après le contrat : un champ inconnu ou mal typé ne compile pas. */
type Schemas = components['schemas'];

export const IDS = {
  company: '4d41a47c-ffaa-42c8-bd33-a0c4dfd72551',
  admin: '75304bc2-2bfe-4d16-a808-44472ae9b07e',
  manager: '0b7a0c4e-6f0e-4a59-9f4a-0c51d0f2a6b1',
  session: '1f8d3c62-1d8b-4c34-8e0b-5b3a7e1d9c20',
} as const;

const NOW = '2026-12-17T09:00:00.000Z';

export function profile(overrides: Partial<Schemas['Profile']> = {}): Schemas['Profile'] {
  return {
    id: IDS.admin,
    company_id: IDS.company,
    name: 'Aina Rakoto',
    email: 'aina@exemple.test',
    role: 'admin',
    avatar_url: null,
    job_title: 'Gérante',
    is_verified: true,
    phone: null,
    address: null,
    matricule: null,
    last_login_at: NOW,
    created_at: NOW,
    is_platform_admin: false,
    pending_email: null,
    ...overrides,
  };
}

export function sessionTokens(
  overrides: Partial<Schemas['SessionTokens']> = {},
): Schemas['SessionTokens'] {
  return {
    access_token: 'jeton-de-test',
    token_type: 'Bearer',
    expires_in: 900,
    session_id: IDS.session,
    ...overrides,
  };
}

export function companyProfile(
  overrides: Partial<Schemas['CompanyProfile']> = {},
): Schemas['CompanyProfile'] {
  return {
    id: IDS.company,
    name: 'Atelier Test',
    logo_url: null,
    brand_color: null,
    cover_url: null,
    bio: null,
    website_url: null,
    address: null,
    phone: null,
    tax_info: null,
    nif: null,
    stat: null,
    rcs: null,
    bank_name: null,
    bank_account_holder: null,
    bank_account_number: null,
    bank_swift: null,
    mobile_money_details: null,
    invoice_footer: null,
    created_at: NOW,
    ...overrides,
  };
}

export function companyUsage(
  overrides: Partial<Schemas['CompanyUsage']> = {},
): Schemas['CompanyUsage'] {
  return {
    active_users: 1,
    total_users: 1,
    storage_used_bytes: 0,
    storage_quota_bytes: 5_368_709_120,
    storage_used_percent: 0,
    ...overrides,
  };
}

/** Page vide d'une liste paginée, avec seulement le total (pour les compteurs). */
export const emptyPage = (total = 0, meta: Record<string, unknown> = {}) => ({
  data: [],
  meta: { total, page: 1, per_page: 1, total_pages: Math.max(1, total), ...meta },
});
