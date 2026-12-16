import { useState } from 'react';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, CalendarDays, CheckSquare, Paperclip, Plus, Users, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { mediaUrl } from '@/api/media-url';
import { DetailList } from '@/components/data/preview-panel';
import { Page } from '@/components/page';
import { Section } from '@/components/section';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth';
import { AttachmentsPanel } from '@/features/files';
import { TaskDetailSheet, TaskFormDialog, TaskKanbanBoard } from '@/features/tasks';
import { FavoriteButton } from '@/features/shortcuts';
import { formatDate, formatMoney, formatPercent } from '@/lib/format';
import { initials } from '@/lib/initials';
import { cn } from '@/lib/utils';
import { ProgressMeter } from './progress-meter';
import { ProjectActions } from './project-actions';
import { ProjectStatusControl } from './project-status';
import {
  clientName,
  useProject,
  type ProjectDetail,
  type ProjectProfitability,
} from './projects-api';
import { PROJECT_TABS, type ProjectTab } from './projects-search';

const route = getRouteApi('/app/projects/$projectId');

const TAB_CLASS =
  'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm';

const TAB_ICONS = {
  tasks: CheckSquare,
  files: Paperclip,
  team: Users,
  profitability: Wallet,
} as const;

/** Fiche projet : en-tête (statut, échéance, avancement) et onglets tâches, fichiers, équipe, rentabilité. */
export function ProjectPage() {
  const { t } = useTranslation();
  const { projectId } = route.useParams();
  const navigate = useNavigate();
  const project = useProject(projectId);
  const data = project.data;

  return (
    <Page
      title={data?.title ?? t('projects.sheet')}
      description={data ? (clientName(data) ?? undefined) : undefined}
      actions={
        data ? (
          <div className="flex items-center gap-2">
            <FavoriteButton type="project" id={projectId} />
            <ProjectActions
              project={data}
              inlineEdit
              onDeleted={() => void navigate({ to: '/projects' })}
            />
          </div>
        ) : null
      }
    >
      <Link
        to="/projects"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('projects.backToList')}
      </Link>
      {project.isPending ? <LoadingState rows={8} /> : null}
      {project.isError ? (
        <ErrorState error={project.error} onRetry={() => void project.refetch()} />
      ) : null}
      {data ? <ProjectSheet project={data} /> : null}
    </Page>
  );
}

function ProjectSheet({ project }: { project: ProjectDetail }) {
  const { t } = useTranslation();
  const search = route.useSearch();
  const privileged = useCan('projects.all');
  // La rentabilité n'existe que pour admin et manager : l'onglet n'est pas proposé aux autres (R18).
  const tabs = PROJECT_TABS.filter((tab) => tab !== 'profitability' || privileged);
  const active: ProjectTab = search.tab && tabs.includes(search.tab) ? search.tab : 'tasks';
  const summary = project.tasks_summary;

  return (
    <div className="space-y-6">
      {project.archived_at ? (
        <p className="rounded-md border border-border bg-muted px-3 py-2 text-sm text-muted-foreground">
          {t('projects.archivedNotice', { date: formatDate(project.archived_at) })}
        </p>
      ) : null}

      <div className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">{t('projects.fields.status')}</p>
          <ProjectStatusControl project={project} />
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">{t('projects.fields.deadline')}</p>
          <p
            className={cn(
              'flex items-center gap-1.5 text-sm font-medium',
              project.is_overdue ? 'text-destructive' : 'text-foreground',
            )}
          >
            <CalendarDays className="size-4" aria-hidden />
            {project.deadline ? formatDate(project.deadline) : t('projects.noDeadline')}
            {project.is_overdue ? ` · ${t('projects.overdue')}` : ''}
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">{t('projects.fields.progress')}</p>
          <ProgressMeter value={project.progress} label={project.title ?? ''} />
          {summary ? (
            <p className="text-xs text-muted-foreground">
              {t('projects.tasksDone', { done: summary.done ?? 0, total: summary.total ?? 0 })}
            </p>
          ) : null}
        </div>
        {project.budget_ht !== undefined ? (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">{t('projects.fields.budget')}</p>
            <p className="text-sm font-medium text-foreground tabular-nums">
              {formatMoney(project.budget_ht)}
            </p>
          </div>
        ) : null}
      </div>

      {project.description ? (
        <p className="max-w-3xl text-sm whitespace-pre-line text-foreground">
          {project.description}
        </p>
      ) : null}

      <nav
        aria-label={t('projects.tabs.label')}
        className="flex gap-1 overflow-x-auto rounded-lg bg-muted p-1"
      >
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab];
          return (
            <Link
              key={tab}
              from="/projects/$projectId"
              to="/projects/$projectId"
              search={{ tab: tab === 'tasks' ? undefined : tab }}
              replace
              aria-current={tab === active ? 'page' : undefined}
              className={TAB_CLASS}
            >
              <Icon className="size-4" aria-hidden />
              {t(`projects.tabs.${tab}` as const)}
            </Link>
          );
        })}
      </nav>

      {active === 'tasks' ? <TasksTab project={project} /> : null}
      {active === 'files' && project.id ? (
        <AttachmentsPanel
          parent={{ kind: 'project', id: project.id }}
          canUpload={!project.archived_at}
        />
      ) : null}
      {active === 'team' ? <TeamTab project={project} /> : null}
      {active === 'profitability' ? <ProfitabilityTab project={project} /> : null}
    </div>
  );
}

/* ---------- Tâches ---------- */

/** Kanban du projet, avec le panneau de détail des tâches (module Tâches). */
function TasksTab({ project }: { project: ProjectDetail }) {
  const { t } = useTranslation();
  const canCreate = useCan('POST /tasks');
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const projectId = project.id ?? '';

  return (
    <Section
      title={t('projects.tabs.tasks')}
      description={t('projects.tasksHint')}
      actions={
        canCreate && !project.archived_at ? (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus />
            {t('projects.createTask')}
          </Button>
        ) : null
      }
    >
      <TaskKanbanBoard params={{ project_id: projectId }} onOpenTask={setOpenTask} />
      <TaskDetailSheet
        taskId={openTask}
        onOpenChange={(open) => !open && setOpenTask(null)}
        onOpenTask={setOpenTask}
      />
      <TaskFormDialog
        mode="create"
        projectId={projectId}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(task) => setOpenTask(task.id)}
      />
    </Section>
  );
}

/* ---------- Équipe ---------- */

function TeamTab({ project }: { project: ProjectDetail }) {
  const { t } = useTranslation();
  const team = project.team ?? [];
  return (
    <Section title={t('projects.tabs.team')} description={t('projects.teamHint')}>
      {team.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t('projects.teamEmpty')}
          description={t('projects.teamEmptyHint')}
          action={
            <Button asChild variant="outline" size="sm">
              <Link from="/projects/$projectId" to="/projects/$projectId" search={{}} replace>
                <CheckSquare />
                {t('projects.goToTasks')}
              </Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {team.map((member) => (
            <li
              key={member.id}
              className="flex items-center gap-3 rounded-md border border-border p-3"
            >
              <Avatar className="size-9">
                {member.avatar_url ? (
                  <AvatarImage src={mediaUrl(member.avatar_url)} alt="" />
                ) : null}
                <AvatarFallback className="text-xs">{initials(member.name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{member.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[member.job_title, t('projects.memberTasks', { count: member.tasks_count ?? 0 })]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/* ---------- Rentabilité ---------- */

function ProfitabilityTab({ project }: { project: ProjectDetail }) {
  const { t } = useTranslation();
  const data: ProjectProfitability | undefined = project.profitability;
  if (!data) {
    return (
      <Section title={t('projects.tabs.profitability')}>
        <EmptyState icon={Wallet} title={t('projects.profitability.empty')} />
      </Section>
    );
  }

  const percent = (value: number | null | undefined) =>
    value === null || value === undefined ? null : formatPercent(value / 100, 1);
  const margin = data.margin_ht ?? 0;

  return (
    <Section
      title={t('projects.tabs.profitability')}
      description={t('projects.profitability.hint')}
    >
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label={t('projects.profitability.budget')} value={formatMoney(data.budget_ht)} />
        <Metric
          label={t('projects.profitability.invoiced')}
          value={formatMoney(data.invoiced_ht)}
          hint={t('projects.profitability.ttc', { amount: formatMoney(data.invoiced_ttc) })}
        />
        <Metric
          label={t('projects.profitability.collected')}
          value={formatMoney(data.collected_ttc)}
        />
        <Metric
          label={t('projects.profitability.expenses')}
          value={formatMoney(data.expenses_ht)}
        />
      </dl>
      <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
        <Metric
          label={t('projects.profitability.margin')}
          value={formatMoney(margin)}
          hint={(() => {
            const marginPercent = percent(data.margin_percent);
            return marginPercent
              ? t('projects.profitability.marginPercent', { percent: marginPercent })
              : t('projects.profitability.noInvoice');
          })()}
          tone={margin < 0 ? 'negative' : 'default'}
        />
        <div className="space-y-2">
          <DetailList
            items={[
              {
                label: t('projects.profitability.budgetConsumed'),
                value:
                  percent(data.budget_consumed_percent) ?? t('projects.profitability.noBudget'),
              },
            ]}
          />
          {data.budget_consumed_percent !== null && data.budget_consumed_percent !== undefined ? (
            <progress
              value={Math.min(100, Math.max(0, data.budget_consumed_percent))}
              max={100}
              aria-label={t('projects.profitability.budgetConsumed')}
              className={cn(
                'h-1.5 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-muted',
                data.budget_consumed_percent > 100
                  ? '[&::-moz-progress-bar]:bg-destructive [&::-webkit-progress-value]:bg-destructive'
                  : '[&::-moz-progress-bar]:bg-primary [&::-webkit-progress-value]:bg-primary',
              )}
            />
          ) : null}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t('projects.profitability.note')}</p>
    </Section>
  );
}

function Metric({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'negative';
}) {
  return (
    <div className="space-y-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'text-lg font-semibold tabular-nums',
          tone === 'negative' ? 'text-destructive' : 'text-foreground',
        )}
      >
        {value}
      </dd>
      {hint ? <dd className="text-xs text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}
