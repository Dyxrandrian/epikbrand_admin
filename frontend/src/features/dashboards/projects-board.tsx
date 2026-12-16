import { useTranslation } from 'react-i18next';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { getCompanyLocale } from '@/lib/company-locale';
import { BoardGrid, ItemList, PersonAvatar, SPAN } from './board-ui';
import { ChartCard, NoData } from './charts/chart-card';
import {
  dayLabel,
  formatShare,
  monthLabel,
  monthTitle,
  SERIES,
  spansYears,
} from './charts/chart-utils';
import { ColumnChart } from './charts/column-chart';
import { BarList, StatTile, StatusPill } from './charts/figures';
import type { ProjectsBoard } from './dashboards-schemas';

/** Projets : répartition, risques, avancement, budget, entonnoir des tâches, charge, délai moyen. */
export function ProjectsBoardView({ data }: { data: ProjectsBoard }) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(value, getCompanyLocale().currency);
  const evolution = data.status_distribution.evolution;
  const withYear = spansYears(evolution.map((m) => m.month));
  const throughput = data.task_funnel.weekly_throughput;
  const projectStatus = (status: string) =>
    t(`dashboards.projectStatus.${status}` as 'dashboards.projectStatus.ongoing', {
      defaultValue: status,
    });
  const taskStatus = (status: string) =>
    t(`dashboards.taskStatus.${status}` as 'dashboards.taskStatus.todo', { defaultValue: status });

  return (
    <BoardGrid>
      <ChartCard
        title={t('dashboards.projects.distribution')}
        className={SPAN.third}
        link={{ to: '/projects', label: t('dashboards.open.projects') }}
      >
        <StatTile
          label={t('dashboards.projects.active')}
          value={formatNumber(data.progress.active_projects)}
        />
        {data.status_distribution.current.length === 0 ? (
          <NoData />
        ) : (
          <BarList
            rows={data.status_distribution.current.map((s) => ({
              key: s.status,
              name: projectStatus(s.status),
              label: projectStatus(s.status),
              value: s.count,
              display: formatNumber(s.count),
            }))}
          />
        )}
        <StatTile
          label={t('dashboards.projects.leadTime')}
          value={
            data.lead_time.average_days === null
              ? '—'
              : t('dashboards.days', { count: Math.round(data.lead_time.average_days) })
          }
          hint={
            data.lead_time.median_days === null
              ? t('dashboards.projects.noLeadTime')
              : t('dashboards.projects.leadTimeHint', {
                  median: formatNumber(data.lead_time.median_days, { maximumFractionDigits: 1 }),
                  count: data.lead_time.completed_tasks,
                })
          }
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.projects.evolution')}
        className={SPAN.twoThirds}
        table={{
          columns: [
            t('dashboards.month'),
            t('dashboards.projects.created'),
            t('dashboards.projects.delivered'),
          ],
          numeric: [1, 2],
          rows: evolution.map((m) => [
            monthTitle(m.month),
            formatNumber(m.created),
            formatNumber(m.delivered),
          ]),
        }}
      >
        <ColumnChart
          ariaLabel={t('dashboards.projects.evolution')}
          labels={evolution.map((m) => monthLabel(m.month, withYear))}
          tooltipLabels={evolution.map((m) => monthTitle(m.month))}
          format={(value) => formatNumber(value)}
          series={[
            {
              key: 'created',
              label: t('dashboards.projects.created'),
              color: SERIES[0],
              values: evolution.map((m) => m.created),
            },
            {
              key: 'delivered',
              label: t('dashboards.projects.delivered'),
              color: SERIES[2],
              values: evolution.map((m) => m.delivered),
            },
          ]}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.projects.atRisk', { count: data.at_risk.total })}
        definition={t('dashboards.projects.atRiskRule', {
          days: data.thresholds.at_risk_days,
          progress: data.thresholds.at_risk_progress_percent,
        })}
        className={SPAN.third}
      >
        <ItemList
          empty={t('dashboards.projects.noRisk')}
          items={data.at_risk.projects.map((p) => ({
            key: p.id,
            title: p.title,
            meta: [p.client, p.deadline ? formatDate(p.deadline) : null]
              .filter(Boolean)
              .join(' · '),
            aside: (
              <StatusPill tone={p.days_left !== null && p.days_left < 0 ? 'critical' : 'warning'}>
                {p.days_left !== null && p.days_left < 0
                  ? t('dashboards.daysLate', { count: -p.days_left })
                  : t('dashboards.projects.progressShort', { progress: p.progress })}
              </StatusPill>
            ),
            to: '/projects/$projectId',
            params: { projectId: p.id },
          }))}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.projects.progress')}
        className={SPAN.third}
        table={{
          columns: [
            t('dashboards.project'),
            t('dashboards.projects.progressCol'),
            t('dashboards.projects.tasksDone'),
            t('dashboards.projects.deadline'),
          ],
          numeric: [1, 2],
          rows: data.progress.projects.map((p) => [
            p.title,
            `${p.progress} %`,
            `${p.tasks.done}/${p.tasks.total}`,
            p.deadline ? formatDate(p.deadline) : '—',
          ]),
        }}
      >
        {data.progress.projects.length === 0 ? (
          <NoData />
        ) : (
          <BarList
            max={100}
            rows={data.progress.projects.slice(0, 8).map((p) => ({
              key: p.id,
              name: p.title,
              label: p.title,
              value: p.progress,
              display: `${p.progress} %`,
              hint: t('dashboards.projects.progressHint', {
                done: p.tasks.done,
                total: p.tasks.total,
                deadline: p.deadline ? formatDate(p.deadline) : '—',
              }),
              to: '/projects/$projectId',
              params: { projectId: p.id },
            }))}
          />
        )}
      </ChartCard>

      <ChartCard
        title={t('dashboards.projects.budget')}
        className={SPAN.third}
        table={{
          columns: [
            t('dashboards.project'),
            t('dashboards.finance.budget'),
            t('dashboards.projects.consumed'),
            t('dashboards.share'),
          ],
          numeric: [1, 2, 3],
          rows: data.budget_vs_consumed.projects.map((p) => [
            p.title,
            money(p.budget_ht),
            money(p.consumed_ht),
            formatShare(p.consumed_percent),
          ]),
        }}
      >
        {data.budget_vs_consumed.projects.length === 0 ? (
          <NoData>{t('dashboards.projects.noBudget')}</NoData>
        ) : (
          <BarList
            max={100}
            rows={data.budget_vs_consumed.projects.slice(0, 8).map((p) => ({
              key: p.id,
              name: p.title,
              label: p.title,
              value: p.consumed_percent ?? 0,
              display: formatShare(p.consumed_percent, 0),
              hint: p.over_budget
                ? t('dashboards.projects.overBudget', {
                    consumed: money(p.consumed_ht),
                    budget: money(p.budget_ht),
                  })
                : t('dashboards.projects.budgetHint', {
                    consumed: money(p.consumed_ht),
                    budget: money(p.budget_ht),
                  }),
              color: p.over_budget ? 'var(--status-critical)' : undefined,
              to: '/projects/$projectId',
              params: { projectId: p.id },
            }))}
          />
        )}
      </ChartCard>

      <ChartCard
        title={t('dashboards.projects.funnel')}
        className={SPAN.third}
        link={{ to: '/tasks', label: t('dashboards.open.tasks') }}
      >
        <BarList
          rows={data.task_funnel.stages.map((s) => ({
            key: s.status,
            name: taskStatus(s.status),
            label: taskStatus(s.status),
            value: s.count,
            display: formatNumber(s.count),
          }))}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.projects.throughput')}
        className={SPAN.twoThirds}
        table={{
          columns: [t('dashboards.week'), t('dashboards.projects.tasksCompleted')],
          numeric: [1],
          rows: throughput.map((w) => [
            t('dashboards.weekOf', { date: dayLabel(w.week) }),
            formatNumber(w.done),
          ]),
        }}
      >
        <ColumnChart
          height={180}
          ariaLabel={t('dashboards.projects.throughput')}
          labels={throughput.map((w) => dayLabel(w.week))}
          tooltipLabels={throughput.map((w) => t('dashboards.weekOf', { date: dayLabel(w.week) }))}
          format={(value) => formatNumber(value)}
          series={[
            {
              key: 'done',
              label: t('dashboards.projects.tasksCompleted'),
              color: SERIES[0],
              values: throughput.map((w) => w.done),
            },
          ]}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.projects.workload')}
        definition={t('dashboards.projects.workloadRule', {
          open: data.workload.thresholds.open_tasks,
          overdue: data.workload.thresholds.overdue_tasks,
        })}
        className={SPAN.full}
        table={{
          columns: [
            t('dashboards.person'),
            t('dashboards.projects.open'),
            t('dashboards.projects.overdue'),
            t('dashboards.projects.done30'),
          ],
          numeric: [1, 2, 3],
          rows: data.workload.people.map((p) => [
            p.user.name,
            formatNumber(p.open),
            formatNumber(p.overdue),
            formatNumber(p.done_last_30_days),
          ]),
        }}
      >
        {data.workload.people.length === 0 ? (
          <NoData />
        ) : (
          <div className="grid gap-x-8 md:grid-cols-2">
            <BarList
              rows={data.workload.people.map((p) => ({
                key: p.user.id,
                name: p.user.name,
                label: (
                  <span className="flex items-center gap-2">
                    {p.user.name}
                    {p.overloaded ? (
                      <StatusPill tone="critical">{t('dashboards.projects.overloaded')}</StatusPill>
                    ) : null}
                  </span>
                ),
                leading: <PersonAvatar name={p.user.name} avatarUrl={p.user.avatar_url} />,
                value: p.open,
                display: t('dashboards.projects.openTasks', { count: p.open }),
                hint: t('dashboards.projects.workloadHint', {
                  overdue: p.overdue,
                  done: p.done_last_30_days,
                }),
                color: p.overloaded ? 'var(--status-critical)' : undefined,
              }))}
            />
          </div>
        )}
      </ChartCard>
    </BoardGrid>
  );
}
