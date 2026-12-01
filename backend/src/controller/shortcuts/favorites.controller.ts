import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ShortcutTypePipe, uuidPipe } from '../../dto/uuid-pipe.js';
import {
  FavoriteCheckQueryDto,
  FavoriteRefDto,
  ReorderFavoritesDto,
} from '../../dto/shortcuts/favorites.dto.js';
import type { ShortcutEntityType } from '../../enums/shortcut.enums.js';
import { CurrentUser } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { FavoritesService } from '../../services/shortcuts/favorites.service.js';

@Controller('favorites')
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  @Get()
  list(@CurrentUser() viewer: AuthenticatedUser) {
    return this.favorites.list(viewer);
  }

  // Idempotent : épingler un objet déjà épinglé renvoie le favori existant
  @HttpCode(200)
  @Post()
  add(@CurrentUser() viewer: AuthenticatedUser, @Body() dto: FavoriteRefDto) {
    return this.favorites.add(viewer, dto);
  }

  // ----- Routes statiques : AVANT celles à paramètres -----

  @Get('check')
  check(@CurrentUser() viewer: AuthenticatedUser, @Query() query: FavoriteCheckQueryDto) {
    return this.favorites.check(viewer, query);
  }

  @Get('dashboards')
  dashboards(@CurrentUser() viewer: AuthenticatedUser) {
    return this.favorites.dashboards(viewer);
  }

  @Put('order')
  reorder(@CurrentUser() viewer: AuthenticatedUser, @Body() dto: ReorderFavoritesDto) {
    return this.favorites.reorder(viewer, dto);
  }

  @HttpCode(204)
  @Delete(':entityType/:entityId')
  remove(
    @CurrentUser() viewer: AuthenticatedUser,
    @Param('entityType', new ShortcutTypePipe()) entityType: ShortcutEntityType,
    @Param('entityId', uuidPipe('entityId')) entityId: string,
  ) {
    return this.favorites.remove(viewer, entityType, entityId);
  }
}