import {
  Controller,
  Get,
  Header,
  HttpStatus,
  Param,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ResourceNotFoundException } from '../exceptions/index.js';
import { Public } from '../security/index.js';
import {
  HEALTH_CHECKS,
  HealthService,
  type HealthCheck,
} from '../services/health/health.service.js';

/**
 * Sondes de santé, publiques, pour la surveillance externe (page de statut Instatus).
 * - `GET /health` : le processus répond (vivacité), sans rien vérifier d'autre.
 * - `GET /health/ready` : l'application peut servir (base de données + stockage) ; 503 sinon.
 * - `GET /health/ready/:check` : un seul élément, pour un composant de la page de statut.
 */
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Public()
  @Header('Cache-Control', 'no-store')
  @Get()
  check() {
    return { status: 'ok' };
  }

  @Public()
  @Header('Cache-Control', 'no-store')
  @Get('ready')
  ready(@Res({ passthrough: true }) response: Response) {
    return this.respond(response);
  }

  @Public()
  @Header('Cache-Control', 'no-store')
  @Get('ready/:check')
  readyOne(
    @Param('check') check: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (!(HEALTH_CHECKS as readonly string[]).includes(check)) {
      throw new ResourceNotFoundException('Sonde');
    }
    return this.respond(response, check as HealthCheck);
  }

  private async respond(response: Response, only?: HealthCheck) {
    const { ok, checks } = await this.health.run(only);
    response.status(ok ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return { status: ok ? 'ok' : 'error', checks };
  }
}
