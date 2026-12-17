import { Controller, Get, Param } from '@nestjs/common';
import { Public, RateLimit } from '../../security/index.js';
import { CompanyService } from '../../services/company/company.service.js';

/**
 * Habillage public d'un espace (<slug>.tupleo.app) : nom, logo, couleur et statut, lus par la
 * page de connexion avant toute authentification. Rien d'autre n'est exposé.
 */
@Controller('workspaces')
export class WorkspaceController {
  constructor(private readonly company: CompanyService) {}

  @Public()
  @RateLimit({ limit: 60, windowSeconds: 60 })
  @Get(':slug')
  branding(@Param('slug') slug: string) {
    return this.company.branding(slug);
  }
}
