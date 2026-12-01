import { Controller, Get, Query } from '@nestjs/common';
import { QuickActionsQueryDto } from '../../dto/shortcuts/quick-actions.dto.js';
import { CurrentUser } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { QuickActionsService } from '../../services/shortcuts/quick-actions.service.js';

@Controller('quick-actions')
export class QuickActionsController {
  constructor(private readonly actions: QuickActionsService) {}

  @Get()
  list(@CurrentUser() viewer: AuthenticatedUser, @Query() query: QuickActionsQueryDto) {
    return this.actions.list(viewer, query);
  }
}