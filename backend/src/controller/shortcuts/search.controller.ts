import { Controller, Get, Query } from '@nestjs/common';
import { SearchQueryDto } from '../../dto/shortcuts/search.dto.js';
import { CurrentUser, RateLimit } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { GlobalSearchService } from '../../services/shortcuts/global-search.service.js';

@Controller('search')
export class SearchController {
  constructor(private readonly search: GlobalSearchService) {}

  // Appelée à chaque frappe par la palette de commandes : limite généreuse
  @RateLimit({ limit: 180, windowSeconds: 60, scope: 'user' })
  @Get()
  run(@CurrentUser() viewer: AuthenticatedUser, @Query() query: SearchQueryDto) {
    return this.search.search(viewer, query);
  }
}