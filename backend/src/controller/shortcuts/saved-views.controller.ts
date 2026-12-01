import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { uuidPipe } from '../../dto/index.js';
import {
  CreateSavedViewDto,
  SavedViewListQueryDto,
  UpdateSavedViewDto,
} from '../../dto/shortcuts/saved-view.dto.js';
import { CurrentUser } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { SavedViewService } from '../../services/shortcuts/saved-view.service.js';

@Controller('saved-views')
export class SavedViewsController {
  constructor(private readonly views: SavedViewService) {}

  @Get()
  list(@CurrentUser() viewer: AuthenticatedUser, @Query() query: SavedViewListQueryDto) {
    return this.views.list(viewer, query);
  }

  @Post()
  create(@CurrentUser() viewer: AuthenticatedUser, @Body() dto: CreateSavedViewDto) {
    return this.views.create(viewer, dto);
  }

  // ----- Routes statiques : AVANT ':id' -----

  /** Filtres, tris et colonnes acceptés par chaque liste : de quoi construire l'éditeur de vues. */
  @Get('resources')
  resources(@CurrentUser() viewer: AuthenticatedUser) {
    return this.views.resources(viewer);
  }

  /** Ma vue par défaut de chaque liste. */
  @Get('defaults')
  defaults(@CurrentUser() viewer: AuthenticatedUser) {
    return this.views.defaults(viewer);
  }

  @Get(':id')
  get(@CurrentUser() viewer: AuthenticatedUser, @Param('id', uuidPipe('id')) id: string) {
    return this.views.get(viewer, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() viewer: AuthenticatedUser,
    @Param('id', uuidPipe('id')) id: string,
    @Body() dto: UpdateSavedViewDto,
  ) {
    return this.views.update(viewer, id, dto);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() viewer: AuthenticatedUser, @Param('id', uuidPipe('id')) id: string) {
    return this.views.remove(viewer, id);
  }
}