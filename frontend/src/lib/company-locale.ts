import type { components } from '@/api/schema';

type CompanySettings = components['schemas']['CompanySettings'];

export interface CompanyLocale {
  /** Langue d'affichage des nombres et des dates. */
  locale: string;
  /** Devise de l'entreprise (ISO 4217). */
  currency: string;
  /** Fuseau IANA de l'entreprise : les horodatages s'y affichent, pas dans celui du navigateur (R27). */
  timeZone: string;
}

/** Mêmes valeurs par défaut que la table `companies` du backend. */
export const DEFAULT_COMPANY_LOCALE: CompanyLocale = Object.freeze({
  locale: 'fr-FR',
  currency: 'MGA',
  timeZone: 'Indian/Antananarivo',
});

let current: CompanyLocale = DEFAULT_COMPANY_LOCALE;

export function getCompanyLocale(): CompanyLocale {
  return current;
}

function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

function isValidCurrency(currency: string): boolean {
  if (!/^[A-Z]{3}$/.test(currency)) return false;
  try {
    new Intl.NumberFormat('en', { style: 'currency', currency });
    return true;
  } catch {
    return false;
  }
}

/**
 * À appeler dès que les réglages de l'entreprise sont connus (GET /company/settings).
 * Une valeur absente ou invalide garde la valeur par défaut.
 */
export function setCompanyLocale(
  settings: Pick<CompanySettings, 'default_currency' | 'timezone'>,
): void {
  const currency = settings.default_currency?.toUpperCase();
  const timeZone = settings.timezone ?? undefined;
  current = Object.freeze({
    locale: DEFAULT_COMPANY_LOCALE.locale,
    currency: currency && isValidCurrency(currency) ? currency : DEFAULT_COMPANY_LOCALE.currency,
    timeZone: timeZone && isValidTimeZone(timeZone) ? timeZone : DEFAULT_COMPANY_LOCALE.timeZone,
  });
}

export function resetCompanyLocale(): void {
  current = DEFAULT_COMPANY_LOCALE;
}
