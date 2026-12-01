import { Controller, Delete, Get, HttpCode, Query } from '@nestjs/common';
import { RecentQueryDto } from '../../dto/shortcuts/recent.dto.js';
import { CurrentUser } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { RecentViewService } from '../../services/shortcuts/recent-view.service.js';

@Controller('recent')
export class RecentController {
  constructor(private readonly recents: RecentViewService) {}

  /** Objets consultés récemment : l'enregistrement est automatique (@TrackView sur les fiches). */
  @Get('views')
  views(@CurrentUser() viewer: AuthenticatedUser, @Query() query: RecentQueryDto) {
    return this.recents.views(viewer, query.limit);
  }

  /** Mes créations et modifications récentes (objets audités, 90 jours). */
  @Get('edits')
  edits(@CurrentUser() viewer: AuthenticatedUser, @Query() query: RecentQueryDto) {
    return this.recents.edits(viewer, query.limit);
  }

  /** « Reprendre là où j'en étais » : les 5 derniers objets consultés ou modifiés. */
  @Get('resume')
  resume(@CurrentUser() viewer: AuthenticatedUser) {
    return this.recents.resume(viewer);
  }

  /** Vide mon historique de consultation. */
  @HttpCode(204)
  @Delete('views')
  clear(@CurrentUser() viewer: AuthenticatedUser) {
    return this.recents.clear(viewer);
  }
}