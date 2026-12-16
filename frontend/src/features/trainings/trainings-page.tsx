import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { Check, GraduationCap, Plus, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { DataTable } from '@/components/data/data-table';
import { ResetFilters, SelectFilter, type FilterOption } from '@/components/data/filter-bar';
import type { DataColumn } from '@/components/data/table-features';
import { DateField } from '@/components/forms/date-field';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { Page } from '@/components/page';
import { UserPicker } from '@/components/pickers/pickers';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore, useCan } from '@/features/auth';
import {
  availableRequestActions,
  DecisionDialog,
  PersonCell,
  REQUEST_STATUSES,
  RequestStatusBadge,
  TAB_CLASS,
  type RequestStatus,
} from '@/features/leave';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  useCreateTrainingRequest,
  useDecideTrainingRequest,
  useTrainingRequests,
  useTrainingSummary,
  type TrainingRequest,
} from './trainings-api';
import {
  PRIVILEGED_TRAINING_TABS,
  TRAINING_TABS,
  type TrainingsSearch,
  type TrainingTab,
} from './trainings-search';

const route = getRouteApi('/app/trainings');

/** Formations : demandes, file d'approbation, bilan des formations approuvées par personne. */
export function TrainingsPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const privileged = useCan('POST /training-requests/{id}/approve');
  const canRequest = useCan('POST /training-requests');
  const [creating, setCreating] = useState(false);

  const tabs = TRAINING_TABS.filter((tab) => privileged || !PRIVILEGED_TRAINING_TABS.includes(tab));
  const fallback: TrainingTab = privileged ? 'approvals' : 'mine';
  const tab: TrainingTab = search.tab && tabs.includes(search.tab) ? search.tab : fallback;

  const setSearch = (patch: Partial<TrainingsSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });

  return (
    <Page
      title={t('trainings.title')}
      description={privileged ? t('trainings.description') : t('trainings.descriptionMine')}
      actions={
        canRequest ? (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            {t('trainings.create')}
          </Button>
        ) : null
      }
    >
      {tabs.length > 1 ? (
        <nav
          aria-label={t('trainings.tabs.label')}
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
        >
          {tabs.map((item) => (
            <Link
              key={item}
              from="/trainings"
              to="/trainings"
              search={{ tab: item === fallback ? undefined : item }}
              replace
              aria-current={item === tab ? 'page' : undefined}
              className={TAB_CLASS}
            >
              {t(`trainings.tabs.${item}` as const)}
            </Link>
          ))}
        </nav>
      ) : null}

      {tab === 'summary' ? (
        <TrainingSummaryView search={search} setSearch={setSearch} />
      ) : (
        <TrainingsTable tab={tab} search={search} setSearch={setSearch} />
      )}

      <TrainingRequestDialog open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function TrainingsTable({
  tab,
  search,
  setSearch,
}: {
  tab: Exclude<TrainingTab, 'summary'>;
  search: TrainingsSearch;
  setSearch: (patch: Partial<TrainingsSearch>, keepPage?: boolean) => void;
}) {
  const { t } = useTranslation();
  const meId = useAuthStore((state) => state.profile?.id);
  const privileged = useCan('POST /training-requests/{id}/approve');
  const decide = useDecideTrainingRequest();
  const [deciding, setDeciding] = useState<{
    request: TrainingRequest;
    action: 'approve' | 'reject';
  } | null>(null);

  const list = useTrainingRequests({
    page: search.page,
    per_page: search.per_page,
    sort: search.sort ?? (tab === 'approvals' ? 'created_at' : '-created_at'),
    status: tab === 'approvals' ? 'pending' : search.status,
    user_id: tab === 'mine' ? (privileged ? meId : undefined) : search.user_id,
    from: search.from,
    to: search.to,
  });

  const showPerson = tab !== 'mine';
  const columns = useMemo<DataColumn<TrainingRequest>[]>(
    () => [
      {
        id: 'training_name',
        enableSorting: true,
        enableHiding: false,
        header: t('trainings.fields.name'),
        meta: { label: t('trainings.fields.name') },
        cell: ({ row }) => (
          <span className="flex min-w-0 flex-col">
            <Link
              to="/trainings/$requestId"
              params={{ requestId: row.original.id }}
              className="rounded-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {row.original.training_name}
            </Link>
            {row.original.description ? (
              <span className="line-clamp-1 text-xs text-muted-foreground">
                {row.original.description}
              </span>
            ) : null}
          </span>
        ),
      },
      ...(showPerson
        ? [
            {
              id: 'user',
              header: t('trainings.fields.person'),
              meta: { label: t('trainings.fields.person') },
              cell: ({ row }) => <PersonCell person={row.original.user} />,
            } satisfies DataColumn<TrainingRequest>,
          ]
        : []),
      {
        id: 'status',
        header: t('trainings.fields.status'),
        meta: { label: t('trainings.fields.status') },
        cell: ({ row }) => <RequestStatusBadge status={row.original.status} />,
      },
      {
        id: 'created_at',
        enableSorting: true,
        header: t('trainings.fields.createdAt'),
        meta: {
          label: t('trainings.fields.createdAt'),
          className: 'whitespace-nowrap text-muted-foreground',
        },
        cell: ({ row }) => formatDateTime(row.original.created_at),
      },
      {
        id: 'reviewed_at',
        enableSorting: true,
        header: t('trainings.fields.reviewedAt'),
        meta: {
          label: t('trainings.fields.reviewedAt'),
          className: 'whitespace-nowrap text-muted-foreground',
        },
        cell: ({ row }) => (row.original.reviewed_at ? formatDate(row.original.reviewed_at) : '—'),
      },
      ...(tab === 'approvals'
        ? [
            {
              id: 'actions',
              enableHiding: false,
              header: () => <span className="sr-only">{t('trainings.fields.actions')}</span>,
              meta: { label: t('trainings.fields.actions'), className: 'text-right' },
              cell: ({ row }) => {
                if (!availableRequestActions(row.original, privileged, meId).approve) return null;
                const person = row.original.user.name;
                return (
                  <span className="flex justify-end gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={t('trainings.actions.approveNamed', { person })}
                      onClick={() => setDeciding({ request: row.original, action: 'approve' })}
                    >
                      <Check />
                      {t('trainings.actions.approve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={t('trainings.actions.rejectNamed', { person })}
                      onClick={() => setDeciding({ request: row.original, action: 'reject' })}
                    >
                      <X />
                    </Button>
                  </span>
                );
              },
            } satisfies DataColumn<TrainingRequest>,
          ]
        : []),
    ],
    [t, showPerson, tab, privileged, meId],
  );

  const statusOptions: FilterOption<RequestStatus>[] = REQUEST_STATUSES.map((status) => ({
    value: status,
    label: t(`hr.status.${status}` as const),
  }));
  const filtersActive = Boolean(
    (tab !== 'approvals' && search.status) ||
    (tab !== 'mine' && search.user_id) ||
    search.from ||
    search.to,
  );
  const resetFilters = () =>
    setSearch({ status: undefined, user_id: undefined, from: undefined, to: undefined });
  const target = deciding?.request;

  return (
    <>
      <DataTable
        tableId={`trainings-${tab}`}
        columns={columns}
        data={list.data?.items}
        getRowId={(request) => request.id}
        meta={list.data?.meta}
        status={list.status}
        error={list.error}
        onRetry={() => void list.refetch()}
        isFetching={list.isFetching && list.isPlaceholderData}
        sort={search.sort}
        onSortChange={(sort) => setSearch({ sort })}
        onPageChange={(page) => setSearch({ page }, true)}
        onPerPageChange={(per_page) => setSearch({ per_page })}
        toolbar={
          <>
            {tab === 'approvals' ? null : (
              <SelectFilter
                label={t('trainings.fields.status')}
                value={search.status}
                options={statusOptions}
                onChange={(status) => setSearch({ status })}
              />
            )}
            {tab !== 'mine' && privileged ? (
              <UserPicker
                value={search.user_id ?? null}
                onChange={(id) => setSearch({ user_id: id ?? undefined })}
                placeholder={t('trainings.filters.allPeople')}
                className="w-52"
              />
            ) : null}
            <PeriodFilter search={search} setSearch={setSearch} />
            <ResetFilters active={filtersActive} onReset={resetFilters} />
          </>
        }
        empty={
          <EmptyState
            icon={GraduationCap}
            title={
              filtersActive ? t('trainings.emptyFiltered') : t(`trainings.empty.${tab}` as const)
            }
            description={
              filtersActive
                ? t('trainings.emptyFilteredHint')
                : t(`trainings.emptyHint.${tab}` as const)
            }
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  {t('filters.reset')}
                </Button>
              ) : undefined
            }
          />
        }
      />
      <DecisionDialog
        open={deciding !== null}
        onOpenChange={(open) => {
          if (!open) setDeciding(null);
        }}
        title={
          target && deciding
            ? t(
                deciding.action === 'approve'
                  ? 'trainings.actions.approveTitle'
                  : 'trainings.actions.rejectTitle',
                { person: target.user.name, name: target.training_name },
              )
            : ''
        }
        confirmLabel={
          deciding?.action === 'reject'
            ? t('trainings.actions.reject')
            : t('trainings.actions.approve')
        }
        tone={deciding?.action === 'reject' ? 'destructive' : 'default'}
        onConfirm={async (comment) => {
          if (!deciding) return;
          await decide.mutateAsync({ id: deciding.request.id, action: deciding.action, comment });
          toast.success(
            t(
              deciding.action === 'approve'
                ? 'trainings.actions.approved'
                : 'trainings.actions.rejected',
              { person: deciding.request.user.name },
            ),
          );
        }}
      />
    </>
  );
}

function PeriodFilter({
  search,
  setSearch,
}: {
  search: TrainingsSearch;
  setSearch: (patch: Partial<TrainingsSearch>) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <span>{t('trainings.filters.from')}</span>
      <DateField
        value={search.from ?? ''}
        max={search.to}
        onChange={(value) => setSearch({ from: value || undefined })}
        aria-label={t('trainings.filters.fromLabel')}
        className="h-8 w-36"
      />
      <span>{t('trainings.filters.to')}</span>
      <DateField
        value={search.to ?? ''}
        min={search.from}
        onChange={(value) => setSearch({ to: value || undefined })}
        aria-label={t('trainings.filters.toLabel')}
        className="h-8 w-36"
      />
    </div>
  );
}

/** Bilan : formations approuvées par personne sur la période choisie. */
function TrainingSummaryView({
  search,
  setSearch,
}: {
  search: TrainingsSearch;
  setSearch: (patch: Partial<TrainingsSearch>) => void;
}) {
  const { t } = useTranslation();
  const summary = useTrainingSummary(search.from, search.to);
  return (
    <section aria-label={t('trainings.summary.label')} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <PeriodFilter search={search} setSearch={setSearch} />
        <ResetFilters
          active={Boolean(search.from || search.to)}
          onReset={() => setSearch({ from: undefined, to: undefined })}
        />
      </div>
      {summary.isPending ? (
        <LoadingState />
      ) : summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      ) : summary.data.people.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title={t('trainings.summary.empty')}
          description={t('trainings.summary.emptyHint')}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {t('trainings.summary.total', {
              count: summary.data.total,
              people: summary.data.people.length,
            })}
          </p>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {summary.data.people.map((entry) => (
              <li
                key={entry.user.id}
                className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
              >
                <PersonCell person={entry.user} />
                <div className="min-w-0 flex-1 sm:max-w-md">
                  <p className="text-sm font-medium">
                    {t('trainings.summary.count', { count: entry.count })}
                  </p>
                  <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                    {entry.trainings.map((training) => (
                      <li key={training.id} className="flex justify-between gap-2">
                        <Link
                          to="/trainings/$requestId"
                          params={{ requestId: training.id }}
                          className="truncate hover:text-foreground hover:underline"
                        >
                          {training.training_name}
                        </Link>
                        <span className="shrink-0 tabular-nums">
                          {training.approved_at ? formatDate(training.approved_at) : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Demande de formation (page Formations, actions rapides). */
export function TrainingRequestDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open ? <TrainingRequestForm onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function TrainingRequestForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateTrainingRequest();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = z.object({
    training_name: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(200, t('trainings.form.nameTooLong')),
    description: z.string().max(5000, t('trainings.form.descriptionTooLong')),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { training_name: '', description: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const created = await create.mutateAsync({
        training_name: values.training_name,
        description: values.description.trim() || null,
      });
      toast.success(t('trainings.form.created'));
      onClose();
      void navigate({ to: '/trainings/$requestId', params: { requestId: created.id } });
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('trainings.form.title')}</DialogTitle>
        <DialogDescription>{t('trainings.form.description')}</DialogDescription>
      </DialogHeader>
      <Field label={t('trainings.fields.name')} error={errors.training_name?.message} required>
        {(control) => <Input {...control} {...form.register('training_name')} />}
      </Field>
      <Field
        label={t('trainings.fields.description')}
        description={t('trainings.form.descriptionHint')}
        error={errors.description?.message}
      >
        {(control) => <Textarea {...control} rows={4} {...form.register('description')} />}
      </Field>
      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('actions.working') : t('trainings.form.submit')}
        </Button>
      </DialogFooter>
    </form>
  );
}
