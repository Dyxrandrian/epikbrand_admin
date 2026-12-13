import { Logger, ValidationPipe } from '@nestjs/common';
import { API_PREFIX } from './config/api-prefix.js';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import {
  AllExceptionsFilter,
  validationExceptionFactory,
} from './exceptions/index.js';
import { ResponseInterceptor } from './interceptors/response.interceptor.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  // Les articles peuvent peser jusqu'à 1 Mo de JSON : limite relevée (100 ko par défaut)
  app.useBodyParser('json', { limit: '2mb' });


  // Derrière un proxy, req.ip doit venir de X-Forwarded-For (limitation de débit, audit)
  const trustProxy = config.get<string>('TRUST_PROXY')?.trim();
  if (trustProxy) {
    app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
  }

  app.setGlobalPrefix(API_PREFIX);

  const origins = (config.get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origins.length ? origins : false,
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

  const port = config.get<number>('PORT') ?? 3000;

  if (config.get<string>('API_DOCS_ENABLED') === 'true') {
    const document = parse(readFileSync(join(process.cwd(), 'docs', 'openapi.yaml'), 'utf8'));
    app.use(
      '/api/docs',
      swaggerUi.serve,
      swaggerUi.setup(document, {
        customSiteTitle: 'EpikBrand — API',
        swaggerOptions: { persistAuthorization: true, displayRequestDuration: true },
      }),
    );
  }
  
  app.use(helmet());

  await app.listen(port);
  Logger.log(`API démarrée sur http://localhost:${port}/api/v1`, 'Bootstrap');
}
bootstrap();