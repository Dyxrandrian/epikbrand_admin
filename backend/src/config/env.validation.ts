const REQUIRED = [
  'DB_HOST',
  'DB_PORT',
  'DB_USERNAME',
  'DB_PASSWORD',
  'DB_NAME',
  'JWT_ACCESS_SECRET',
];

const R2_REQUIRED = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
];
const SMTP_REQUIRED = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];

export function validateEnv(env: Record<string, unknown>) {
  /** Les variables d'environnement sont des chaînes ; une valeur absente vaut « ». */
  const text = (key: string): string => {
    const value = env[key];
    return typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value);
  };

  const missing = REQUIRED.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Variables d'environnement manquantes : ${missing.join(', ')}`,
    );
  }

  const secret = text('JWT_ACCESS_SECRET');
  if (secret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET doit contenir au moins 32 caractères.');
  }

  const driver = text('STORAGE_DRIVER') || 'local';
  if (driver !== 'local' && driver !== 'r2') {
    throw new Error('STORAGE_DRIVER doit valoir « local » ou « r2 ».');
  }
  if (driver === 'r2') {
    const missingR2 = R2_REQUIRED.filter((key) => !env[key]);
    if (missingR2.length > 0) {
      throw new Error(`STORAGE_DRIVER=r2 exige : ${missingR2.join(', ')}`);
    }
  }

  const proxySecret = text('PROXY_SECRET').trim();
  if (proxySecret !== '' && proxySecret.length < 32) {
    throw new Error('PROXY_SECRET doit contenir au moins 32 caractères.');
  }
  if (!['', 'true', 'false'].includes(text('DB_SSL').trim().toLowerCase())) {
    throw new Error('DB_SSL doit valoir « true » ou « false ».');
  }

  const mailDriver = text('MAIL_DRIVER') || 'console';
  if (mailDriver !== 'console' && mailDriver !== 'smtp') {
    throw new Error('MAIL_DRIVER doit valoir « console » ou « smtp ».');
  }
  if (mailDriver === 'smtp') {
    const missingSmtp = SMTP_REQUIRED.filter((key) => !env[key]);
    if (missingSmtp.length > 0) {
      throw new Error(`MAIL_DRIVER=smtp exige : ${missingSmtp.join(', ')}`);
    }
  }

  const sameSite = text('REFRESH_COOKIE_SAMESITE') || 'strict';
  if (!['strict', 'lax', 'none'].includes(sameSite)) {
    throw new Error(
      'REFRESH_COOKIE_SAMESITE doit valoir « strict », « lax » ou « none ».',
    );
  }
  const cookieSecure = env.REFRESH_COOKIE_SECURE;
  if (
    cookieSecure !== undefined &&
    cookieSecure !== '' &&
    cookieSecure !== 'true' &&
    cookieSecure !== 'false'
  ) {
    throw new Error('REFRESH_COOKIE_SECURE doit valoir « true » ou « false ».');
  }
  const secureEffective = cookieSecure
    ? cookieSecure === 'true'
    : env.NODE_ENV === 'production';
  if (sameSite === 'none' && !secureEffective) {
    throw new Error(
      'REFRESH_COOKIE_SAMESITE=none exige un cookie sécurisé (REFRESH_COOKIE_SECURE=true).',
    );
  }

  const runAt = text('JOBS_RUN_AT');
  if (runAt !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(runAt)) {
    throw new Error(
      'JOBS_RUN_AT doit être une heure au format HH:MM (exemple : 06:00).',
    );
  }
  for (const key of [
    'TRASH_RETENTION_DAYS',
    'NOTIFICATION_RETENTION_DAYS',
    'AUDIT_RETENTION_DAYS',
  ]) {
    const value = text(key);
    if (value !== '' && !/^\d+$/.test(value)) {
      throw new Error(
        `${key} doit être un nombre entier de jours (0 pour désactiver).`,
      );
    }
  }
  const ttl = text('DASHBOARD_CACHE_TTL_SECONDS');
  if (ttl !== '' && !/^\d+$/.test(ttl)) {
    throw new Error(
      'DASHBOARD_CACHE_TTL_SECONDS doit être un nombre entier de secondes (0 pour désactiver).',
    );
  }

  return env;
}
