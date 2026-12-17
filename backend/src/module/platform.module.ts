import { Module } from '@nestjs/common';
import { PlatformCompaniesController } from '../controller/platform/platform-companies.controller.js';
import { PlatformAdminService } from '../services/platform/platform-admin.service.js';
import { PlatformCompanyService } from '../services/platform/platform-company.service.js';
import { AuthModule } from './auth.module.js';
import { MailModule } from './mail.module.js';

/** Super-administrateur de la plateforme : console des entreprises. */
@Module({
  imports: [AuthModule, MailModule],
  controllers: [PlatformCompaniesController],
  providers: [PlatformCompanyService, PlatformAdminService],
})
export class PlatformModule {}
