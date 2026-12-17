import { getRouteApi, Link } from '@tanstack/react-router';
import { ScrollText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/data/data-table';
import { ResetFilters, SelectFilter, type FilterOption } from '@/components/data/filter-bar';
import type { DataColumn } from '@/components/data/table-features';
import { DateField } from '@/components/forms/date-field';
import { Page } from '@/components/page';
import { UserPicker } from '@/components/pickers/pickers';
import { EmptyState } from '@/components/states/empty-state';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { useAuditLogs, usePeopleNames } from './admin-api';
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES, type AuditLog } from './admin-schemas';
import type { AuditSearch } from './audit-search';

const route = getRouteApi('/app/audit');

/* Libellés connus (le serveur peut en renvoyer d'autres que les filtres du contrat). */
const ACTION_LABELS = [
  ...AUDIT_ACTIONS,
  'issue',
  'cancel',
  'convert',
  'quote_decided',
  'payment_recorded',
  'payment_deleted',
  'send',
  'validate',
  'pay',
  'approve',
  'reject',
  'run',
  'import',
] as const;
const ENTITY_LABELS = [
  ...AUDIT_ENTITY_TYPES,
  'leave_type',
  'article_category',
  'article_section',
  'structure_element_type',
  'expense_category',
  'label',
  'invoice_payment',
  'leave_request',
  'leave_balance',
  'training_request',
  'payroll_rule',
  'scheduled_job',
  'import',
] as const;
type ActionLabel = (typeof ACTION_LABELS)[number];
type EntityLabel = (typeof ENTITY_LABELS)[number];
const isAction = (v: string): v is ActionLabel => (ACTION_LABELS as readonly string[]).includes(v);
const isEntity = (v: string): v is EntityLabel => (ENTITY_LABELS as readonly string[]).includes(v);

/** Journal d'audit (admin) : qui a fait quoi, sur quel élément, avec les valeurs changées. */
export function AuditPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const people = usePeopleNames();
  const logs = useAuditLogs({
    page: search.page,
    per_page: search.per_page,
    entity_type: search.entity_type,
    action: search.action,
    user_id: search.user_id,
    entity_id: search.entity_id,
    from: search.from,
    to: search.to,
  });

  const setSearch = (patch: Partial<AuditSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });
  const filtersActive = Boolean(
    search.entity_type ||
    search.action ||
    search.user_id ||
    search.entity_id ||
    search.from ||
    search.to,
  );
  const reset = () =>
    setSearch({
      entity_type: undefined,
      action: undefined,
      user_id: undefined,
      entity_id: undefined,
      from: undefined,
      to: undefined,
    });

  const actionLabel = (v: string) => (isAction(v) ? t(`audit.actions.${v}` as const) : v);
  const entityLabel = (v: string) => (isEntity(v) ? t(`audit.entities.${v}` as const) : v);

  const columns: DataColumn<AuditLog>[] = [
    {
      id: 'created_at',
      header: t('audit.fields.date'),
      meta: { label: t('audit.fields.date'), className: 'whitespace-nowrap tabular-nums' },
      cell: ({ row }) => formatDateTime(row.original.created_at),
    },
    {
      id: 'user',
      header: t('audit.fields.user'),
      meta: { label: t('audit.fields.user'), className: 'whitespace-nowrap' },
      cell: ({ row }) =>
        row.original.user_id ? (
          <button
            type="button"
            className="hover:underline"
            title={t('audit.filterUser')}
            onClick={() => setSearch({ user_id: row.original.user_id ?? undefined })}
          >
            {people.data?.get(row.original.user_id) || t('audit.unknownUser')}
          </button>
        ) : (
          <span className="text-muted-foreground">{t('audit.system')}</span>
        ),
    },
    {
      id: 'action',
      header: t('audit.fields.action'),
      meta: { label: t('audit.fields.action'), className: 'whitespace-nowrap' },
      cell: ({ row }) => (
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
          {actionLabel(row.original.action)}
        </span>
      ),
    },
    {
      id: 'entity',
      header: t('audit.fields.entity'),
      meta: { label: t('audit.fields.entity') },
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span>{entityLabel(row.original.entity_type)}</span>
          <EntityLink type={row.original.entity_type} id={row.original.entity_id} />
        </span>
      ),
    },
    {
      id: 'changes',
      header: t('audit.fields.changes'),
      meta: { label: t('audit.fields.changes'), className: 'max-w-md' },
      cell: ({ row }) => <Changes changes={row.original.changes} />,
    },
    {
      id: 'ip_address',
      header: t('audit.fields.ip'),
      meta: { label: t('audit.fields.ip'), className: 'whitespace-nowrap text-muted-foreground' },
      cell: ({ row }) => row.original.ip_address ?? '—',
    },
  ];

  const actionOptions: FilterOption<(typeof AUDIT_ACTIONS)[number]>[] = AUDIT_ACTIONS.map((v) => ({
    value: v,
    label: t(`audit.actions.${v}` as const),
  }));
  const entityOptions: FilterOption<(typeof AUDIT_ENTITY_TYPES)[number]>[] = AUDIT_ENTITY_TYPES.map(
    (v) => ({ value: v, label: t(`audit.entities.${v}` as const) }),
  );

  return (
    <Page title={t('audit.title')} description={t('audit.description')}>
      <DataTable
        tableId="audit-logs"
        columns={columns}
        data={logs.data?.items}
        getRowId={(log) => log.id}
        meta={logs.data?.meta}
        status={logs.status}
        error={logs.error}
        onRetry={() => void logs.refetch()}
        isFetching={logs.isFetching && logs.isPlaceholderData}
        sort={undefined}
        onSortChange={() => undefined}
        onPageChange={(page) => setSearch({ page }, true)}
        onPerPageChange={(per_page) => setSearch({ per_page })}
        toolbar={
          <>
            <SelectFilter
              label={t('audit.fields.action')}
              value={search.action}
              options={actionOptions}
              onChange={(action) => setSearch({ action })}
            />
            <SelectFilter
              label={t('audit.fields.entity')}
              value={search.entity_type}
              options={entityOptions}
              onChange={(entity_type) => setSearch({ entity_type, entity_id: undefined })}
            />
            <UserPicker
              value={search.user_id ?? null}
              onChange={(id) => setSearch({ user_id: id ?? undefined })}
              placeholder={t('audit.allPeople')}
              className="w-52"
            />
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <span>{t('audit.from')}</span>
              <DateField
                value={search.from ?? ''}
                max={search.to}
                onChange={(value) => setSearch({ from: value || undefined })}
                aria-label={t('audit.fromLabel')}
                className="h-8 w-36"
              />
              <span>{t('audit.to')}</span>
              <DateField
                value={search.to ?? ''}
                min={search.from}
                onChange={(value) => setSearch({ to: value || undefined })}
                aria-label={t('audit.toLabel')}
                className="h-8 w-36"
              />
            </div>
            {search.entity_id ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearch({ entity_id: undefined })}
              >
                {t('audit.oneEntity')} ✕
              </Button>
            ) : null}
            <ResetFilters active={filtersActive} onReset={reset} />
          </>
        }
        empty={
          <EmptyState
            icon={ScrollText}
            title={filtersActive ? t('audit.emptyFiltered') : t('audit.empty')}
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={reset}>
                  {t('filters.reset')}
                </Button>
              ) : undefined
            }
          />
        }
      />
    </Page>
  );
}

/** Lien vers la fiche quand l'élément a une page ; sinon l'identifiant abrégé. */
function EntityLink({ type, id }: { type: string; id: string | null }) {
  const { t } = useTranslation();
  if (!id) return null;
  const className = 'text-xs text-muted-foreground hover:underline';
  const label = t('audit.open');
  switch (type) {
    case 'client':
      return (
        <Link to="/clients/$clientId" params={{ clientId: id }} className={className}>
          {label}
        </Link>
      );
    case 'project':
      return (
        <Link to="/projects/$projectId" params={{ projectId: id }} className={className}>
          {label}
        </Link>
      );
    case 'task':
      return (
        <Link to="/tasks/$taskId" params={{ taskId: id }} className={className}>
          {label}
        </Link>
      );
    case 'invoice':
      return (
        <Link to="/invoices/$invoiceId" params={{ invoiceId: id }} className={className}>
          {label}
        </Link>
      );
    case 'expense':
      return (
        <Link to="/expenses/$expenseId" params={{ expenseId: id }} className={className}>
          {label}
        </Link>
      );
    case 'article':
      return (
        <Link to="/articles/$articleId" params={{ articleId: id }} className={className}>
          {label}
        </Link>
      );
    default:
      return (
        <span className="font-mono text-xs text-muted-foreground" title={id}>
          {id.slice(0, 8)}
        </span>
      );
  }
}

type Snapshot = Record<string, unknown>;
const isObject = (v: unknown): v is Snapshot =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const show = (v: unknown): string =>
  v === null || v === undefined || v === '' ? '∅' : typeof v === 'string' ? v : JSON.stringify(v);

/** Valeurs changées : « champ : avant → après » (ou seulement la valeur créée / supprimée). */
function Changes({ changes }: { changes: unknown }) {
  const { t } = useTranslation();
  const data: unknown = typeof changes === 'string' ? safeParse(changes) : changes;
  if (!isObject(data)) return <span className="text-muted-foreground">—</span>;
  const before = isObject(data.before) ? data.before : {};
  const after = isObject(data.after) ? data.after : {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  if (keys.length === 0) return <span className="text-muted-foreground">—</span>;
  const line = (key: string) => (
    <li
      key={key}
      className="truncate"
      title={`${key} : ${show(before[key])} → ${show(after[key])}`}
    >
      <span className="text-muted-foreground">{key} : </span>
      {key in before ? (
        <>
          <span className="line-through decoration-muted-foreground/60">{show(before[key])}</span>
          {' → '}
        </>
      ) : null}
      <span>{key in after ? show(after[key]) : t('audit.removed')}</span>
    </li>
  );
  if (keys.length <= 3) return <ul className="space-y-0.5 text-xs">{keys.map(line)}</ul>;
  return (
    <div className="text-xs">
      <ul className="space-y-0.5">{keys.slice(0, 2).map(line)}</ul>
      <details>
        <summary className="cursor-pointer text-muted-foreground">
          {t('audit.more', { count: keys.length - 2 })}
        </summary>
        <ul className="mt-0.5 space-y-0.5">{keys.slice(2).map(line)}</ul>
      </details>
    </div>
  );
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
