import { useTranslation } from 'react-i18next';
import { formatMoney, formatMoneyShort, formatNumber } from '@/lib/format';
import { BoardGrid, MiniStats, PersonAvatar, SPAN } from './board-ui';
import { ChartCard, NoData } from './charts/chart-card';
import {
  dayLabel,
  formatShare,
  monthLabel,
  monthTitle,
  MUTED_SERIES,
  SERIES,
  spansYears,
} from './charts/chart-utils';
import { BarList, Delta, Meter, SegmentedBar, StatTile, type MeterTone } from './charts/figures';
import { LineChart } from './charts/line-chart';
import type { MonthlyBoard } from './dashboards-schemas';

/** Taux de recouvrement : bon au-delà de 80 %, à surveiller sous 50 %. */
function collectionTone(rate: number | null): MeterTone {
  if (rate === null) return 'default';
  if (rate >= 80) return 'good';
  if (rate >= 50) return 'warning';
  return 'critical';
}

/** Tableau mensuel : les 8 widgets de la direction, en page d'accueil. */
export function MonthlyBoardView({ data }: { data: MonthlyBoard }) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(value, data.currency);
  const short = (value: number) => formatMoneyShort(value, data.currency);
  const defs = data.definitions;
  const previous = monthTitle(data.period.previous_month);
  const months = data.revenue_evolution.months;
  const withYear = spansYears(months.map((m) => m.month));
  const { revenue, cash, collection, orders } = data;

  return (
    <BoardGrid>
      {/* 1. CA du mois */}
      <ChartCard
        title={t('dashboards.monthly.revenue')}
        definition={defs.revenue}
        link={{ to: '/invoices', label: t('dashboards.open.invoices') }}
        className={SPAN.quarter}
      >
        <StatTile
          hero
          label={t('dashboards.monthly.revenueHt', { month: monthTitle(data.period.month) })}
          value={short(revenue.revenue_ht)}
          exact={money(revenue.revenue_ht)}
          delta={<Delta value={revenue.change_percent} against={previous} />}
          trend={months.map((m) => m.revenue_ht)}
        />
        <MiniStats
          items={[
            { label: t('dashboards.monthly.invoices'), value: formatNumber(revenue.invoices) },
            {
              label: t('dashboards.monthly.averageInvoice'),
              value: revenue.average_invoice_ht === null ? '—' : money(revenue.average_invoice_ht),
            },
            { label: t('dashboards.monthly.revenueTtc'), value: money(revenue.revenue_ttc) },
            {
              label: t('dashboards.monthly.previousMonth'),
              value: money(revenue.previous_revenue_ht),
            },
          ]}
        />
      </ChartCard>

      {/* 2. Évolution du CA */}
      <ChartCard
        title={t('dashboards.monthly.evolution')}
        definition={defs.revenue}
        className={SPAN.wide}
        table={{
          columns: [
            t('dashboards.month'),
            t('dashboards.series.revenue'),
            t('dashboards.series.previousYear'),
            t('dashboards.series.collected'),
          ],
          numeric: [1, 2, 3],
          rows: months.map((m) => [
            monthTitle(m.month),
            money(m.revenue_ht),
            money(m.previous_year_revenue_ht),
            money(m.collected),
          ]),
        }}
      >
        <LineChart
          ariaLabel={t('dashboards.monthly.evolution')}
          labels={months.map((m) => monthLabel(m.month, withYear))}
          tooltipLabels={months.map((m) => monthTitle(m.month))}
          format={money}
          series={[
            {
              key: 'revenue',
              label: t('dashboards.series.revenue'),
              color: SERIES[0],
              values: months.map((m) => m.revenue_ht),
              primary: true,
            },
            {
              key: 'collected',
              label: t('dashboards.series.collected'),
              color: SERIES[2],
              values: months.map((m) => m.collected),
            },
            {
              key: 'previous',
              label: t('dashboards.series.previousYear'),
              color: MUTED_SERIES,
              values: months.map((m) => m.previous_year_revenue_ht),
            },
          ]}
        />
      </ChartCard>

      {/* 3. Trésorerie du mois */}
      <ChartCard
        title={t('dashboards.monthly.cash')}
        definition={defs.cash}
        className={SPAN.quarter}
        table={{
          columns: [
            t('dashboards.day'),
            t('dashboards.series.inflows'),
            t('dashboards.series.outflows'),
            t('dashboards.series.balance'),
          ],
          numeric: [1, 2, 3],
          rows: cash.daily.map((d) => [
            dayLabel(d.date),
            money(d.inflows),
            money(d.outflows),
            money(d.balance),
          ]),
        }}
      >
        <StatTile
          label={t('dashboards.monthly.cashNet')}
          value={short(cash.net)}
          exact={money(cash.net)}
          delta={
            <p className="text-xs text-muted-foreground">
              {t('dashboards.monthly.previousNet', {
                amount: money(cash.previous_net),
                month: previous,
              })}
            </p>
          }
        />
        <MiniStats
          items={[
            { label: t('dashboards.series.inflows'), value: money(cash.inflows) },
            { label: t('dashboards.monthly.expensesPaid'), value: money(cash.expenses_paid) },
            ...(cash.includes_salaries && cash.salaries_paid !== null
              ? [{ label: t('dashboards.monthly.salariesPaid'), value: money(cash.salaries_paid) }]
              : []),
          ]}
        />
        {cash.daily.length > 1 ? (
          <LineChart
            height={120}
            ariaLabel={t('dashboards.monthly.balanceChart')}
            labels={cash.daily.map((d) => dayLabel(d.date))}
            format={money}
            series={[
              {
                key: 'balance',
                label: t('dashboards.series.balance'),
                color: SERIES[0],
                values: cash.daily.map((d) => d.balance),
                primary: true,
              },
            ]}
          />
        ) : null}
        {cash.inflows_by_method.length > 0 ? (
          <SegmentedBar
            parts={cash.inflows_by_method.map((m) => ({
              key: m.method,
              label: t(`dashboards.methods.${m.method}` as 'dashboards.methods.autre', {
                defaultValue: m.method,
              }),
              value: m.amount,
              display: money(m.amount),
            }))}
          />
        ) : null}
        {cash.includes_salaries ? (
          <p className="text-xs text-muted-foreground">{t('dashboards.monthly.salariesNote')}</p>
        ) : null}
      </ChartCard>

      {/* 4. Recouvrement */}
      <ChartCard
        title={t('dashboards.monthly.collection')}
        definition={defs.collection}
        link={{
          to: '/invoices',
          search: { status: 'overdue' },
          label: t('dashboards.open.overdue'),
        }}
        className={SPAN.quarter}
      >
        {collection.invoices_due === 0 ? (
          <NoData>{t('dashboards.monthly.nothingDue')}</NoData>
        ) : (
          <>
            <StatTile
              label={t('dashboards.monthly.collectionRate')}
              value={formatShare(collection.collection_rate_percent)}
              hint={t('dashboards.monthly.invoicesDue', { count: collection.invoices_due })}
            />
            <Meter
              value={collection.collection_rate_percent ?? 0}
              tone={collectionTone(collection.collection_rate_percent)}
            />
          </>
        )}
        <MiniStats
          items={[
            { label: t('dashboards.monthly.dueTtc'), value: money(collection.due_ttc) },
            { label: t('dashboards.monthly.settledTtc'), value: money(collection.settled_ttc) },
            { label: t('dashboards.monthly.remainingTtc'), value: money(collection.remaining_ttc) },
            {
              label: t('dashboards.monthly.overdueOpen'),
              value: money(collection.overdue_open_ttc),
            },
            {
              label: t('dashboards.monthly.collectedInMonth'),
              value: money(collection.collected_in_month),
            },
          ]}
        />
      </ChartCard>

      {/* 5. Top clients */}
      <ChartCard
        title={t('dashboards.monthly.topClients')}
        definition={defs.topClients}
        link={{ to: '/clients', label: t('dashboards.open.clients') }}
        className={SPAN.wide}
        table={{
          columns: [
            t('dashboards.client'),
            t('dashboards.series.revenue'),
            t('dashboards.share'),
            t('dashboards.monthly.invoices'),
          ],
          numeric: [1, 2, 3],
          rows: data.top_clients.clients.map((c) => [
            c.name,
            money(c.revenue_ht),
            formatShare(c.share_percent),
            formatNumber(c.invoices),
          ]),
        }}
      >
        {data.top_clients.clients.length === 0 ? (
          <NoData />
        ) : (
          <BarList
            rows={data.top_clients.clients.map((c) => ({
              key: c.id,
              name: c.name,
              label: c.name,
              value: c.revenue_ht,
              display: money(c.revenue_ht),
              hint: t('dashboards.monthly.clientHint', {
                share: formatShare(c.share_percent),
                count: c.invoices,
              }),
              to: '/clients/$clientId',
              params: { clientId: c.id },
            }))}
          />
        )}
      </ChartCard>

      {/* 6. Commandes */}
      <ChartCard
        title={t('dashboards.monthly.orders')}
        definition={defs.orders}
        className={SPAN.quarter}
      >
        <StatTile
          label={t('dashboards.monthly.ordersCount')}
          value={formatNumber(orders.count)}
          delta={<Delta value={orders.change_percent} against={previous} />}
        />
        <MiniStats
          items={[
            { label: t('dashboards.monthly.ordersTotal'), value: money(orders.total_ht) },
            {
              label: t('dashboards.monthly.averageOrder'),
              value: orders.average_order_ht === null ? '—' : money(orders.average_order_ht),
            },
          ]}
        />
        {orders.count > 0 ? (
          <SegmentedBar
            parts={[
              {
                key: 'quotes',
                label: t('dashboards.monthly.acceptedQuotes', {
                  count: orders.by_source.accepted_quotes.count,
                }),
                value: orders.by_source.accepted_quotes.total_ht,
                display: money(orders.by_source.accepted_quotes.total_ht),
              },
              {
                key: 'direct',
                label: t('dashboards.monthly.directInvoices', {
                  count: orders.by_source.direct_invoices.count,
                }),
                value: orders.by_source.direct_invoices.total_ht,
                display: money(orders.by_source.direct_invoices.total_ht),
              },
            ]}
          />
        ) : null}
      </ChartCard>

      {/* 7. Top offres */}
      <ChartCard
        title={t('dashboards.monthly.topOffers')}
        definition={defs.topOffers}
        className={SPAN.half}
        table={{
          columns: [
            t('dashboards.offer'),
            t('dashboards.series.revenue'),
            t('dashboards.share'),
            t('dashboards.quantity'),
          ],
          numeric: [1, 2, 3],
          rows: data.top_offers.offers.map((o) => [
            o.label,
            money(o.revenue_ht),
            formatShare(o.share_percent),
            formatNumber(o.quantity),
          ]),
        }}
      >
        {data.top_offers.offers.length === 0 ? (
          <NoData />
        ) : (
          <BarList
            rows={data.top_offers.offers.map((o) => ({
              key: o.label,
              name: o.label,
              label: o.label,
              value: o.revenue_ht,
              display: money(o.revenue_ht),
              hint: t('dashboards.monthly.offerHint', {
                share: formatShare(o.share_percent),
                quantity: formatNumber(o.quantity),
                count: o.documents,
              }),
            }))}
          />
        )}
      </ChartCard>

      {/* 8. Top équipe */}
      <ChartCard
        title={t('dashboards.monthly.topTeam')}
        definition={defs.topTeam}
        link={{ to: '/tasks', label: t('dashboards.open.tasks') }}
        className={SPAN.half}
        table={{
          columns: [
            t('dashboards.person'),
            t('dashboards.monthly.completed'),
            t('dashboards.monthly.onTime'),
          ],
          numeric: [1, 2],
          rows: data.top_team.members.map((m) => [
            m.name,
            formatNumber(m.completed),
            formatShare(m.on_time_rate_percent),
          ]),
        }}
      >
        {data.top_team.members.length === 0 ? (
          <NoData>{t('dashboards.monthly.noCompletedTask')}</NoData>
        ) : (
          <BarList
            rows={data.top_team.members.map((m) => ({
              key: m.user.id,
              name: m.name,
              label: m.name,
              leading: <PersonAvatar name={m.name} avatarUrl={m.user.avatar_url} />,
              value: m.completed,
              display: t('dashboards.monthly.tasksDone', { count: m.completed }),
              hint: t('dashboards.monthly.onTimeHint', {
                rate: formatShare(m.on_time_rate_percent),
                count: m.on_time,
              }),
            }))}
          />
        )}
      </ChartCard>
    </BoardGrid>
  );
}
