import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportSubscriptionController } from '../controller/reports/report-subscription.controller.js';
import { ReportSubscription } from '../entities/report-subscription.entity.js';
import { ReportSubscriptionRepository } from '../repository/report-subscription.repository.js';
import { ReportSubscriptionService } from '../services/reports/report-subscription.service.js';
import { ReportService } from '../services/reports/report.service.js';
import { CompanyModule } from './company.module.js';
import { DashboardsModule } from './dashboards.module.js';
import { MailModule } from './mail.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([ReportSubscription]), CompanyModule, DashboardsModule, MailModule],
  controllers: [ReportSubscriptionController],
  providers: [ReportSubscriptionRepository, ReportService, ReportSubscriptionService],
  exports: [ReportService, ReportSubscriptionRepository],
})
export class ReportsModule {}