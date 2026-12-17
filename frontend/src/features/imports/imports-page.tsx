import { useEffect, useEffectEvent, useId, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileUp,
  Loader2,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DataTablePagination } from '@/components/data/data-table-pagination';
import { Page } from '@/components/page';
import { ProjectPicker } from '@/components/pickers/pickers';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { StatusBadge, type StatusTone } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TAB_CLASS } from '@/features/leave';
import { formatDateTime, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { readCsvHeaders } from './csv-headers';
import {
  createIdempotencyKey,
  downloadTemplate,
  previewImport,
  useCommitImport,
  useDiscardImport,
  useImportRows,
  useImportTypes,
  type PreviewOptions,
} from './imports-api';
import {
  ROW_STATUSES,
  type ImportPreview,
  type ImportResult,
  type ImportRow,
  type ImportType,
  type ImportTypeInfo,
  type RowStatus,
} from './imports-schemas';

/** Liste où retrouver les éléments importés. */
const LIST_OF: Record<ImportType, '/clients' | '/projects' | '/tasks' | '/expenses' | '/users'> = {
  clients: '/clients',
  projects: '/projects',
  tasks: '/tasks',
  expenses: '/expenses',
  users: '/users',
};

const NONE = '__none__';
const PAYMENT_METHODS = ['virement', 'mobile_money', 'especes', 'cheque', 'autre'] as const;
const ROLES = ['collaborator', 'manager', 'admin'] as const;

type Step = 'file' | 'preview' | 'done';

/**
 * Assistant d'import CSV : choix du type et du fichier (exports Notion `_all.csv` reconnus),
 * prévisualisation sans écriture (mapping, erreurs ligne par ligne, lignes archivées à réactiver),
 * puis validation en une transaction.
 */
export function ImportsPage() {
  const { t } = useTranslation();
  const types = useImportTypes();
  const [step, setStep] = useState<Step>('file');
  const [type, setType] = useState<ImportType>('clients');
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [options, setOptions] = useState<PreviewOptions>({});
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const discard = useDiscardImport();

  const info = types.data?.types.find((item) => item.type === type);

  const restart = () => {
    if (preview && step === 'preview') discard.mutate(preview.id);
    setPreview(null);
    setResult(null);
    setFile(null);
    setHeaders([]);
    setOptions({});
    setStep('file');
  };

  return (
    <Page title={t('imports.title')} description={t('imports.description')}>
      <Stepper step={step} />
      {types.isPending ? <LoadingState rows={6} /> : null}
      {types.isError ? (
        <ErrorState error={types.error} onRetry={() => void types.refetch()} />
      ) : null}
      {types.data && step === 'file' ? (
        <FileStep
          types={types.data.types}
          maxMb={types.data.max_file_size_mb}
          format={types.data.format}
          type={type}
          onType={(next) => {
            setType(next);
            setOptions({});
          }}
          file={file}
          onFile={(next) => {
            setFile(next);
            setHeaders([]);
            if (next) void readCsvHeaders(next).then(setHeaders, () => setHeaders([]));
          }}
          options={options}
          onOptions={setOptions}
          onPreviewed={(next) => {
            setPreview(next);
            setStep('preview');
          }}
        />
      ) : null}
      {step === 'preview' && preview && file && info ? (
        <PreviewStep
          key={preview.id}
          info={info}
          preview={preview}
          file={file}
          headers={headers}
          options={options}
          onRepreviewed={(next) => {
            discard.mutate(preview.id);
            setPreview(next);
          }}
          onCancel={restart}
          onCommitted={(next) => {
            setResult(next);
            setStep('done');
          }}
        />
      ) : null}
      {step === 'done' && result && preview ? (
        <DoneStep result={result} type={preview.type} onRestart={restart} />
      ) : null}
    </Page>
  );
}

/* ------------------------------------------------------------------ Étapes */

function Stepper({ step }: { step: Step }) {
  const { t } = useTranslation();
  const steps: Step[] = ['file', 'preview', 'done'];
  const current = steps.indexOf(step);
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm">
      {steps.map((item, index) => (
        <li key={item} className="flex items-center gap-2">
          {index > 0 ? <span aria-hidden className="h-px w-6 bg-border" /> : null}
          <span
            aria-current={index === current ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2 rounded-full px-3 py-1',
              index === current
                ? 'bg-primary text-primary-foreground'
                : index < current
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground',
            )}
          >
            <span className="tabular-nums">{index + 1}</span>
            {t(`imports.steps.${item}` as const)}
          </span>
        </li>
      ))}
    </ol>
  );
}

function FileStep({
  types,
  maxMb,
  format,
  type,
  onType,
  file,
  onFile,
  options,
  onOptions,
  onPreviewed,
}: {
  types: ImportTypeInfo[];
  maxMb: number;
  format: string;
  type: ImportType;
  onType: (type: ImportType) => void;
  file: File | null;
  onFile: (file: File | null) => void;
  options: PreviewOptions;
  onOptions: (options: PreviewOptions) => void;
  onPreviewed: (preview: ImportPreview) => void;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const info = types.find((item) => item.type === type);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const set = (patch: Partial<PreviewOptions>) => onOptions({ ...options, ...patch });

  const pick = (next: File | undefined) => {
    setError(null);
    if (!next) return;
    if (!/\.(csv|txt)$/i.test(next.name)) {
      setError(t('imports.file.notCsv'));
      return;
    }
    if (next.size > maxMb * 1024 * 1024) {
      setError(t('imports.file.tooLarge', { max: maxMb }));
      return;
    }
    onFile(next);
  };

  /* Dépôt géré au niveau de la fenêtre : un fichier lâché n'importe où sur l'étape est pris,
     et le navigateur n'essaie jamais d'ouvrir ce qu'on lâche (sinon « about:blank#blocked »). */
  const onDropped = useEffectEvent((transfer: DataTransfer | null) => {
    const dropped = transfer?.files[0];
    if (dropped) pick(dropped);
    else setError(t('imports.file.notAFile'));
  });
  useEffect(() => {
    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).some(
        (type) => type === 'Files' || type === 'text/uri-list',
      );
    const over = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      setDragging(true);
    };
    const leave = (event: DragEvent) => {
      if (!event.relatedTarget) setDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(false);
      onDropped(event.dataTransfer);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, []);

  const missingProject = type === 'tasks' && !options.project_id;
  const submit = async () => {
    if (!file) {
      setError(t('imports.file.required'));
      return;
    }
    if (missingProject) {
      setError(t('imports.options.projectRequired'));
      return;
    }
    setError(null);
    setProgress(0);
    try {
      onPreviewed(await previewImport(type, file, options, setProgress));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-6">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">{t('imports.type.label')}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {types.map((item) => (
              <label
                key={item.type}
                className={cn(
                  'flex cursor-pointer flex-col gap-0.5 rounded-lg border p-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                  item.type === type
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:bg-muted/60',
                )}
              >
                <input
                  type="radio"
                  name="import-type"
                  value={item.type}
                  checked={item.type === type}
                  onChange={() => onType(item.type)}
                  className="sr-only"
                />
                <span className="font-medium">{item.label}</span>
                <span className="text-xs text-muted-foreground">
                  {t('imports.type.maxRows', { count: item.max_rows })}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="space-y-2">
          <Label htmlFor={inputId}>{t('imports.file.label')}</Label>
          <div
            className={cn(
              'relative flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
              dragging ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/40',
            )}
          >
            <FileUp className="size-6 text-muted-foreground" aria-hidden />
            {file ? (
              <span className="font-medium break-all">{file.name}</span>
            ) : (
              <span>{t('imports.file.drop')}</span>
            )}
            <span className="text-xs text-muted-foreground">
              {t('imports.file.hint', { max: maxMb })} · {format}
            </span>
            {/* L'input couvre la zone pour le clic ; le dépôt passe par la fenêtre (voir plus haut). */}
            <input
              id={inputId}
              type="file"
              accept=".csv,text/csv,.txt"
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={(event) => {
                pick(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>
        </div>

        {info ? <OptionsFields info={info} options={options} set={set} /> : null}

        {error ? (
          <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void submit()} disabled={progress !== null}>
            {progress !== null ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Upload aria-hidden />
            )}
            {progress !== null
              ? t('imports.file.analysing', { percent: Math.round(progress * 100) })
              : t('imports.file.preview')}
          </Button>
          <span className="text-xs text-muted-foreground">{t('imports.file.nothingWritten')}</span>
        </div>
      </div>

      {info ? <TypeHelp info={info} /> : null}
    </div>
  );
}

function OptionsFields({
  info,
  options,
  set,
}: {
  info: ImportTypeInfo;
  options: PreviewOptions;
  set: (patch: Partial<PreviewOptions>) => void;
}) {
  const { t } = useTranslation();
  const has = (name: string) => name in info.options;
  const ids = useId();

  return (
    <fieldset className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
      <legend className="px-1 text-sm font-medium">{t('imports.options.title')}</legend>
      {has('project_id') ? (
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`${ids}-project`}>{t('imports.options.project')}</Label>
          <ProjectPicker
            id={`${ids}-project`}
            value={options.project_id ?? null}
            onChange={(id) => set({ project_id: id ?? undefined })}
          />
          <p className="text-xs text-muted-foreground">{t('imports.options.projectHint')}</p>
        </div>
      ) : null}
      {info.type !== 'users' ? (
        <ChoiceField
          id={`${ids}-dup`}
          label={t('imports.options.duplicates')}
          value={options.duplicates ?? 'skip'}
          onChange={(value) => set({ duplicates: value as 'skip' | 'create' })}
          choices={[
            ['skip', t('imports.options.duplicatesSkip')],
            ['create', t('imports.options.duplicatesCreate')],
          ]}
          hint={info.options.duplicates}
        />
      ) : null}
      {info.presets.length > 0 ? (
        <ChoiceField
          id={`${ids}-archived`}
          label={t('imports.options.archived')}
          value={options.archived ?? 'skip'}
          onChange={(value) => set({ archived: value as 'skip' | 'import' })}
          choices={[
            ['skip', t('imports.options.archivedSkip')],
            ['import', t('imports.options.archivedImport')],
          ]}
          hint={t('imports.options.archivedHint')}
        />
      ) : null}
      {has('status') ? (
        <ChoiceField
          id={`${ids}-status`}
          label={t('imports.options.status')}
          value={options.status ?? NONE}
          onChange={(value) => set({ status: value === NONE ? undefined : (value as 'paid') })}
          choices={[
            [NONE, t('imports.options.auto')],
            ['paid', t('imports.options.paid')],
            ['pending', t('imports.options.pending')],
          ]}
          hint={info.options.status}
        />
      ) : null}
      {has('default_payment_method') ? (
        <ChoiceField
          id={`${ids}-method`}
          label={t('imports.options.paymentMethod')}
          value={options.default_payment_method ?? NONE}
          onChange={(value) => set({ default_payment_method: value === NONE ? undefined : value })}
          choices={[
            [NONE, t('imports.options.auto')],
            ...PAYMENT_METHODS.map(
              (m) => [m, t(`expenses.methods.${m}` as const)] as [string, string],
            ),
          ]}
          hint={info.options.default_payment_method}
        />
      ) : null}
      {has('default_supplier') ? (
        <div className="space-y-1.5">
          <Label htmlFor={`${ids}-supplier`}>{t('imports.options.supplier')}</Label>
          <Input
            id={`${ids}-supplier`}
            maxLength={150}
            value={options.default_supplier ?? ''}
            onChange={(event) => set({ default_supplier: event.target.value || undefined })}
          />
          <p className="text-xs text-muted-foreground">{info.options.default_supplier}</p>
        </div>
      ) : null}
      {has('create_categories') ? (
        <Label className="flex items-start gap-2 self-center font-normal">
          <Checkbox
            checked={options.create_categories ?? true}
            onCheckedChange={(value) => set({ create_categories: value === true })}
          />
          <span>
            {t('imports.options.createCategories')}
            <span className="block text-xs text-muted-foreground">
              {info.options.create_categories}
            </span>
          </span>
        </Label>
      ) : null}
      {has('role') ? (
        <ChoiceField
          id={`${ids}-role`}
          label={t('imports.options.role')}
          value={options.role ?? 'collaborator'}
          onChange={(value) => set({ role: value as PreviewOptions['role'] })}
          choices={ROLES.map((role) => [role, t(`roles.${role}` as const)] as [string, string])}
          hint={info.options.role}
        />
      ) : null}
    </fieldset>
  );
}

function ChoiceField({
  id,
  label,
  value,
  onChange,
  choices,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  choices: [string, string][];
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {choices.map(([key, text]) => (
            <SelectItem key={key} value={key}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function TypeHelp({ info }: { info: ImportTypeInfo }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  return (
    <aside className="space-y-4 rounded-xl border border-border bg-card p-4 text-sm">
      <div className="space-y-2">
        <h2 className="font-semibold">{t('imports.help.template')}</h2>
        <p className="text-muted-foreground">{t('imports.help.templateHint')}</p>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            downloadTemplate(info.type)
              .catch((error: unknown) => toast.error(errorMessage(error, t)))
              .finally(() => setBusy(false));
          }}
        >
          <Download aria-hidden />
          {t('imports.help.download', { type: info.label.toLowerCase() })}
        </Button>
      </div>
      {info.presets.length > 0 ? (
        <div className="space-y-2">
          <h2 className="font-semibold">{t('imports.help.presets')}</h2>
          <ul className="space-y-2">
            {info.presets.map((preset) => (
              <li key={preset.id}>
                <span className="font-medium">{preset.label}</span>
                {preset.description ? (
                  <span className="block text-xs text-muted-foreground">{preset.description}</span>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{t('imports.help.notion')}</p>
        </div>
      ) : null}
      <div className="space-y-2">
        <h2 className="font-semibold">{t('imports.help.fields')}</h2>
        <ul className="space-y-1.5">
          {info.fields.map((field) => (
            <li key={field.name}>
              <span className="font-medium">
                {field.label}
                {field.required ? (
                  <span className="text-destructive" aria-label={t('imports.help.required')}>
                    {' '}
                    *
                  </span>
                ) : null}
              </span>
              {field.description ? (
                <span className="block text-xs text-muted-foreground">{field.description}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ Prévisualisation */

const STATUS_TONE: Record<RowStatus, StatusTone | null> = {
  valid: 'success',
  duplicate: 'warning',
  error: 'danger',
  skipped: null,
};

function PreviewStep({
  info,
  preview,
  file,
  headers,
  options,
  onRepreviewed,
  onCancel,
  onCommitted,
}: {
  info: ImportTypeInfo;
  preview: ImportPreview;
  file: File;
  headers: string[];
  options: PreviewOptions;
  onRepreviewed: (preview: ImportPreview) => void;
  onCancel: () => void;
  onCommitted: (result: ImportResult) => void;
}) {
  const { t } = useTranslation();
  const commit = useCommitImport();
  const [include, setInclude] = useState<Set<number>>(new Set());
  const [confirmPartial, setConfirmPartial] = useState(false);
  const [key] = useState(createIdempotencyKey);
  const { counts } = preview;
  const duplicatesCreated = preview.options.duplicates === 'create';
  const importable = counts.valid + (duplicatesCreated ? counts.duplicate : 0) + include.size;
  const source =
    info.presets.find((p) => p.id === preview.source)?.label ?? t('imports.preview.csv');

  const toggle = (line: number, on: boolean) =>
    setInclude((current) => {
      const next = new Set(current);
      if (on) next.add(line);
      else next.delete(line);
      return next;
    });

  const send = (partial: boolean) =>
    commit.mutate(
      { id: preview.id, confirmPartial: partial, includeRows: [...include], key },
      {
        onSuccess: (result) => {
          setConfirmPartial(false);
          onCommitted(result);
        },
        onError: (error) => {
          if (isApiError(error) && error.is('CONFIRMATION_REQUIRED')) setConfirmPartial(true);
          else toast.error(errorMessage(error, t));
        },
      },
    );

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-card p-4">
        <div className="min-w-0 space-y-1">
          <p className="font-medium break-all">{preview.file_name}</p>
          <p className="text-sm text-muted-foreground">
            {t('imports.preview.meta', {
              type: info.label,
              source,
              delimiter: preview.delimiter === '\t' ? 'tab' : preview.delimiter,
              expires: formatDateTime(preview.expires_at),
            })}
          </p>
          {preview.previously_imported_at ? (
            <p className="flex items-center gap-1.5 text-sm text-[var(--status-warning)]">
              <AlertTriangle className="size-4" aria-hidden />
              {t('imports.preview.alreadyImported', {
                date: formatDateTime(preview.previously_imported_at),
              })}
            </p>
          ) : null}
        </div>
        <dl className="grid grid-cols-3 gap-x-6 gap-y-2 text-sm sm:grid-cols-6">
          {(
            [
              ['total', counts.total],
              ['valid', counts.valid],
              ['duplicate', counts.duplicate],
              ['error', counts.error],
              ['skipped', counts.skipped],
              ['warnings', counts.with_warnings],
            ] as const
          ).map(([name, value]) => (
            <div key={name} className="flex flex-col">
              <dt className="text-xs text-muted-foreground">
                {t(`imports.counts.${name}` as const)}
              </dt>
              <dd className="text-lg font-semibold tabular-nums">{formatNumber(value)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <MappingCard
        info={info}
        preview={preview}
        file={file}
        headers={headers}
        options={options}
        onRepreviewed={onRepreviewed}
      />

      <RowsCard
        preview={preview}
        include={include}
        onToggle={toggle}
        onIncludeAll={(lines) => setInclude(new Set(lines))}
      />

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <Button variant="ghost" onClick={onCancel}>
          <ArrowLeft aria-hidden />
          {t('imports.preview.cancel')}
        </Button>
        <div className="flex items-center gap-3">
          {counts.error > 0 ? (
            <span className="text-sm text-muted-foreground">
              {t('imports.preview.errorsIgnored', { count: counts.error })}
            </span>
          ) : null}
          <Button
            disabled={importable === 0 || commit.isPending}
            onClick={() => (counts.error > 0 ? setConfirmPartial(true) : send(false))}
          >
            {commit.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <CheckCircle2 aria-hidden />
            )}
            {t('imports.preview.commit', { count: importable })}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmPartial}
        onOpenChange={setConfirmPartial}
        title={t('imports.preview.partialTitle')}
        description={t('imports.preview.partialDescription', {
          errors: counts.error,
          count: importable,
        })}
        confirmLabel={t('imports.preview.partialConfirm', { count: importable })}
        onConfirm={() => send(true)}
      />
    </div>
  );
}

function MappingCard({
  info,
  preview,
  file,
  headers,
  options,
  onRepreviewed,
}: {
  info: ImportTypeInfo;
  preview: ImportPreview;
  file: File;
  headers: string[];
  options: PreviewOptions;
  onRepreviewed: (preview: ImportPreview) => void;
}) {
  const { t } = useTranslation();
  const detected = preview.mapping.detected;
  const initial = useMemo(
    () =>
      Object.fromEntries(
        info.fields.map((field) => {
          const column = detected[field.name];
          return [field.name, column && headers.includes(column) ? column : NONE];
        }),
      ),
    [info.fields, detected, headers],
  );
  const [choice, setChoice] = useState<Record<string, string>>(initial);
  const [busy, setBusy] = useState(false);
  const changed = info.fields.some((field) => choice[field.name] !== initial[field.name]);

  const apply = async () => {
    setBusy(true);
    try {
      // Seuls les choix manuels sont envoyés ; le reste suit la détection (préréglage Notion compris).
      const mapping = Object.fromEntries(
        Object.entries(choice).filter(
          ([name, column]) => column !== NONE && column !== initial[name],
        ),
      );
      onRepreviewed(await previewImport(info.type, file, { ...options, mapping }));
      toast.success(t('imports.mapping.applied'));
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="mapping-title" className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h2 id="mapping-title" className="text-sm font-semibold">
            {t('imports.mapping.title')}
          </h2>
          <p className="text-xs text-muted-foreground">{t('imports.mapping.hint')}</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={!changed || busy}
          onClick={() => void apply()}
        >
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
          {t('imports.mapping.apply')}
        </Button>
      </div>
      <div className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
        {info.fields.map((field) => {
          const column = detected[field.name];
          const composed = column !== null && column !== undefined && !headers.includes(column);
          const id = `map-${field.name}`;
          return (
            <div key={field.name} className="space-y-1">
              <Label htmlFor={id} className="flex items-center gap-1">
                {field.label}
                {field.required ? <span className="text-destructive">*</span> : null}
              </Label>
              {composed ? (
                <p
                  id={id}
                  className="rounded-md border border-dashed border-border px-2.5 py-1.5 text-sm text-muted-foreground"
                >
                  {t('imports.mapping.composed', { column })}
                </p>
              ) : (
                <Select
                  value={choice[field.name] ?? NONE}
                  onValueChange={(value) => setChoice((c) => ({ ...c, [field.name]: value }))}
                >
                  <SelectTrigger
                    id={id}
                    className={cn(
                      'w-full',
                      field.required && choice[field.name] === NONE && 'border-destructive',
                    )}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t('imports.mapping.none')}</SelectItem>
                    {headers.map((header) => (
                      <SelectItem key={header} value={header}>
                        {header}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          );
        })}
      </div>
      {preview.mapping.unmapped.length ? (
        <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
          {t('imports.mapping.unmapped', { columns: preview.mapping.unmapped.join(', ') })}
        </p>
      ) : null}
    </section>
  );
}

function RowsCard({
  preview,
  include,
  onToggle,
  onIncludeAll,
}: {
  preview: ImportPreview;
  include: Set<number>;
  onToggle: (line: number, on: boolean) => void;
  onIncludeAll: (lines: number[]) => void;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<RowStatus | undefined>(
    preview.counts.error > 0 ? 'error' : undefined,
  );
  const [page, setPage] = useState(1);
  const rows = useImportRows(preview.id, status, page);
  const archivedLines = preview.archived_rows.map((row) => row.line);
  const tabs: (RowStatus | undefined)[] = [undefined, ...ROW_STATUSES];
  const countOf = (s: RowStatus | undefined) =>
    s === undefined
      ? preview.counts.total
      : s === 'valid'
        ? preview.counts.valid
        : s === 'duplicate'
          ? preview.counts.duplicate
          : s === 'error'
            ? preview.counts.error
            : preview.counts.skipped;

  return (
    <section aria-labelledby="rows-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="rows-title" className="text-sm font-semibold">
          {t('imports.rows.title')}
        </h2>
        {archivedLines.length > 0 ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onIncludeAll(include.size === archivedLines.length ? [] : archivedLines)}
          >
            {include.size === archivedLines.length
              ? t('imports.rows.unselectArchived')
              : t('imports.rows.reactivateAll', { count: archivedLines.length })}
          </Button>
        ) : null}
      </div>
      <nav
        aria-label={t('imports.rows.filter')}
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
      >
        {tabs.map((tab) => (
          <button
            key={tab ?? 'all'}
            type="button"
            aria-current={tab === status ? 'page' : undefined}
            onClick={() => {
              setStatus(tab);
              setPage(1);
            }}
            className={TAB_CLASS}
          >
            {t(`imports.rows.tabs.${tab ?? 'all'}` as const)}
            <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">
              {formatNumber(countOf(tab))}
            </span>
          </button>
        ))}
      </nav>
      {rows.isError ? <ErrorState error={rows.error} onRetry={() => void rows.refetch()} /> : null}
      {rows.isPending ? <LoadingState rows={5} /> : null}
      {rows.data ? (
        <div className="overflow-hidden rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-16 px-3 py-2 font-medium">
                  {t('imports.rows.line')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('imports.rows.label')}
                </th>
                <th scope="col" className="w-32 px-3 py-2 font-medium">
                  {t('imports.rows.status')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('imports.rows.messages')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.data.data.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                    {t('imports.rows.empty')}
                  </td>
                </tr>
              ) : (
                rows.data.data.map((row) => (
                  <RowLine
                    key={row.line}
                    row={row}
                    included={include.has(row.line)}
                    onToggle={onToggle}
                  />
                ))
              )}
            </tbody>
          </table>
          {rows.data.meta.total_pages > 1 ? (
            <div className="border-t border-border px-3 py-2">
              <DataTablePagination meta={rows.data.meta} onPageChange={setPage} />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function RowLine({
  row,
  included,
  onToggle,
}: {
  row: ImportRow;
  included: boolean;
  onToggle: (line: number, on: boolean) => void;
}) {
  const { t } = useTranslation();
  const tone = STATUS_TONE[row.status];
  const reactivable = row.archived && row.status === 'skipped' && row.data !== null;
  const statusLabel = t(`imports.rows.statuses.${row.status}` as const);
  return (
    <tr className={cn(included && 'bg-primary/5')}>
      <td className="px-3 py-2 align-top text-muted-foreground tabular-nums">{row.line}</td>
      <td className="px-3 py-2 align-top">
        <span className="font-medium break-words">{row.label}</span>
      </td>
      <td className="px-3 py-2 align-top">
        {tone ? (
          <StatusBadge tone={tone}>{statusLabel}</StatusBadge>
        ) : (
          <span className="text-xs text-muted-foreground">
            {row.archived ? t('imports.rows.statuses.archived') : statusLabel}
          </span>
        )}
      </td>
      <td className="space-y-1 px-3 py-2 align-top">
        {row.errors.map((message) => (
          <p key={message} className="text-destructive">
            {message}
          </p>
        ))}
        {row.duplicate_of ? (
          <p className="text-muted-foreground">
            {t('imports.rows.duplicateOf', { of: row.duplicate_of })}
          </p>
        ) : null}
        {row.warnings.map((message) => (
          <p key={message} className="flex items-start gap-1 text-[var(--status-warning)]">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {message}
          </p>
        ))}
        {reactivable ? (
          <Label className="flex items-center gap-2 font-normal">
            <Checkbox
              checked={included}
              onCheckedChange={(value) => onToggle(row.line, value === true)}
            />
            {t('imports.rows.reactivate')}
          </Label>
        ) : row.note ? (
          <p className="text-xs text-muted-foreground">{row.note}</p>
        ) : null}
      </td>
    </tr>
  );
}

/* ------------------------------------------------------------------ Résultat */

function DoneStep({
  result,
  type,
  onRestart,
}: {
  result: ImportResult;
  type: ImportType;
  onRestart: () => void;
}) {
  const { t } = useTranslation();
  const lines = [
    ['created', result.created],
    ['reactivated', result.reactivated_archived],
    ['skippedDuplicates', result.skipped_duplicates],
    ['skippedErrors', result.skipped_errors],
    ['skippedArchived', result.skipped_archived],
  ] as const;
  return (
    <section className="space-y-5 rounded-xl border border-border bg-card p-6">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="size-6 shrink-0 text-[var(--status-good)]" aria-hidden />
        <div>
          <h2 className="text-lg font-semibold">
            {t('imports.done.title', { count: result.created })}
          </h2>
          {result.already_committed ? (
            <p className="text-sm text-muted-foreground">{t('imports.done.already')}</p>
          ) : null}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {lines.map(([name, value]) => (
          <div key={name}>
            <dt className="text-xs text-muted-foreground">{t(`imports.done.${name}` as const)}</dt>
            <dd className="text-xl font-semibold tabular-nums">{formatNumber(value)}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link to={LIST_OF[type]}>{t('imports.done.open')}</Link>
        </Button>
        <Button variant="outline" onClick={onRestart}>
          <Upload aria-hidden />
          {t('imports.done.again')}
        </Button>
      </div>
    </section>
  );
}
