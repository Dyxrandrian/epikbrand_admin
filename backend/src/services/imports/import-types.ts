import type { EntityManager } from 'typeorm';
import type { PaymentMethod, UserRole } from '../../enums/app.enums.js';
import type { ImportRowStatus, ImportType } from '../../enums/import.enums.js';
import type { AuthenticatedUser } from '../../security/index.js';
import type { RawRecord } from './csv-reader.js';

export interface ImportOptions {
  /** skip (défaut) : les doublons sont ignorés ; create : ils sont créés quand même. */
  duplicates: 'skip' | 'create';
  /** Tâches : projet de destination (obligatoire). */
  project_id?: string;
  /** Dépenses : payées (à leur date) ou en attente. */
  status?: 'paid' | 'pending';
  default_payment_method?: PaymentMethod;
  default_supplier?: string;
  /** Dépenses : créer les catégories qui n'existent pas. */
  create_categories: boolean;
  /** Utilisateurs : rôle des lignes sans rôle. */
  role?: UserRole;
}

export interface FieldSpec {
  name: string;
  /** Libellé français : aussi l'en-tête du modèle CSV (donc le premier nom reconnu). */
  label: string;
  required: boolean;
  description: string;
  aliases: string[];
}

export interface PresetSpec {
  id: string;
  type: ImportType;
  label: string;
  description: string;
  detect(headers: readonly string[]): boolean;
  /** Noms de colonnes reconnus pour ce préréglage, par champ (remplacent ceux du type). */
  aliases?: Record<string, string[]>;
  /** Valeurs composées de plusieurs colonnes. */
  compose?(rec: RawRecord): Record<string, string>;
  /** Colonnes consommées par compose() : elles ne sont pas signalées comme « non reconnues ». */
  usedHeaders?: string[];
  composedFields?: string[];
  /** Raison pour laquelle la ligne est ignorée, ou null. */
  skip?(rec: RawRecord): string | null;
  archived?(rec: RawRecord): boolean;
  defaults?: Partial<ImportOptions>;
}

/** Lit un champ : mapping manuel, valeur composée, puis noms de colonnes reconnus. */
export class FieldReader {
  constructor(
    private readonly rec: RawRecord,
    private readonly fields: readonly FieldSpec[],
    private readonly preset: PresetSpec | undefined,
    private readonly mapping: Readonly<Record<string, string>>,
    private readonly composed: Readonly<Record<string, string>>,
  ) {}

  get(field: string): string {
    const header = this.mapping[field];
    if (header) return this.rec.byHeader(header);
    const composed = this.composed[field];
    if (composed) return composed;
    const aliases = this.preset?.aliases?.[field] ?? this.fields.find((f) => f.name === field)?.aliases ?? [];
    return this.rec.get(...aliases);
  }
}

export interface ImportContext {
  companyId: string;
  currency: string;
  timeZone: string;
  importer: AuthenticatedUser;
  options: ImportOptions;
  preset?: PresetSpec;
  readerFor(rec: RawRecord): FieldReader;
}

export type ApplyContext = Pick<ImportContext, 'companyId' | 'currency' | 'timeZone' | 'importer' | 'options'>;

export interface ParsedRow {
  label: string;
  data: Record<string, unknown> | null;
  errors: string[];
  warnings: string[];
  /** Ligne ignorée par conception (ex. « Revenu » dans Revenu Mensuel). */
  status?: 'skipped';
  note?: string;
  archived?: boolean;
  duplicateOf?: string;
  /** Deux lignes du fichier de même clé sont des doublons entre elles. */
  dedupeKey?: string;
}

export interface PreviewRow {
  line: number;
  status: ImportRowStatus;
  archived: boolean;
  label: string;
  data: Record<string, unknown> | null;
  errors: string[];
  warnings: string[];
  note?: string;
  duplicate_of?: string;
}

export interface ImportedRow {
  line: number;
  label: string;
  data: Record<string, unknown>;
}

export interface ApplyResult {
  created: number;
  /** À exécuter après validation de la transaction (e-mails d'invitation). */
  afterCommit?: () => Promise<void>;
}

export interface ImportHandler {
  readonly type: ImportType;
  readonly label: string;
  readonly adminOnly: boolean;
  readonly maxRows: number;
  readonly fields: FieldSpec[];
  readonly presets: PresetSpec[];
  readonly example: Record<string, string>;
  readonly optionsHelp: Record<string, string>;
  /** Charge les références nécessaires (clients, personnes, catégories…). */
  load(ctx: ImportContext, records: readonly RawRecord[]): Promise<unknown>;
  parse(input: { rec: RawRecord; reader: FieldReader; ctx: ImportContext }, refs: unknown): ParsedRow;
  apply(manager: EntityManager, ctx: ApplyContext, rows: ImportedRow[]): Promise<ApplyResult>;
}