import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';
import { API_PREFIX } from './config/api-prefix.js';
import { AllExceptionsFilter, validationExceptionFactory } from './exceptions/index.js';
import { proxyClientIp } from './security/proxy-client-ip.js';
import { ResponseInterceptor } from './interceptors/response.interceptor.js';

/** Origine autorisée : une origine configurée, ou l'un de ses sous-domaines d'espace (3 à 40 caractères). */
function corsOrigin(origins: readonly string[]) {
  const allowed = origins.map((origin) => {
    try {
      return new URL(origin);
    } catch {
      return null;
    }
  });
  return (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) => {
    if (!origin) return callback(null, false);
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      return callback(null, false);
    }
    const ok = allowed.some(
      (base) =>
        base !== null &&
        base.protocol === url.protocol &&
        base.port === url.port &&
        (url.hostname === base.hostname ||
          (url.hostname.endsWith(`.${base.hostname}`) &&
            /^[a-z0-9-]{3,40}$/.test(url.hostname.slice(0, -base.hostname.length - 1)))),
    );
    callback(null, ok);
  };
}

/**
 * Configuration de l'application, partagée par le serveur (main.ts) et les tests d'API : les tests
 * passent par exactement les mêmes préfixe, validation, filtres et en-têtes que la production.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get(ConfigService);
  // Les articles peuvent peser jusqu'à 1 Mo de JSON : limite relevée (100 ko par défaut)
  app.useBodyParser('json', { limit: '2mb' });

  // Derrière un proxy, req.ip doit venir de X-Forwarded-For (limitation de débit, audit)
  const trustProxy = config.get<string>('TRUST_PROXY')?.trim();
  if (trustProxy) {
    app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
  }

  // Derrière le relais /api du frontend : adresse du visiteur transmise avec un secret partagé
  const proxySecret = config.get<string>('PROXY_SECRET')?.trim();
  if (proxySecret) app.use(proxyClientIp(proxySecret));

  app.setGlobalPrefix(API_PREFIX);

  const origins = (config.get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origins.length ? corsOrigin(origins) : false,
    credentials: true,
    exposedHeaders: ['Retry-After', 'Idempotent-Replayed', 'Content-Disposition'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  app.enableShutdownHooks();

  if (config.get<string>('API_DOCS_ENABLED') === 'true') {
    const document = parse(readFileSync(join(process.cwd(), 'docs', 'openapi.yaml'), 'utf8'));
    app.use(
      '/api/docs',
      swaggerUi.serve,
      swaggerUi.setup(document, {
        customSiteTitle: 'Tupleo — API',
        swaggerOptions: { persistAuthorization: true, displayRequestDuration: true },
      }),
    );
  }

  app.use(helmet());
}
