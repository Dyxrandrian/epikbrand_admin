import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { formatDate, formatMoney, formatMoneyShort, formatNumber } from '@/lib/format';
import { BoardGrid, MiniStats, SPAN } from './board-ui';
import { ChartCard, NoData } from './charts/chart-card';
import { formatShare, monthLabel, monthTitle, SERIES, spansYears } from './charts/chart-utils';
import { ColumnChart } from './charts/column-chart';
import { BarList, Meter, StatTile, StatusPill, type MeterTone } from './charts/figures';
import type { FinanceBoard } from './dashboards-schemas';

const BREAKDOWNS = ['by_category', 'by_supplier', 'by_project'] as const;
type Breakdown = (typeof BREAKDOWNS)[number];
const RISK_TONE: Record<'low' | 'medium' | 'high', MeterTone> = {
  low: 'good',
  medium: 'warning',
  high: 'critical',
};

/** Finance : résultat, dépenses, créances, concentration client, devis, trésorerie prévue, paie (admin). */
export function FinanceBoardView({ data }: { data: FinanceBoard }) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(value, data.currency);
  const short = (value: number) => formatMoneyShort(value, data.currency);
  const [breakdown, setBreakdown] = useState<Breakdown>('by_category');
  const rve = data.revenue_vs_expenses;
  const withYear = spansYears(rve.months.map((m) => m.month));
  const withPayroll = data.includes_payroll;
  const forecast = data.cash_forecast;
  const quotes = data.quote_conversion;
  const concentration = data.revenue_by_client.concentration;
  const rows = data.expense_breakdown[breakdown];

  return (
    <BoardGrid>
      <ChartCard
        title={t('dashboards.finance.result')}
        className={SPAN.full}
        table={{
          columns: [
            t('dashboards.month'),
            t('dashboards.series.revenue'),
            t('dashboards.series.expenses'),
            ...(withPayroll ? [t('dashboards.series.payroll')] : []),
            t('dashboards.series.result'),
          ],
          numeric: withPayroll ? [1, 2, 3, 4] : [1, 2, 3],
          rows: rve.months.map((m) => [
            monthTitle(m.month),
            money(m.revenue_ht),
            money(m.expenses_ht),
            ...(withPayroll ? [money(m.payroll_gross ?? 0)] : []),
            money(m.result_ht),
          ]),
        }}
      >
        <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4">
          <StatTile
            label={t('dashboards.series.revenue')}
            value={short(rve.totals.revenue_ht)}
            exact={money(rve.totals.revenue_ht)}
          />
          <StatTile
            label={t('dashboards.series.expenses')}
            value={short(rve.totals.expenses_ht)}
            exact={money(rve.totals.expenses_ht)}
          />
          {withPayroll ? (
            <StatTile
              label={t('dashboards.series.payroll')}
              value={short(rve.totals.payroll_gross ?? 0)}
              exact={money(rve.totals.payroll_gross ?? 0)}
            />
          ) : null}
          <StatTile
            label={t('dashboards.finance.resultTotal')}
            value={short(rve.totals.result_ht)}
            exact={money(rve.totals.result_ht)}
            tone={rve.totals.result_ht < 0 ? 'alert' : undefined}
          />
        </div>
        <ColumnChart
          ariaLabel={t('dashboards.finance.result')}
          labels={rve.months.map((m) => monthLabel(m.month, withYear))}
          tooltipLabels={rve.months.map((m) => monthTitle(m.month))}
          format={money}
          series={[
            {
              key: 'revenue',
              label: t('dashboards.series.revenue'),
              color: SERIES[0],
              values: rve.months.map((m) => m.revenue_ht),
            },
            {
              key: 'expenses',
              label: t('dashboards.series.expenses'),
              color: SERIES[1],
              values: rve.months.map((m) => m.expenses_ht),
            },
            ...(withPayroll
              ? [
                  {
                    key: 'payroll',
                    label: t('dashboards.series.payroll'),
                    color: SERIES[2],
                    values: rve.months.map((m) => m.payroll_gross ?? 0),
                  },
                ]
              : []),
          ]}
        />
        {withPayroll ? (
          <p className="text-xs text-muted-foreground">{t('dashboards.finance.payrollNote')}</p>
        ) : null}
        {data.excluded.other_currency_documents > 0 ? (
          <p className="text-xs text-muted-foreground">
            {t('dashboards.finance.otherCurrency', {
              count: data.excluded.other_currency_documents,
            })}
          </p>
        ) : null}
      </ChartCard>

      <ChartCard
        title={t('dashboards.finance.expenseBreakdown')}
        className={SPAN.half}
        link={{ to: '/expenses', label: t('dashboards.open.expenses') }}
        table={{
          columns: [t('dashboards.label'), t('dashboards.amountHt'), t('dashboards.share')],
          numeric: [1, 2],
          rows: rows.map((r) => [r.label, money(r.amount_ht), formatShare(r.share_percent)]),
        }}
      >
        <fieldset className="flex w-fit gap-1 rounded-lg bg-muted p-1">
          <legend className="sr-only">{t('dashboards.finance.breakdownBy')}</legend>
          {BREAKDOWNS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={breakdown === item}
              onClick={() => setBreakdown(item)}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
            >
              {t(`dashboards.finance.${item}` as const)}
            </button>
          ))}
        </fieldset>
        {rows.length === 0 ? (
          <NoData>{t('dashboards.finance.noExpense')}</NoData>
        ) : (
          <BarList
            rows={rows.map((r) => ({
              key: r.id ?? r.label,
              name: r.label,
              label: r.label,
              value: r.amount_ht,
              display: money(r.amount_ht),
              hint: formatShare(r.share_percent),
            }))}
          />
        )}
      </ChartCard>

      <ChartCard
        title={t('dashboards.finance.receivables')}
        definition={data.definitions.receivablesAging}
        className={SPAN.half}
        link={{
          to: '/invoices',
          search: { status: 'overdue' },
          label: t('dashboards.open.overdue'),
        }}
        table={{
          columns: [
            t('dashboards.client'),
            t('dashboards.finance.due'),
            t('dashboards.finance.overdueInvoices'),
            t('dashboards.finance.oldestDue'),
          ],
          numeric: [1, 2],
          rows: data.receivables.by_client.map((c) => [
            c.name,
            money(c.due),
            formatNumber(c.overdue_invoices),
            c.oldest_due_date ? formatDate(c.oldest_due_date) : '—',
          ]),
        }}
      >
        <StatTile
          label={t('dashboards.finance.receivablesTotal')}
          value={short(data.receivables.total)}
          exact={money(data.receivables.total)}
          hint={t('dashboards.general.invoiceCount', { count: data.receivables.invoices })}
        />
        {data.receivables.total === 0 ? (
          <NoData>{t('dashboards.finance.noReceivable')}</NoData>
        ) : (
          <BarList
            rows={data.receivables.aging.map((b) => ({
              key: b.bucket,
              name: t(`dashboards.aging.${b.bucket}` as 'dashboards.aging.not_due', {
                defaultValue: b.bucket,
              }),
              label: t(`dashboards.aging.${b.bucket}` as 'dashboards.aging.not_due', {
                defaultValue: b.bucket,
              }),
              value: b.amount,
              display: money(b.amount),
              hint: formatShare(b.share_percent),
              color: b.bucket === 'not_due' ? 'var(--series-muted)' : undefined,
            }))}
          />
        )}
      </ChartCard>

      <ChartCard
        title={t('dashboards.finance.clientConcentration')}
        definition={data.definitions.concentration}
        className={SPAN.half}
        table={{
          columns: [t('dashboards.client'), t('dashboards.series.revenue'), t('dashboards.share')],
          numeric: [1, 2],
          rows: data.revenue_by_client.top.map((c) => [
            c.name,
            money(c.revenue_ht),
            formatShare(c.share_percent),
          ]),
        }}
      >
        {concentration.risk_level ? (
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={RISK_TONE[concentration.risk_level]}>
              {t(`dashboards.finance.risk.${concentration.risk_level}` as const)}
            </StatusPill>
            <span className="text-xs text-muted-foreground">
              {t('dashboards.finance.concentrationDetail', {
                top1: formatShare(concentration.top1_percent),
                top3: formatShare(concentration.top3_percent),
              })}
            </span>
          </div>
        ) : null}
        {data.revenue_by_client.top.length === 0 ? (
          <NoData />
        ) : (
          <BarList
            max={100}
            rows={data.revenue_by_client.top.map((c) => ({
              key: c.id,
              name: c.name,
              label: c.name,
              value: c.share_percent ?? 0,
              display: formatShare(c.share_percent),
              hint: money(c.revenue_ht),
              to: '/clients/$clientId',
              params: { clientId: c.id },
            }))}
          />
        )}
      </ChartCard>

      <ChartCard title={t('dashboards.finance.quotes')} className={SPAN.half}>
        <div className="grid grid-cols-2 gap-4">
          <StatTile
            label={t('dashboards.finance.acceptance')}
            value={formatShare(quotes.acceptance_rate_percent)}
          />
          <StatTile
            label={t('dashboards.finance.conversion')}
            value={formatShare(quotes.conversion_rate_percent)}
          />
        </div>
        {quotes.sent === 0 ? (
          <NoData>{t('dashboards.finance.noQuote')}</NoData>
        ) : (
          <BarList
            rows={[
              {
                key: 'sent',
                name: t('dashboards.finance.sent'),
                label: t('dashboards.finance.sent'),
                value: quotes.sent,
                display: formatNumber(quotes.sent),
                hint: money(quotes.quoted_ht),
              },
              {
                key: 'accepted',
                name: t('dashboards.finance.accepted'),
                label: t('dashboards.finance.accepted'),
                value: quotes.accepted,
                display: formatNumber(quotes.accepted),
              },
              {
                key: 'converted',
                name: t('dashboards.finance.converted'),
                label: t('dashboards.finance.converted'),
                value: quotes.converted,
                display: formatNumber(quotes.converted),
                hint: money(quotes.converted_ht),
              },
              {
                key: 'rejected',
                name: t('dashboards.finance.rejected'),
                label: t('dashboards.finance.rejected'),
                value: quotes.rejected,
                display: formatNumber(quotes.rejected),
                color: 'var(--series-muted)',
              },
            ]}
          />
        )}
      </ChartCard>

      <ChartCard
        title={t('dashboards.finance.forecast')}
        className={SPAN.half}
        table={{
          columns: [
            t('dashboards.month'),
            t('dashboards.finance.expectedIn'),
            t('dashboards.finance.expectedOut'),
            t('dashboards.finance.net'),
            t('dashboards.finance.cumulative'),
          ],
          numeric: [1, 2, 3, 4],
          rows: forecast.months.map((m) => [
            monthTitle(m.month),
            money(m.expected_inflows),
            money(m.expected_outflows),
            money(m.net),
            money(m.cumulative_net),
          ]),
        }}
      >
        <ColumnChart
          height={180}
          ariaLabel={t('dashboards.finance.forecast')}
          labels={forecast.months.map((m) => monthLabel(m.month))}
          tooltipLabels={forecast.months.map((m) => monthTitle(m.month))}
          format={money}
          series={[
            {
              key: 'in',
              label: t('dashboards.finance.expectedIn'),
              color: SERIES[0],
              values: forecast.months.map((m) => m.expected_inflows),
            },
            {
              key: 'out',
              label: t('dashboards.finance.expectedOut'),
              color: SERIES[1],
              values: forecast.months.map((m) => m.expected_outflows),
            },
          ]}
        />
        <MiniStats
          items={[
            {
              label: t('dashboards.finance.overdueCarried'),
              value: money(forecast.overdue_inflows_carried),
            },
            {
              label: t('dashboards.finance.cumulativeEnd'),
              value: money(forecast.months[forecast.months.length - 1]?.cumulative_net ?? 0),
            },
          ]}
        />
        {forecast.includes_payroll ? (
          <p className="text-xs text-muted-foreground">{t('dashboards.finance.forecastPayroll')}</p>
        ) : null}
      </ChartCard>

      {data.payroll ? (
        <ChartCard
          title={t('dashboards.finance.payroll')}
          className={SPAN.half}
          link={{ to: '/payroll', label: t('dashboards.open.payroll') }}
          table={{
            columns: [
              t('dashboards.month'),
              t('dashboards.finance.gross'),
              t('dashboards.finance.netPay'),
              t('dashboards.finance.employees'),
            ],
            numeric: [1, 2, 3],
            rows: data.payroll.months.map((m) => [
              monthTitle(m.month),
              money(m.gross),
              money(m.net),
              formatNumber(m.employees),
            ]),
          }}
        >
          <ColumnChart
            height={180}
            ariaLabel={t('dashboards.finance.payroll')}
            labels={data.payroll.months.map((m) => monthLabel(m.month, withYear))}
            tooltipLabels={data.payroll.months.map((m) => monthTitle(m.month))}
            format={money}
            series={[
              {
                key: 'gross',
                label: t('dashboards.finance.gross'),
                color: SERIES[0],
                values: data.payroll.months.map((m) => m.gross),
              },
              {
                key: 'net',
                label: t('dashboards.finance.netPay'),
                color: SERIES[2],
                values: data.payroll.months.map((m) => m.net),
              },
            ]}
          />
          <p className="text-xs text-muted-foreground">{t('dashboards.finance.payrollAudit')}</p>
        </ChartCard>
      ) : null}

      <ChartCard title={t('dashboards.finance.profitability')} className={SPAN.full}>
        {data.project_profitability.projects.length === 0 ? (
          <NoData />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{t('dashboards.finance.profitability')}</caption>
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th scope="col" className="py-1.5 pr-3 text-left font-medium">
                    {t('dashboards.project')}
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                    {t('dashboards.finance.budget')}
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                    {t('dashboards.finance.invoiced')}
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                    {t('dashboards.series.expenses')}
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                    {t('dashboards.finance.margin')}
                  </th>
                  <th scope="col" className="w-40 py-1.5 text-left font-medium">
                    {t('dashboards.finance.budgetConsumed')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.project_profitability.projects.map((p) => (
                  <tr key={p.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2 pr-3">
                      <Link
                        to="/projects/$projectId"
                        params={{ projectId: p.id }}
                        className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {p.title}
                      </Link>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {p.budget_ht === null ? '—' : money(p.budget_ht)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{money(p.invoiced_ht)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{money(p.expenses_ht)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {money(p.margin_ht)}
                      <span className="ml-1 text-xs text-muted-foreground">
                        {formatShare(p.margin_percent)}
                      </span>
                    </td>
                    <td className="py-2">
                      {p.budget_consumed_percent === null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span className="flex items-center gap-2">
                          <Meter
                            value={p.budget_consumed_percent}
                            tone={
                              p.budget_consumed_percent > 100
                                ? 'critical'
                                : p.budget_consumed_percent > 80
                                  ? 'warning'
                                  : 'default'
                            }
                          />
                          <span className="w-12 shrink-0 text-right text-xs tabular-nums">
                            {formatShare(p.budget_consumed_percent, 0)}
                          </span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>
    </BoardGrid>
  );
}
