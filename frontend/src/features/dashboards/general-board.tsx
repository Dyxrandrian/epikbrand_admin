import { useTranslation } from 'react-i18next';
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatMoneyShort,
  formatNumber,
} from '@/lib/format';
import { BoardGrid, ItemList, SPAN } from './board-ui';
import { ChartCard } from './charts/chart-card';
import { monthTitle } from './charts/chart-utils';
import { Delta, StatTile } from './charts/figures';
import type { GeneralBoard } from './dashboards-schemas';

/** Tableau général : chiffres clés, alertes, ce qui m'attend et l'activité récente. */
export function GeneralBoardView({ data }: { data: GeneralBoard }) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(value, data.currency);
  const short = (value: number) => formatMoneyShort(value, data.currency);
  const { kpis, alerts, todo, recent_activity: recent } = data;
  const pending = kpis.pending_requests;
  const awaiting = todo.awaiting_my_validation;

  return (
    <div className="space-y-4">
      <section
        aria-label={t('dashboards.general.kpis')}
        className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-6 gap-y-5 rounded-xl border border-border bg-card p-5"
      >
        <StatTile
          label={t('dashboards.general.revenue')}
          value={short(kpis.revenue_ht)}
          exact={money(kpis.revenue_ht)}
          delta={
            <Delta
              value={kpis.revenue_change_percent}
              against={monthTitle(data.period.previous_month)}
            />
          }
          to="/invoices"
        />
        <StatTile
          label={t('dashboards.general.collected')}
          value={short(kpis.collected)}
          exact={money(kpis.collected)}
        />
        <StatTile
          label={t('dashboards.general.unpaid')}
          value={short(kpis.unpaid_invoices.total)}
          exact={money(kpis.unpaid_invoices.total)}
          hint={t('dashboards.general.invoiceCount', { count: kpis.unpaid_invoices.count })}
          to="/invoices"
        />
        <StatTile
          label={t('dashboards.general.overdueInvoices')}
          value={short(kpis.overdue_invoices.total)}
          exact={money(kpis.overdue_invoices.total)}
          hint={t('dashboards.general.invoiceCount', { count: kpis.overdue_invoices.count })}
          tone={kpis.overdue_invoices.count > 0 ? 'alert' : undefined}
          to="/invoices"
          search={{ status: 'overdue' }}
        />
        <StatTile
          label={t('dashboards.general.projects')}
          value={formatNumber(kpis.ongoing_projects)}
          hint={t('dashboards.general.ongoing')}
          to="/projects"
        />
        <StatTile
          label={t('dashboards.general.tasks')}
          value={formatNumber(kpis.open_tasks)}
          hint={t('dashboards.general.overdueTasks', { count: kpis.overdue_tasks })}
          tone={kpis.overdue_tasks > 0 ? 'alert' : undefined}
          to="/tasks"
        />
        <StatTile
          label={t('dashboards.general.activeClients')}
          value={formatNumber(kpis.active_clients)}
          hint={t('dashboards.general.newClients', { count: kpis.new_clients })}
          to="/clients"
        />
        <StatTile
          label={t('dashboards.general.pending')}
          value={formatNumber(pending.leave + pending.training + pending.expenses)}
          hint={t('dashboards.general.pendingDetail', {
            leave: pending.leave,
            training: pending.training,
            expenses: pending.expenses,
          })}
          tone={pending.leave + pending.training + pending.expenses > 0 ? 'alert' : undefined}
        />
      </section>

      <BoardGrid>
        <ChartCard title={t('dashboards.general.todo')} className={SPAN.third}>
          <ul className="grid grid-cols-3 gap-2 text-center text-xs">
            {[
              { label: t('dashboards.general.leaveToValidate'), value: awaiting.leave_requests },
              {
                label: t('dashboards.general.trainingToValidate'),
                value: awaiting.training_requests,
              },
              { label: t('dashboards.general.expensesToValidate'), value: awaiting.expenses },
            ].map((item) => (
              <li key={item.label} className="rounded-lg bg-muted/60 p-2">
                <p className="text-lg font-semibold text-foreground">{item.value}</p>
                <p className="text-muted-foreground">{item.label}</p>
              </li>
            ))}
          </ul>
          <ItemList
            empty={t('dashboards.general.noTask')}
            items={todo.tasks.map((task) => ({
              key: task.id,
              title: task.title,
              meta: task.project ?? undefined,
              aside: task.end_date ? (
                <span
                  className={
                    task.is_overdue ? 'font-medium text-destructive' : 'text-muted-foreground'
                  }
                >
                  {task.is_overdue ? t('dashboards.late') : ''} {formatDate(task.end_date)}
                </span>
              ) : undefined,
              to: '/tasks/$taskId',
              params: { taskId: task.id },
            }))}
          />
          <p className="text-xs text-muted-foreground">
            {t('dashboards.general.unreadNotifications', { count: todo.unread_notifications })}
          </p>
        </ChartCard>

        <ChartCard title={t('dashboards.general.alerts')} className={SPAN.twoThirds}>
          <div className="grid gap-5 md:grid-cols-2">
            <AlertBlock
              title={t('dashboards.general.alertInvoices', {
                count: alerts.overdue_invoices.total,
              })}
              empty={t('dashboards.general.noOverdueInvoice')}
              items={alerts.overdue_invoices.items.map((i) => ({
                key: i.id,
                title: `${i.invoice_number ?? '—'} · ${i.client ?? ''}`,
                meta: t('dashboards.general.daysLate', { count: i.days_late }),
                aside: money(i.balance_due),
                to: '/invoices/$invoiceId',
                params: { invoiceId: i.id },
              }))}
            />
            <AlertBlock
              title={t('dashboards.general.alertProjects', { count: alerts.projects_due.total })}
              empty={t('dashboards.general.noProjectDue')}
              items={alerts.projects_due.items.map((p) => ({
                key: p.id,
                title: p.title,
                meta: p.deadline ? formatDate(p.deadline) : undefined,
                aside: t('dashboards.daysLeft', { count: p.days_left }),
                to: '/projects/$projectId',
                params: { projectId: p.id },
              }))}
            />
            <AlertBlock
              title={t('dashboards.general.alertTasks', { count: alerts.overdue_tasks.total })}
              empty={t('dashboards.general.noOverdueTask')}
              items={alerts.overdue_tasks.items.map((task) => ({
                key: task.id,
                title: task.title,
                meta: task.project ?? undefined,
                aside: task.end_date ? formatDate(task.end_date) : undefined,
                to: '/tasks/$taskId',
                params: { taskId: task.id },
              }))}
            />
            <AlertBlock
              title={t('dashboards.general.alertExpenses', {
                count: alerts.overdue_expenses.total,
              })}
              empty={t('dashboards.general.noOverdueExpense')}
              items={alerts.overdue_expenses.items.map((e) => ({
                key: e.id,
                title: e.title,
                meta: e.due_date ? formatDate(e.due_date) : undefined,
                aside: money(e.amount_ttc),
                to: '/expenses/$expenseId',
                params: { expenseId: e.id },
              }))}
            />
          </div>
        </ChartCard>

        <ChartCard title={t('dashboards.general.recentInvoices')} className={SPAN.half}>
          <ItemList
            empty={t('dashboards.noData')}
            items={recent.invoices.map((i) => ({
              key: i.id,
              title: `${i.invoice_number ?? t('dashboards.general.draft')} · ${i.client ?? ''}`,
              meta: `${t(`dashboards.docType.${i.type}` as 'dashboards.docType.invoice', { defaultValue: i.type })} · ${formatDateTime(i.created_at)}`,
              aside: formatMoney(i.total_ttc, i.currency),
              to: '/invoices/$invoiceId',
              params: { invoiceId: i.id },
            }))}
          />
        </ChartCard>
        <ChartCard title={t('dashboards.general.recentTasks')} className={SPAN.half}>
          <ItemList
            empty={t('dashboards.noData')}
            items={recent.tasks.map((task) => ({
              key: task.id,
              title: task.title,
              meta: [task.project, formatDateTime(task.created_at)].filter(Boolean).join(' · '),
              aside: (
                <span className="text-xs text-muted-foreground">
                  {t(`dashboards.taskStatus.${task.status}` as 'dashboards.taskStatus.todo', {
                    defaultValue: task.status,
                  })}
                </span>
              ),
              to: '/tasks/$taskId',
              params: { taskId: task.id },
            }))}
          />
        </ChartCard>
        <ChartCard title={t('dashboards.general.recentInteractions')} className={SPAN.half}>
          <ItemList
            empty={t('dashboards.noData')}
            items={recent.interactions.map((x) => ({
              key: x.id,
              title: x.summary ?? '—',
              meta: [x.client?.name, x.author, formatDateTime(x.date)].filter(Boolean).join(' · '),
              to: x.client ? '/clients/$clientId' : undefined,
              params: x.client ? { clientId: x.client.id } : undefined,
            }))}
          />
        </ChartCard>
        <ChartCard title={t('dashboards.general.recentClients')} className={SPAN.half}>
          <ItemList
            empty={t('dashboards.noData')}
            items={recent.clients.map((c) => ({
              key: c.id,
              title: c.name,
              meta: formatDateTime(c.created_at),
              to: '/clients/$clientId',
              params: { clientId: c.id },
            }))}
          />
        </ChartCard>
      </BoardGrid>
    </div>
  );
}

function AlertBlock({
  title,
  empty,
  items,
}: {
  title: string;
  empty: string;
  items: Parameters<typeof ItemList>[0]['items'];
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      <ItemList items={items} empty={empty} />
    </div>
  );
}
