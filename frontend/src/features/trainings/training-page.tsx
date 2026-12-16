import { useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft, Ban, Check, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { DetailList } from '@/components/data/preview-panel';
import { Page } from '@/components/page';
import { Section } from '@/components/section';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { useAuthStore, useCan } from '@/features/auth';
import {
  availableRequestActions,
  DecisionDialog,
  PersonCell,
  RequestStatusBadge,
  type Decision,
} from '@/features/leave';
import { formatDateTime } from '@/lib/format';
import {
  useDecideTrainingRequest,
  useTrainingRequest,
  type TrainingRequest,
} from './trainings-api';

const route = getRouteApi('/app/trainings/$requestId');

/** Fiche d'une demande de formation et sa décision. */
export function TrainingPage() {
  const { t } = useTranslation();
  const { requestId } = route.useParams();
  const request = useTrainingRequest(requestId);
  const data = request.data;

  return (
    <Page
      title={data?.training_name ?? t('trainings.sheet')}
      description={data?.user.name}
      actions={data ? <TrainingActionBar request={data} /> : null}
    >
      <Button asChild variant="ghost" size="sm" className="-mt-4">
        <Link to="/trainings">
          <ArrowLeft />
          {t('trainings.backToList')}
        </Link>
      </Button>
      {request.isPending ? (
        <LoadingState />
      ) : request.isError ? (
        <ErrorState error={request.error} onRetry={() => void request.refetch()} />
      ) : (
        <Section title={t('trainings.detail.request')}>
          <DetailList
            items={[
              {
                label: t('trainings.fields.status'),
                value: <RequestStatusBadge status={request.data.status} />,
              },
              {
                label: t('trainings.fields.person'),
                value: <PersonCell person={request.data.user} />,
              },
              { label: t('trainings.fields.name'), value: request.data.training_name },
              {
                label: t('trainings.fields.description'),
                value: request.data.description ? (
                  <span className="whitespace-pre-line">{request.data.description}</span>
                ) : (
                  '—'
                ),
              },
              {
                label: t('trainings.fields.createdAt'),
                value: formatDateTime(request.data.created_at),
              },
              ...(request.data.reviewed_at
                ? [
                    {
                      label: t('trainings.fields.reviewedAt'),
                      value: formatDateTime(request.data.reviewed_at),
                    },
                    {
                      label: t('trainings.detail.comment'),
                      value: request.data.review_comment || '—',
                    },
                  ]
                : []),
            ]}
          />
        </Section>
      )}
    </Page>
  );
}

function TrainingActionBar({ request }: { request: TrainingRequest }) {
  const { t } = useTranslation();
  const meId = useAuthStore((state) => state.profile?.id);
  const privileged = useCan('POST /training-requests/{id}/approve');
  const decide = useDecideTrainingRequest();
  const [dialog, setDialog] = useState<Decision | null>(null);
  const actions = availableRequestActions(request, privileged, meId);
  const own = request.user_id === meId;
  const person = request.user.name;
  const name = request.training_name;

  const titles: Record<Decision, string> = {
    approve: t('trainings.actions.approveTitle', { person, name }),
    reject: t('trainings.actions.rejectTitle', { person, name }),
    cancel: t('trainings.actions.cancelTitle', { name }),
  };
  const done: Record<Decision, string> = {
    approve: t('trainings.actions.approved', { person }),
    reject: t('trainings.actions.rejected', { person }),
    cancel: t('trainings.actions.cancelled'),
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.approve ? (
        <Button onClick={() => setDialog('approve')}>
          <Check />
          {t('trainings.actions.approve')}
        </Button>
      ) : null}
      {actions.reject ? (
        <Button variant="outline" onClick={() => setDialog('reject')}>
          <X />
          {t('trainings.actions.reject')}
        </Button>
      ) : null}
      {actions.cancel ? (
        <Button variant="outline" onClick={() => setDialog('cancel')}>
          <Ban />
          {t('trainings.actions.cancel')}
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
        description={dialog === 'cancel' ? t('trainings.actions.cancelDescription') : undefined}
        confirmLabel={
          dialog === 'approve'
            ? t('trainings.actions.approve')
            : dialog === 'reject'
              ? t('trainings.actions.reject')
              : t('trainings.actions.cancelConfirm')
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
