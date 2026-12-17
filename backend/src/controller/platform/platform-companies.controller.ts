import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  AddPlatformAdminDto,
  CreatePlatformCompanyDto,
  PlatformCompanyListQueryDto,
  SlugAvailabilityQueryDto,
  UpdatePlatformAdminDto,
  UpdatePlatformCompanyDto,
} from '../../dto/platform/platform-company.dto.js';
import { Idempotent } from '../../interceptors/idempotent.decorator.js';
import { CurrentUser, PlatformAdmin, RateLimit } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { PlatformAdminService } from '../../services/platform/platform-admin.service.js';
import { PlatformCompanyService } from '../../services/platform/platform-company.service.js';
import { uuidPipe } from '../../dto/uuid-pipe.js';

/** Console du super-administrateur de la plateforme Tupleo. */
@PlatformAdmin()
@Controller('platform/companies')
export class PlatformCompaniesController {
  constructor(
    private readonly companies: PlatformCompanyService,
    private readonly admins: PlatformAdminService,
  ) {}

  @Get()
  list(@Query() query: PlatformCompanyListQueryDto) {
    return this.companies.list(query);
  }

  @Get('slug-availability')
  slugAvailability(@Query() query: SlugAvailabilityQueryDto) {
    return this.companies.slugAvailability(query.slug);
  }

  @Get(':id')
  get(@Param('id', uuidPipe('id')) id: string) {
    return this.companies.get(id);
  }

  @RateLimit({ limit: 30, windowSeconds: 3600, scope: 'user' })
  @Idempotent()
  @Post()
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreatePlatformCompanyDto,
  ) {
    return this.companies.create(actor, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', uuidPipe('id')) id: string,
    @Body() dto: UpdatePlatformCompanyDto,
  ) {
    return this.companies.update(actor, id, dto);
  }

  @RateLimit({ limit: 10, windowSeconds: 3600, scope: 'user' })
  @HttpCode(200)
  @Post(':id/resend-invitation')
  resendInvitation(@Param('id', uuidPipe('id')) id: string) {
    return this.companies.resendInvitation(id);
  }

  @Get(':id/admins')
  listAdmins(@Param('id', uuidPipe('id')) id: string) {
    return this.admins.list(id);
  }

  @RateLimit({ limit: 30, windowSeconds: 3600, scope: 'user' })
  @Idempotent()
  @Post(':id/admins')
  addAdmin(
    @Param('id', uuidPipe('id')) id: string,
    @Body() dto: AddPlatformAdminDto,
  ) {
    return this.admins.add(id, dto);
  }

  @RateLimit({ limit: 60, windowSeconds: 3600, scope: 'user' })
  @Patch(':id/admins/:userId')
  updateAdmin(
    @Param('id', uuidPipe('id')) id: string,
    @Param('userId', uuidPipe('userId')) userId: string,
    @Body() dto: UpdatePlatformAdminDto,
  ) {
    return this.admins.update(id, userId, dto);
  }
}
