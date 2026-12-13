import { Body, Controller, Delete, Get, HttpCode, Post, Put } from '@nestjs/common';
import { SetReportSubscriptionDto } from '../../dto/reports/report-subscription.dto.js';
import { UserRole } from '../../enums/app.enums.js';
import { CurrentUser, RateLimit, Roles } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { ReportSubscriptionService } from '../../services/reports/report-subscription.service.js';

// Chemin « me/report-subscription » : distinct de « me » et de « me/shortcuts », aucune collision
@Roles(UserRole.ADMIN, UserRole.MANAGER)
@Controller('me/report-subscription')
export class ReportSubscriptionController {
  constructor(private readonly subscriptions: ReportSubscriptionService) {}

  @Get()
  get(@CurrentUser() viewer: AuthenticatedUser) {
    return this.subscriptions.get(viewer);
  }

  @Put()
  set(@CurrentUser() viewer: AuthenticatedUser, @Body() dto: SetReportSubscriptionDto) {
    return this.subscriptions.set(viewer, dto);
  }

  @HttpCode(204)
  @Delete()
  remove(@CurrentUser() viewer: AuthenticatedUser) {
    return this.subscriptions.remove(viewer);
  }

  // Déclarée sans collision avec les routes ci-dessus (méthode POST distincte)
  @RateLimit({ limit: 3, windowSeconds: 3600, scope: 'user' })
  @HttpCode(200)
  @Post('test')
  test(@CurrentUser() viewer: AuthenticatedUser) {
    return this.subscriptions.sendTest(viewer);
  }
}