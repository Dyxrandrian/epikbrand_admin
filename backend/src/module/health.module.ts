import { Module } from '@nestjs/common';
import { HealthController } from '../controller/health.controller.js';
import { HealthService } from '../services/health/health.service.js';
import { FilesModule } from './files.module.js';

@Module({
  imports: [FilesModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}