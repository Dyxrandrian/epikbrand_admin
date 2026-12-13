import {
  Body, Controller, Delete, Get, HttpCode, Param, Post, Query, Res, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { ImportTypePipe, uuidPipe } from '../../dto/uuid-pipe.js';
import { CommitImportDto, ImportRowsQueryDto, PreviewImportDto } from '../../dto/imports/import.dto.js';
import { UserRole } from '../../enums/app.enums.js';
import type { ImportType } from '../../enums/import.enums.js';
import { Idempotent } from '../../interceptors/idempotent.decorator.js';
import { UploadCleanupInterceptor } from '../../interceptors/upload-cleanup.interceptor.js';
import { CurrentUser, RateLimit, Roles } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { contentDisposition } from '../../services/files/file-name.js';
import type { UploadedTempFile } from '../../services/files/uploaded-file.js';
import { ImportService } from '../../services/imports/import.service.js';
import { importUploadOptions } from './import-upload-options.js';

// Le droit sur le type « users » (admin seulement) est vérifié dans le service
@Roles(UserRole.ADMIN, UserRole.MANAGER)
@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportService) {}

  @Get('types')
  types(@CurrentUser() viewer: AuthenticatedUser) {
    return this.imports.types(viewer);
  }

  @Get('types/:type/template')
  template(
    @CurrentUser() viewer: AuthenticatedUser,
    @Param('type', new ImportTypePipe()) type: ImportType,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { buffer, fileName } = this.imports.template(viewer, type);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', contentDisposition('attachment', fileName));
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(buffer);
  }

  @RateLimit({ limit: 20, windowSeconds: 600, scope: 'user' })
  @UseInterceptors(FileInterceptor('file', importUploadOptions), UploadCleanupInterceptor)
  @HttpCode(200)
  @Post(':type/preview')
  preview(
    @CurrentUser() viewer: AuthenticatedUser,
    @Param('type', new ImportTypePipe()) type: ImportType,
    @UploadedFile() file: UploadedTempFile | undefined,
    @Body() dto: PreviewImportDto,
  ) {
    return this.imports.preview(viewer, type, dto, file);
  }

  @Get(':id')
  get(@CurrentUser() viewer: AuthenticatedUser, @Param('id', uuidPipe('id')) id: string) {
    return this.imports.get(viewer, id);
  }

  @Get(':id/rows')
  rows(
    @CurrentUser() viewer: AuthenticatedUser,
    @Param('id', uuidPipe('id')) id: string,
    @Query() query: ImportRowsQueryDto,
  ) {
    return this.imports.rows(viewer, id, query);
  }

  @Idempotent()
  @RateLimit({ limit: 10, windowSeconds: 600, scope: 'user' })
  @HttpCode(200)
  @Post(':id/commit')
  commit(
    @CurrentUser() viewer: AuthenticatedUser,
    @Param('id', uuidPipe('id')) id: string,
    @Body() dto: CommitImportDto,
  ) {
    return this.imports.commit(viewer, id, dto);
  }

  @HttpCode(204)
  @Delete(':id')
  discard(@CurrentUser() viewer: AuthenticatedUser, @Param('id', uuidPipe('id')) id: string) {
    return this.imports.discard(viewer, id);
  }
}