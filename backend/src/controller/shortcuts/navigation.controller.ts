import { Controller, Get } from '@nestjs/common';
import { CurrentUser, RateLimit } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { NavigationCountersService } from '../../services/shortcuts/navigation-counters.service.js';

@Controller('navigation')
export class NavigationController {
  constructor(private readonly counters: NavigationCountersService) {}

  /** Toutes les pastilles du menu en un seul appel. */
  @RateLimit({ limit: 120, windowSeconds: 60, scope: 'user' })
  @Get('counters')
  get(@CurrentUser() viewer: AuthenticatedUser) {
    return this.counters.get(viewer);
  }
}