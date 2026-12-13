import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { CommitImportDto, ImportRowsQueryDto, PreviewImportDto } from '../../dto/imports/import.dto.js';
import { UserRole } from '../../enums/app.enums.js';
import { AuditAction, AuditEntityType } from '../../enums/audit.enums.js';
import type { ImportRowStatus, ImportType } from '../../enums/import.enums.js';
import {
  AccessDeniedException, BusinessRuleException, ConfirmationRequiredException, ErrorCode, ValidationFailedException,
} from '../../exceptions/index.js';
import type { ErrorDetail } from '../../exceptions/index.js';
import { CompanyRepository } from '../../repository/company.repository.js';
import { ImportDraftRepository } from '../../repository/import-draft.repository.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { AuditService } from '../audit/audit.service.js';
import { sanitizeFileName } from '../files/file-name.js';
import { todayIn } from '../projects/project-dates.js';
import { RawRecord, readCsv } from './csv-reader.js';
import { detectMapping } from './import-mapping.js';
import type { MappingReport } from './import-mapping.js';
import { ImportRegistry } from './import-registry.js';
import { FieldReader } from './import-types.js';
import type {
  ImportContext, ImportHandler, ImportOptions, ImportedRow, PresetSpec, PreviewRow, ParsedRow,
} from './import-types.js';
import { clean } from './import-values.js';
import { shortLabel } from './import-validation.js';
import type { UploadedTempFile } from '../files/uploaded-file.js';

const ARCHIVED_NOTE =
  "Archivé dans le fichier d'origine : ignoré. Pour l'importer comme élément actif, ajoutez son numéro de ligne à include_rows lors de la validation.";
const SAMPLE_ROWS = 20;
const LISTED_PROBLEMS = 100;

interface DraftConfig {
  options: ImportOptions;
  archived: 'skip' | 'import';
  preset: string | null;
  mapping: Record<string, string>;
  report: MappingReport;
  delimiter: string;
}

const bad = (field: string, reason: string, message: string): ValidationFailedException =>
  new ValidationFailedException([{ field, reason, message }]);

@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly registry: ImportRegistry,
    private readonly drafts: ImportDraftRepository,
    private readonly companies: CompanyRepository,
    private readonly audit: AuditService,
  ) {}

  // ---------- Catalogue ----------

  types(viewer: AuthenticatedUser) {
    return {
      max_file_size_mb: 5,
      format: 'CSV (UTF-8 ou Windows-1252 ; séparateur , ; ou tabulation, détecté automatiquement)',
      types: this.registry
        .all()
        .filter((handler) => !handler.adminOnly || viewer.role === UserRole.ADMIN)
        .map((handler) => ({
          type: handler.type,
          label: handler.label,
          admin_only: handler.adminOnly,
          max_rows: handler.maxRows,
          fields: handler.fields.map(({ name, label, required, description }) => ({ name, label, required, description })),
          presets: handler.presets.map(({ id, label, description }) => ({ id, label, description })),
          options: handler.optionsHelp,
        })),
    };
  }

  template(viewer: AuthenticatedUser, type: ImportType) {
    const handler = this.handlerFor(type, viewer);
    const quote = (value: string): string => (/[";\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
    const header = handler.fields.map((field) => quote(field.label)).join(';');
    const example = handler.fields.map((field) => quote(handler.example[field.name] ?? '')).join(';');
    return { buffer: Buffer.from(`\uFEFF${header}\r\n${example}\r\n`, 'utf8'), fileName: `modele-import-${type}.csv` };
  }

  // ---------- Prévisualisation ----------

  async preview(viewer: AuthenticatedUser, type: ImportType, dto: PreviewImportDto, upload: UploadedTempFile | undefined) {
    const handler = this.handlerFor(type, viewer);
    if (!upload) throw bad('file', 'fileRequired', 'Le fichier est obligatoire (champ multipart « file »).');

    const buffer = await readFile(upload.path);
    const parsed = readCsv(buffer, handler.maxRows);
    const fileHash = createHash('sha256').update(buffer).digest('hex');
    const company = await this.companies.getById(viewer.companyId);

    const preset = this.pickPreset(handler, parsed.headers, dto.preset);
    const mapping = this.parseMapping(handler, parsed.headers, dto.mapping);
    const archived = dto.archived ?? 'skip';

    const options: ImportOptions = {
      duplicates: 'skip',
      create_categories: true,
      ...preset?.defaults,
      ...Object.fromEntries(
        Object.entries({
          duplicates: dto.duplicates, project_id: dto.project_id, status: dto.status,
          default_payment_method: dto.default_payment_method, default_supplier: dto.default_supplier,
          create_categories: dto.create_categories, role: dto.role,
        }).filter(([, value]) => value !== undefined),
      ),
    } as ImportOptions;
    if (type === 'users') options.duplicates = 'skip'; // une adresse e-mail est unique : jamais de doublon créé

    const ctx: ImportContext = {
      companyId: viewer.companyId, currency: company.defaultCurrency, timeZone: company.timezone,
      importer: viewer, options, preset,
      readerFor: (rec) => new FieldReader(rec, handler.fields, preset, mapping, preset?.compose?.(rec) ?? {}),
    };

    const records = parsed.records.map((cells) => new RawRecord(parsed.headers, cells));
    const refs = await handler.load(ctx, records); // peut refuser (ex. projet de destination absent)

    const seen = new Map<string, number>();
    const rows = records.map((rec, index) =>
      this.parseRow(handler, ctx, rec, refs, index + 2, parsed.records[index], seen, archived),
    );

    const counts = this.count(rows);
    const report = detectMapping(parsed.headers, handler.fields, preset, mapping);
    const config: DraftConfig = { options, archived, preset: preset?.id ?? null, mapping, report, delimiter: parsed.delimiter };

    const saved = await this.drafts.insert({
      companyId: viewer.companyId, userId: viewer.id, type, source: preset?.id ?? 'csv',
      fileName: sanitizeFileName(upload.originalname).slice(0, 255), fileHash, config, rows, counts,
    });
    const previous = await this.drafts.lastCommittedWithHash(viewer.companyId, type, fileHash);

    return {
      id: saved.id, type, source: preset?.id ?? 'csv', expires_at: saved.expiresAt,
      file_name: upload.originalname, delimiter: parsed.delimiter,
      previously_imported_at: previous,
      mapping: report, options, archived_policy: archived,
      counts, can_commit: counts.valid + (options.duplicates === 'create' ? counts.duplicate : 0) > 0,
      errors: rows.filter((r) => r.status === 'error').slice(0, LISTED_PROBLEMS).map(this.problem),
      archived_rows: rows.filter((r) => r.archived && r.status === 'skipped').slice(0, LISTED_PROBLEMS).map(this.problem),
      sample: rows.slice(0, SAMPLE_ROWS),
    };
  }

  // ---------- Lecture d'un brouillon ----------

  async get(viewer: AuthenticatedUser, id: string) {
    const draft = await this.drafts.find(viewer.companyId, viewer.id, id, false);
    return {
      id: draft.id, type: draft.type, source: draft.source, file_name: draft.fileName, status: draft.status,
      created_at: draft.createdAt, expires_at: draft.expiresAt, committed_at: draft.committedAt,
      counts: draft.counts, mapping: (draft.config as unknown as DraftConfig).report, result: draft.result,
    };
  }

  async rows(viewer: AuthenticatedUser, id: string, query: ImportRowsQueryDto) {
    const draft = await this.drafts.find(viewer.companyId, viewer.id, id, true);
    this.assertUsable(draft.status, draft.expiresAt, false);
    const all = (draft.rows ?? []) as PreviewRow[];
    const filtered = query.status ? all.filter((row) => row.status === query.status) : all;
    const perPage = query.per_page ?? 50;
    const page = query.page ?? 1;
    return {
      data: filtered.slice((page - 1) * perPage, page * perPage),
      meta: { page, per_page: perPage, total: filtered.length, total_pages: Math.max(1, Math.ceil(filtered.length / perPage)) },
    };
  }

  discard(viewer: AuthenticatedUser, id: string): Promise<void> {
    return this.drafts.remove(viewer.companyId, viewer.id, id);
  }

  // ---------- Validation ----------

  async commit(viewer: AuthenticatedUser, id: string, dto: CommitImportDto) {
    const { companyId } = viewer;
    const company = await this.companies.getById(companyId);
    let after: (() => Promise<void>) | undefined;

    const result = await this.dataSource.transaction(async (manager) => {
      const draft = await this.drafts.lock(manager, companyId, viewer.id, id);
      if (draft.status === 'committed') return { ...(draft.result ?? {}), already_committed: true };
      this.assertUsable(draft.status, draft.expiresAt, true);

      const handler = this.handlerFor(draft.type as ImportType, viewer);
      const config = draft.config as unknown as DraftConfig;
      const rows = (draft.rows ?? []) as PreviewRow[];
      const counts = draft.counts;

      const include = this.validateInclude(rows, dto.include_rows ?? []);
      if (counts.error > 0 && !dto.confirm_partial) {
        throw new ConfirmationRequiredException(
          `${counts.error} ligne(s) en erreur seront ignorées. Renvoyez la requête avec confirm_partial=true pour importer les autres.`,
          { error_rows: counts.error, importable_rows: counts.valid },
        );
      }

      const chosen: ImportedRow[] = [];
      let skippedDuplicates = 0;
      for (const row of rows) {
        const reactivated = include.has(row.line);
        const takable = row.status === 'valid' || (row.status === 'duplicate' && config.options.duplicates === 'create') || reactivated;
        if (!takable || !row.data) continue;
        if (reactivated && row.duplicate_of && config.options.duplicates !== 'create') {
          skippedDuplicates += 1;
          continue;
        }
        chosen.push({ line: row.line, label: row.label, data: row.data });
      }
      if (chosen.length === 0) throw new BusinessRuleException("Aucune ligne à importer : toutes sont en erreur, ignorées ou en doublon.");

      const applied = await handler.apply(
        manager,
        {
          companyId, currency: company.defaultCurrency, timeZone: company.timezone,
          importer: viewer, options: config.options,
        },
        chosen,
      );
      after = applied.afterCommit;

      const summary = {
        created: applied.created,
        reactivated_archived: include.size,
        skipped_duplicates: counts.duplicate - (config.options.duplicates === 'create' ? counts.duplicate : 0) + skippedDuplicates,
        skipped_errors: counts.error,
        skipped_archived: counts.skipped - include.size,
        completed_on: todayIn(company.timezone),
      };
      await this.drafts.markCommitted(manager, companyId, id, summary);
      await this.audit.record(
        {
          action: AuditAction.IMPORT, entityType: AuditEntityType.IMPORT_BATCH, entityId: id, companyId, userId: viewer.id,
          changes: { after: { type: draft.type, source: draft.source, file_name: draft.fileName, ...summary } },
        },
        manager,
      );
      return { ...summary, already_committed: false };
    });

    // Après validation de la transaction : un échec d'envoi n'annule pas l'import
    if (after) await after().catch((error: unknown) => this.logger.error("Suite d'import en échec", error as Error));
    return { id, ...result };
  }

  // ---------- Outils internes ----------

  private handlerFor(type: ImportType, viewer: AuthenticatedUser): ImportHandler {
    const handler = this.registry.get(type);
    if (handler.adminOnly && viewer.role !== UserRole.ADMIN) {
      throw new AccessDeniedException("L'import de ce type est réservé aux administrateurs.");
    }
    return handler;
  }

  private assertUsable(status: string, expiresAt: Date, forCommit: boolean): void {
    if (status === 'previewed' && expiresAt.getTime() < Date.now()) {
      throw new BusinessRuleException('Ce brouillon a expiré (24 h) : relancez la prévisualisation.', ErrorCode.IMPORT_EXPIRED);
    }
    if (forCommit && status !== 'previewed' && status !== 'committed') {
      throw new BusinessRuleException('Ce brouillon est inutilisable.', ErrorCode.IMPORT_EXPIRED);
    }
  }

  private pickPreset(handler: ImportHandler, headers: readonly string[], requested?: string): PresetSpec | undefined {
    if (requested === 'none') return undefined;
    if (requested) {
      const found = handler.presets.find((preset) => preset.id === requested);
      if (!found) {
        throw bad('preset', 'unknownPreset', `Préréglage inconnu. Disponibles pour ce type : ${handler.presets.map((p) => p.id).join(', ') || 'aucun'}.`);
      }
      return found;
    }
    return handler.presets.find((preset) => preset.detect(headers));
  }

  private parseMapping(handler: ImportHandler, headers: readonly string[], raw: string | undefined): Record<string, string> {
    if (!raw) return {};
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw bad('mapping', 'invalidMapping', 'mapping doit être un JSON valide : {"champ": "nom de colonne"}.');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw bad('mapping', 'invalidMapping', 'mapping doit être un objet {"champ": "nom de colonne"}.');
    }
    const known = new Set(handler.fields.map((field) => field.name));
    const problems: ErrorDetail[] = [];
    const out: Record<string, string> = {};
    for (const [field, header] of Object.entries(parsed)) {
      if (!known.has(field)) problems.push({ field: `mapping.${field}`, reason: 'unknownField', message: `Champ inconnu. Champs : ${[...known].join(', ')}.` });
      else if (typeof header !== 'string' || !headers.includes(header)) problems.push({ field: `mapping.${field}`, reason: 'unknownColumn', message: `Colonne introuvable dans le fichier. Colonnes : ${headers.join(', ')}.` });
      else out[field] = header;
    }
    if (problems.length > 0) throw new ValidationFailedException(problems);
    return out;
  }

  private parseRow(
    handler: ImportHandler, ctx: ImportContext, rec: RawRecord, refs: unknown, line: number,
    cells: readonly string[], seen: Map<string, number>, archivedPolicy: 'skip' | 'import',
  ): PreviewRow {
    const fallbackLabel = shortLabel(clean(cells.find((cell) => clean(cell) !== '') ?? ''), 60) || '(ligne vide)';

    const skipReason = ctx.preset?.skip?.(rec) ?? null;
    if (skipReason) {
      return { line, status: 'skipped', archived: false, label: fallbackLabel, data: null, errors: [], warnings: [], note: skipReason };
    }

    const archived = ctx.preset?.archived?.(rec) ?? false;
    const parsed: ParsedRow = handler.parse({ rec, reader: ctx.readerFor(rec), ctx }, refs);
    const archivedSkip = archived && archivedPolicy === 'skip';
    const importable = parsed.errors.length === 0 && !archivedSkip;

    let duplicateOf = parsed.duplicateOf;
    if (importable && !duplicateOf && parsed.dedupeKey) {
      const first = seen.get(parsed.dedupeKey);
      if (first !== undefined) duplicateOf = `ligne ${first} du fichier`;
      else seen.set(parsed.dedupeKey, line);
    }

    let status: ImportRowStatus = 'valid';
    if (parsed.errors.length > 0) status = 'error';
    else if (archivedSkip) status = 'skipped';
    else if (duplicateOf) status = 'duplicate';

    return {
      line, status, archived, label: parsed.label, data: parsed.data, errors: parsed.errors, warnings: parsed.warnings,
      ...(status === 'skipped' ? { note: ARCHIVED_NOTE } : {}),
      ...(duplicateOf ? { duplicate_of: duplicateOf } : {}),
    };
  }

  private count(rows: readonly PreviewRow[]): Record<string, number> {
    const count = (status: ImportRowStatus): number => rows.filter((row) => row.status === status).length;
    return {
      total: rows.length, valid: count('valid'), duplicate: count('duplicate'), error: count('error'), skipped: count('skipped'),
      archived_skipped: rows.filter((r) => r.archived && r.status === 'skipped').length,
      with_warnings: rows.filter((r) => r.warnings.length > 0).length,
    };
  }

  private readonly problem = (row: PreviewRow) => ({
    line: row.line, label: row.label, errors: row.errors, warnings: row.warnings, duplicate_of: row.duplicate_of ?? null,
  });

  /** include_rows ne peut désigner que des lignes archivées, importables (sans erreur). */
  private validateInclude(rows: readonly PreviewRow[], lines: readonly number[]): Set<number> {
    const eligible = new Set(rows.filter((r) => r.archived && r.status === 'skipped' && r.data).map((r) => r.line));
    const invalid = [...new Set(lines)].filter((line) => !eligible.has(line));
    if (invalid.length > 0) {
      throw bad('include_rows', 'notArchivedRow', `Ces lignes ne sont pas des lignes archivées importables : ${invalid.join(', ')}.`);
    }
    return new Set(lines);
  }
}