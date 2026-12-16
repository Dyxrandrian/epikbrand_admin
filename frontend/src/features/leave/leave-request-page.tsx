import { useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { AlertTriangle, ArrowLeft, Ban, Check, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { DetailList } from '@/components/data/preview-panel';
import { Page } from '@/components/page';
import { Section } from '@/components/section';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { useAuthStore, useCan } from '@/features/auth';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  availableRequestActions,
  useDecideLeaveRequest,
  useLeaveRequest,
  type Decision,
  type LeaveRequestDetail,
} from './leave-api';
import {
  DecisionDialog,
  formatDays,
  LeavePeriod,
  PersonCell,
  RequestStatusBadge,
} from './request-ui';

const route = getRouteApi('/app/leave/$requestId');

/** Fiche d'une demande de congé : période, solde du demandeur, absences de l'équipe, décision. */
export function LeaveRequestPage() {
  const { t } = useTranslation();
  const { requestId } = route.useParams();
  const request = useLeaveRequest(requestId);
  const data = request.data;

  return (
    <Page
      title={data ? `${data.leave_type.name} — ${data.user.name}` : t('leave.sheet')}
      actions={data ? <LeaveActionBar request={data} /> : null}
    >
      <Button asChild variant="ghost" size="sm" className="-mt-4">
        <Link to="/leave">
          <ArrowLeft />
          {t('leave.backToList')}
        </Link>
      </Button>
      {request.isPending ? (
        <LoadingState />
      ) : request.isError ? (
        <ErrorState error={request.error} onRetry={() => void request.refetch()} />
      ) : (
        <LeaveRequestBody request={request.data} />
      )}
    </Page>
  );
}

function LeaveActionBar({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation();
  const meId = useAuthStore((state) => state.profile?.id);
  const privileged = useCan('POST /leave-requests/{id}/approve');
  const decide = useDecideLeaveRequest();
  const [dialog, setDialog] = useState<Decision | null>(null);
  const actions = availableRequestActions(request, privileged, meId);
  const own = request.user_id === meId;
  const person = request.user.name;
  const days = formatDays(request.days_count);

  const titles: Record<Decision, string> = {
    approve: t('leave.actions.approveTitle', { person }),
    reject: t('leave.actions.rejectTitle', { person }),
    cancel: own ? t('leave.actions.cancelTitleMine') : t('leave.actions.cancelTitle', { person }),
  };
  const descriptions: Record<Decision, string> = {
    approve: t('leave.actions.decisionDescription', {
      type: request.leave_type.name,
      count: request.days_count,
      days,
    }),
    reject: t('leave.actions.decisionDescription', {
      type: request.leave_type.name,
      count: request.days_count,
      days,
    }),
    cancel:
      request.status === 'approved'
        ? t('leave.actions.cancelApprovedDescription', { count: request.days_count, days })
        : t('leave.actions.cancelPendingDescription'),
  };
  const done: Record<Decision, string> = {
    approve: t('leave.actions.approved', { person }),
    reject: t('leave.actions.rejected', { person }),
    cancel: t('leave.actions.cancelled'),
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.approve ? (
        <Button onClick={() => setDialog('approve')}>
          <Check />
          {t('leave.actions.approve')}
        </Button>
      ) : null}
      {actions.reject ? (
        <Button variant="outline" onClick={() => setDialog('reject')}>
          <X />
          {t('leave.actions.reject')}
        </Button>
      ) : null}
      {actions.cancel ? (
        <Button variant="outline" onClick={() => setDialog('cancel')}>
          <Ban />
          {t('leave.actions.cancel')}
        </Button>
      ) : null}
      {privileged && own && request.status === 'pending' ? (
        <p className="text-sm text-muted-foreground">{t('leave.actions.selfForbidden')}</p>
      ) : null}
      <DecisionDialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        title={dialog ? titles[dialog] : ''}
        description={dialog ? descriptions[dialog] : undefined}
        confirmLabel={
          dialog === 'approve'
            ? t('leave.actions.approve')
            : dialog === 'reject'
              ? t('leave.actions.reject')
              : t('leave.actions.cancelConfirm')
        }
        tone={dialog === 'approve' ? 'default' : 'destructive'}
        onConfirm={async (comment) => {
          if (!dialog) return;
          await decide.mutateAsync({ id: request.id, action: dialog, comment });
          toast.success(done[dialog]);
        }}
      />
    </div>
  );
}

function LeaveRequestBody({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation();
  const decided = request.reviewed_at !== null;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-4">
        <Section title={t('leave.detail.request')}>
          <DetailList
            items={[
              {
                label: t('leave.fields.status'),
                value: <RequestStatusBadge status={request.status} />,
              },
              { label: t('leave.fields.person'), value: <PersonCell person={request.user} /> },
              { label: t('leave.fields.type'), value: request.leave_type.name },
              { label: t('leave.fields.period'), value: <LeavePeriod request={request} /> },
              {
                label: t('leave.fields.days'),
                value: t('leave.detail.daysValue', {
                  count: request.days_count,
                  days: formatDays(request.days_count),
                }),
              },
              { label: t('leave.fields.reason'), value: request.reason || '—' },
              { label: t('leave.fields.createdAt'), value: formatDateTime(request.created_at) },
              ...(decided
                ? [
                    {
                      label: t('leave.detail.decidedAt'),
                      value: formatDateTime(request.reviewed_at),
                    },
                    { label: t('leave.detail.comment'), value: request.review_comment || '—' },
                  ]
                : []),
            ]}
          />
        </Section>
        {request.team_overlaps ? <TeamOverlaps request={request} /> : null}
      </div>
      <BalanceCard request={request} />
    </div>
  );
}

/** Solde du demandeur pour ce type et l'année du début de la demande. */
function BalanceCard({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation();
  const line = request.balance;
  if (!line) {
    return (
      <Section title={t('leave.detail.balance')}>
        <p className="text-sm text-muted-foreground">
          {t('leave.form.noQuota', { type: request.leave_type.name })}
        </p>
      </Section>
    );
  }
  const remaining = line.remaining_days;
  const short = request.status === 'pending' && remaining !== null && remaining < 0;
  return (
    <Section title={t('leave.detail.balanceYear', { year: line.year })}>
      <DetailList
        items={[
          {
            label: t('leave.balances.allowance'),
            value: line.allowance_days === null ? '—' : formatDays(line.allowance_days),
          },
          { label: t('leave.balances.used'), value: formatDays(line.used_days) },
          { label: t('leave.balances.pending'), value: formatDays(line.pending_days) },
          {
            label: t('leave.balances.remaining'),
            value: (
              <span className={cn('font-semibold', short && 'text-destructive')}>
                {remaining === null ? '—' : formatDays(remaining)}
              </span>
            ),
          },
        ]}
      />
      <p className="text-xs text-muted-foreground">{t('leave.detail.balanceHint')}</p>
    </Section>
  );
}

/** Admin et manager : qui d'autre est absent pendant cette période (même poste en évidence). */
function TeamOverlaps({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation();
  const overlaps = request.team_overlaps ?? [];
  const sameJob = overlaps.filter((overlap) => overlap.same_job_title).length;
  return (
    <Section
      title={t('leave.detail.overlaps')}
      description={
        overlaps.length === 0
          ? t('leave.detail.noOverlap')
          : t('leave.detail.overlapsHint', { count: overlaps.length })
      }
    >
      {sameJob > 0 ? (
        <p
          role="note"
          className="flex items-center gap-2 rounded-md bg-warning-bg px-3 py-2 text-sm text-warning"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          {t('leave.detail.sameJobWarning', {
            count: sameJob,
            job: request.user.job_title ?? '',
          })}
        </p>
      ) : null}
      {overlaps.length > 0 ? (
        <ul className="divide-y divide-border">
          {overlaps.map((overlap) => (
            <li
              key={overlap.request_id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <PersonCell person={overlap.user} />
              <Link
                to="/leave/$requestId"
                params={{ requestId: overlap.request_id }}
                className={cn(
                  'text-sm hover:underline',
                  overlap.same_job_title && 'font-medium text-warning',
                )}
              >
                {overlap.leave_type.name} ·{' '}
                <LeavePeriod
                  request={{
                    start_date: overlap.start_date,
                    end_date: overlap.end_date,
                    start_half_day: false,
                    end_half_day: false,
                  }}
                />{' '}
                · {t('leave.daysShort', { days: formatDays(overlap.days_count) })}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </Section>
  );
}
