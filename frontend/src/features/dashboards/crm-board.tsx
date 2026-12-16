import { useTranslation } from 'react-i18next';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { BoardGrid, ItemList, SPAN } from './board-ui';
import { ChartCard, NoData } from './charts/chart-card';
import { monthLabel, monthTitle, SERIES, spansYears } from './charts/chart-utils';
import { ColumnChart } from './charts/column-chart';
import { BarList, Delta, StatTile } from './charts/figures';
import type { CrmBoard } from './dashboards-schemas';

/** CRM : nouveaux clients, échanges, clients à relancer, valeur et activité, clients dormants. */
export function CrmBoardView({ data }: { data: CrmBoard }) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(value, data.currency);
  const months = data.new_clients.months;
  const withYear = spansYears(months.map((m) => m.month));
  const interactions = data.interactions;
  const typeLabel = (type: string) =>
    t(`dashboards.interactionType.${type}` as 'dashboards.interactionType.call', {
      defaultValue: type,
    });

  return (
    <BoardGrid>
      <ChartCard
        title={t('dashboards.crm.newClients')}
        className={SPAN.twoThirds}
        link={{ to: '/clients', label: t('dashboards.open.clients') }}
        table={{
          columns: [t('dashboards.month'), t('dashboards.crm.new'), t('dashboards.crm.total')],
          numeric: [1, 2],
          rows: months.map((m) => [
            monthTitle(m.month),
            formatNumber(m.new_clients),
            formatNumber(m.total_clients),
          ]),
        }}
      >
        <StatTile
          label={t('dashboards.crm.thisMonth')}
          value={formatNumber(data.new_clients.current_month)}
          delta={
            <Delta
              value={data.new_clients.change_percent}
              against={monthTitle(data.period.previous_month)}
            />
          }
        />
        <ColumnChart
          height={180}
          ariaLabel={t('dashboards.crm.newClients')}
          labels={months.map((m) => monthLabel(m.month, withYear))}
          tooltipLabels={months.map((m) => monthTitle(m.month))}
          format={(value) => formatNumber(value)}
          series={[
            {
              key: 'new',
              label: t('dashboards.crm.new'),
              color: SERIES[0],
              values: months.map((m) => m.new_clients),
            },
          ]}
        />
      </ChartCard>

      <ChartCard title={t('dashboards.crm.interactions')} className={SPAN.third}>
        <StatTile
          label={t('dashboards.crm.interactionsIn', { month: monthTitle(interactions.month) })}
          value={formatNumber(interactions.total)}
        />
        {interactions.total === 0 ? (
          <NoData />
        ) : (
          <>
            <BarList
              rows={interactions.by_type.map((x) => ({
                key: x.type,
                name: typeLabel(x.type),
                label: typeLabel(x.type),
                value: x.count,
                display: formatNumber(x.count),
              }))}
            />
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t('dashboards.crm.byPerson')}
            </h3>
            <BarList
              rows={interactions.by_user.map((x) => ({
                key: x.user_id ?? x.name,
                name: x.name,
                label: x.name,
                value: x.count,
                display: formatNumber(x.count),
              }))}
            />
          </>
        )}
      </ChartCard>

      <ChartCard
        title={t('dashboards.crm.followUp', { count: data.to_follow_up.total })}
        definition={t('dashboards.crm.followUpRule', { days: data.thresholds.follow_up_days })}
        className={SPAN.third}
      >
        <ItemList
          empty={t('dashboards.crm.noFollowUp')}
          items={data.to_follow_up.clients.map((c) => ({
            key: c.id,
            title: c.name,
            meta: [c.contact, c.phone ?? c.email].filter(Boolean).join(' · '),
            aside: (
              <span className="text-xs text-muted-foreground">
                {c.last_interaction_at
                  ? t('dashboards.crm.lastContact', { date: formatDate(c.last_interaction_at) })
                  : t('dashboards.crm.neverContacted')}
              </span>
            ),
            to: '/clients/$clientId',
            params: { clientId: c.id },
          }))}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.crm.clientValue')}
        className={SPAN.third}
        table={{
          columns: [
            t('dashboards.client'),
            t('dashboards.series.revenue'),
            t('dashboards.crm.projects'),
            t('dashboards.crm.balanceDue'),
          ],
          numeric: [1, 2, 3],
          rows: data.client_value.clients.map((c) => [
            c.name,
            money(c.revenue_ht),
            formatNumber(c.projects),
            money(c.balance_due),
          ]),
        }}
      >
        {data.client_value.clients.length === 0 ? (
          <NoData />
        ) : (
          <BarList
            rows={data.client_value.clients.map((c) => ({
              key: c.id,
              name: c.name,
              label: c.name,
              value: c.revenue_ht,
              display: money(c.revenue_ht),
              hint: t('dashboards.crm.valueHint', { count: c.projects, due: money(c.balance_due) }),
              to: '/clients/$clientId',
              params: { clientId: c.id },
            }))}
          />
        )}
      </ChartCard>

      <ChartCard title={t('dashboards.crm.mostActive')} className={SPAN.third}>
        <ItemList
          empty={t('dashboards.noData')}
          items={data.most_active.clients.map((c) => ({
            key: c.id,
            title: c.name,
            meta: t('dashboards.crm.activityHint', {
              interactions: c.interactions,
              invoices: c.invoices,
            }),
            to: '/clients/$clientId',
            params: { clientId: c.id },
          }))}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.crm.dormant', { count: data.dormant.total })}
        definition={t('dashboards.crm.dormantRule', { days: data.thresholds.dormant_days })}
        className={SPAN.twoThirds}
      >
        <ItemList
          empty={t('dashboards.crm.noDormant')}
          items={data.dormant.clients.map((c) => ({
            key: c.id,
            title: c.name,
            aside: (
              <span className="text-xs text-muted-foreground">
                {c.last_activity_at
                  ? t('dashboards.crm.lastActivity', { date: formatDate(c.last_activity_at) })
                  : t('dashboards.crm.noActivity')}
              </span>
            ),
            to: '/clients/$clientId',
            params: { clientId: c.id },
          }))}
        />
      </ChartCard>
    </BoardGrid>
  );
}
