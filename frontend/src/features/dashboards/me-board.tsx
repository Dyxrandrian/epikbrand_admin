import { useTranslation } from 'react-i18next';
import { formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { BoardGrid, ItemList, SPAN } from './board-ui';
import { ChartCard, NoData } from './charts/chart-card';
import { formatShare, monthTitle, SERIES, weekdayLabel } from './charts/chart-utils';
import { ColumnChart } from './charts/column-chart';
import { BarList, Meter, StatTile } from './charts/figures';
import type { MeBoard } from './dashboards-schemas';

/** Mon espace : uniquement les données de la personne connectée (bulletins sans montant). */
export function MeBoardView({ data }: { data: MeBoard }) {
  const { t } = useTranslation();
  const { tasks, planned_week: week, leave } = data;
  const due = tasks.by_due;
  const taskStatus = (status: string) =>
    t(`dashboards.taskStatus.${status}` as 'dashboards.taskStatus.todo', { defaultValue: status });
  const leaveStatus = (status: string) =>
    t(`dashboards.leaveStatus.${status}` as 'dashboards.leaveStatus.pending', {
      defaultValue: status,
    });

  return (
    <BoardGrid>
      <ChartCard
        title={t('dashboards.me.tasks')}
        className={SPAN.third}
        link={{ to: '/tasks', label: t('dashboards.open.tasks') }}
      >
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          {[
            { key: 'overdue', value: due.overdue, alert: due.overdue > 0 },
            { key: 'today', value: due.today },
            { key: 'this_week', value: due.this_week },
          ].map((item) => (
            <div key={item.key} className="rounded-lg bg-muted/60 p-2">
              <p className="flex items-center justify-center gap-1.5 text-lg font-semibold text-foreground">
                {item.alert ? (
                  <span aria-hidden className="size-1.5 rounded-full bg-[var(--status-critical)]" />
                ) : null}
                {item.value}
              </p>
              <p className="text-muted-foreground">
                {t(`dashboards.me.due.${item.key}` as 'dashboards.me.due.today')}
              </p>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {t('dashboards.me.dueLater', { later: due.later, none: due.no_date })}
        </p>
        <BarList
          rows={tasks.by_status.map((s) => ({
            key: s.status,
            name: taskStatus(s.status),
            label: taskStatus(s.status),
            value: s.count,
            display: formatNumber(s.count),
          }))}
        />
        {tasks.completion_percent !== null ? (
          <div className="space-y-1">
            <p className="flex justify-between text-xs text-muted-foreground">
              <span>{t('dashboards.me.completion')}</span>
              <span className="tabular-nums">{formatShare(tasks.completion_percent, 0)}</span>
            </p>
            <Meter value={tasks.completion_percent} />
          </div>
        ) : null}
      </ChartCard>

      <ChartCard title={t('dashboards.me.nextTasks')} className={SPAN.third}>
        <ItemList
          empty={t('dashboards.me.noTask')}
          items={tasks.next.map((task) => ({
            key: task.id,
            title: task.title,
            meta: [task.project, taskStatus(task.status)].filter(Boolean).join(' · '),
            aside: task.end_date ? (
              <span className="text-xs text-muted-foreground">{formatDate(task.end_date)}</span>
            ) : undefined,
            to: '/tasks/$taskId',
            params: { taskId: task.id },
          }))}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.me.week')}
        className={SPAN.third}
        table={{
          columns: [t('dashboards.day'), t('dashboards.me.plannedTasks')],
          numeric: [1],
          rows: week.days.map((d) => [weekdayLabel(d.date), formatNumber(d.count)]),
        }}
      >
        <StatTile label={t('dashboards.me.plannedThisWeek')} value={formatNumber(week.total)} />
        <ColumnChart
          height={150}
          ariaLabel={t('dashboards.me.week')}
          labels={week.days.map((d) => weekdayLabel(d.date))}
          format={(value) => formatNumber(value)}
          series={[
            {
              key: 'tasks',
              label: t('dashboards.me.plannedTasks'),
              color: SERIES[0],
              values: week.days.map((d) => d.count),
            },
          ]}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.me.leave')}
        className={SPAN.third}
        link={{ to: '/leave', label: t('dashboards.open.leave') }}
      >
        {leave.balances.length === 0 ? (
          <NoData>{t('dashboards.me.noBalance')}</NoData>
        ) : (
          <ul className="flex flex-col gap-3">
            {leave.balances.map((b) => (
              <li key={b.leave_type.id} className="space-y-1">
                <p className="flex justify-between gap-2 text-sm">
                  <span className="truncate">{b.leave_type.name}</span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {b.has_quota && b.remaining_days !== null
                      ? t('dashboards.me.remaining', { count: b.remaining_days })
                      : t('dashboards.me.used', { count: b.used_days })}
                  </span>
                </p>
                {b.has_quota && b.allowance_days ? (
                  <Meter value={(b.used_days / b.allowance_days) * 100} />
                ) : null}
                <p className="text-xs text-muted-foreground">
                  {t('dashboards.me.balanceHint', {
                    used: b.used_days,
                    pending: b.pending_days,
                    allowance: b.allowance_days ?? '—',
                  })}
                </p>
              </li>
            ))}
          </ul>
        )}
        {leave.recent.length > 0 ? (
          <ItemList
            empty=""
            items={leave.recent.slice(0, 3).map((r) => ({
              key: r.id,
              title: `${r.leave_type} · ${leaveStatus(r.status)}`,
              meta: `${formatDate(r.start_date)} → ${formatDate(r.end_date)}`,
              to: '/leave/$requestId',
              params: { requestId: r.id },
            }))}
          />
        ) : null}
      </ChartCard>

      <ChartCard
        title={t('dashboards.me.notifications', { count: data.notifications.unread_count })}
        className={SPAN.third}
        link={{ to: '/notifications', label: t('dashboards.open.notifications') }}
      >
        <ItemList
          empty={t('dashboards.me.noNotification')}
          items={data.notifications.recent.map((n) => ({
            key: n.id,
            title: (
              <span className="flex items-center gap-2">
                {n.is_read ? null : (
                  <span
                    aria-label={t('dashboards.me.unread')}
                    className="size-1.5 shrink-0 rounded-full bg-[var(--series-1)]"
                  />
                )}
                <span className="truncate">{n.title}</span>
              </span>
            ),
            meta: formatDateTime(n.created_at),
            href: n.redirect_url?.startsWith('/') ? n.redirect_url : undefined,
          }))}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.me.projects')}
        className={SPAN.third}
        link={{ to: '/projects', label: t('dashboards.open.projects') }}
      >
        {data.projects.length === 0 ? (
          <NoData>{t('dashboards.me.noProject')}</NoData>
        ) : (
          <BarList
            max={100}
            rows={data.projects.map((p) => ({
              key: p.id,
              name: p.title,
              label: p.title,
              value: p.progress,
              display: `${p.progress} %`,
              hint: t('dashboards.me.projectHint', {
                count: p.my_open_tasks,
                deadline: p.deadline ? formatDate(p.deadline) : '—',
              }),
              to: '/projects/$projectId',
              params: { projectId: p.id },
            }))}
          />
        )}
      </ChartCard>

      <ChartCard
        title={t('dashboards.me.expenses')}
        className={SPAN.third}
        link={{ to: '/expenses', label: t('dashboards.open.expenses') }}
      >
        <div className="grid grid-cols-2 gap-4">
          <StatTile
            label={t('dashboards.me.expensesPending')}
            value={formatNumber(data.expenses.pending)}
          />
          <StatTile
            label={t('dashboards.me.expensesAwaiting')}
            value={formatNumber(data.expenses.awaiting_validation)}
          />
        </div>
      </ChartCard>

      <ChartCard
        title={t('dashboards.me.articles')}
        className={SPAN.third}
        link={{ to: '/articles', label: t('dashboards.open.articles') }}
      >
        <ItemList
          empty={t('dashboards.me.noArticle')}
          items={data.recent_articles.map((a) => ({
            key: a.id,
            title: a.title,
            meta: t('dashboards.me.viewedAt', { date: formatDateTime(a.viewed_at) }),
            to: '/articles/$articleId',
            params: { articleId: a.id },
          }))}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.me.payslips')}
        className={SPAN.third}
        link={{ to: '/my-payslips', label: t('dashboards.open.payslips') }}
      >
        <ItemList
          empty={t('dashboards.me.noPayslip')}
          items={data.recent_payslips.map((p) => ({
            key: p.id,
            title: <span className="capitalize">{monthTitle(p.month)}</span>,
            meta: p.payment_date
              ? t('dashboards.me.paidOn', { date: formatDate(p.payment_date) })
              : undefined,
            to: '/my-payslips/$salaryId',
            params: { salaryId: p.id },
          }))}
        />
      </ChartCard>
    </BoardGrid>
  );
}
