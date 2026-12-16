import { useTranslation } from 'react-i18next';
import { formatDate, formatNumber } from '@/lib/format';
import { BoardGrid, ItemList, MiniStats, PersonAvatar, SPAN } from './board-ui';
import { ChartCard, NoData } from './charts/chart-card';
import { formatShare, monthLabel, monthTitle, SERIES, spansYears } from './charts/chart-utils';
import { BarList, StatTile } from './charts/figures';
import { LineChart } from './charts/line-chart';
import type { HrBoard } from './dashboards-schemas';

type Absence = HrBoard['absences']['today']['people'][number];

/** RH : absents, demandes en attente, taux d'absence, effectif et formations. */
export function HrBoardView({ data }: { data: HrBoard }) {
  const { t } = useTranslation();
  const rate = data.absence_rate.months;
  const withYear = spansYears(rate.map((m) => m.month));
  const pending = data.pending_requests;
  const headcount = data.headcount;
  const roleLabel = (role: string) => t(`roles.${role}` as 'roles.admin', { defaultValue: role });

  const absenceItems = (people: Absence[]) =>
    people.map((p) => ({
      key: p.request_id,
      title: (
        <span className="flex items-center gap-2">
          <PersonAvatar name={p.user.name} avatarUrl={p.user.avatar_url} />
          {p.user.name}
        </span>
      ),
      meta: `${p.leave_type.name} · ${formatDate(p.start_date)} → ${formatDate(p.end_date)}`,
      to: '/leave/$requestId' as const,
      params: { requestId: p.request_id },
    }));

  return (
    <BoardGrid>
      <ChartCard
        title={t('dashboards.hr.absentToday')}
        className={SPAN.third}
        link={{
          to: '/leave',
          search: { tab: 'calendar' },
          label: t('dashboards.open.leaveCalendar'),
        }}
      >
        {data.absences.today.is_working_day ? (
          <ItemList
            empty={t('dashboards.hr.nobodyAbsent')}
            items={absenceItems(data.absences.today.people)}
          />
        ) : (
          <NoData>{t('dashboards.hr.dayOff')}</NoData>
        )}
      </ChartCard>

      <ChartCard
        title={t('dashboards.hr.absentWeek', {
          from: formatDate(data.absences.this_week.from, 'short'),
          to: formatDate(data.absences.this_week.to, 'short'),
        })}
        className={SPAN.third}
      >
        <ItemList
          empty={t('dashboards.hr.nobodyAbsent')}
          items={absenceItems(data.absences.this_week.people)}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.hr.pending')}
        className={SPAN.third}
        link={{ to: '/leave', label: t('dashboards.open.leave') }}
      >
        <MiniStats
          items={[
            { label: t('dashboards.hr.pendingLeave'), value: formatNumber(pending.leave.total) },
            {
              label: t('dashboards.hr.pendingTraining'),
              value: formatNumber(pending.training.total),
            },
            {
              label: t('dashboards.hr.oldestWait'),
              value: t('dashboards.days', {
                count: Math.max(
                  pending.leave.oldest_waiting_days,
                  pending.training.oldest_waiting_days,
                ),
              }),
            },
            {
              label: t('dashboards.hr.averageWait'),
              value: t('dashboards.days', {
                count: Math.round(pending.leave.average_waiting_days),
              }),
            },
          ]}
        />
        <ItemList
          empty={t('dashboards.hr.noPending')}
          items={[
            ...pending.leave.items.map((r) => ({
              key: r.id,
              title: `${r.name} · ${r.type}`,
              meta: `${formatDate(r.startDate)} → ${formatDate(r.endDate)}`,
              aside: (
                <span className="text-xs text-muted-foreground">
                  {t('dashboards.hr.waiting', { count: r.waitingDays })}
                </span>
              ),
              to: '/leave/$requestId' as const,
              params: { requestId: r.id },
            })),
            ...pending.training.items.map((r) => ({
              key: r.id,
              title: `${r.name} · ${r.training}`,
              meta: t('dashboards.hr.trainingRequest'),
              aside: (
                <span className="text-xs text-muted-foreground">
                  {t('dashboards.hr.waiting', { count: r.waitingDays })}
                </span>
              ),
              to: '/trainings/$requestId' as const,
              params: { requestId: r.id },
            })),
          ]}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.hr.absenceRate')}
        definition={data.definitions.absence_rate}
        className={SPAN.twoThirds}
        table={{
          columns: [
            t('dashboards.month'),
            t('dashboards.hr.absenceDays'),
            t('dashboards.hr.workingDays'),
            t('dashboards.hr.rate'),
          ],
          numeric: [1, 2, 3],
          rows: rate.map((m) => [
            monthTitle(m.month),
            formatNumber(m.absence_days),
            formatNumber(m.working_days),
            formatShare(m.rate_percent),
          ]),
        }}
      >
        <LineChart
          ariaLabel={t('dashboards.hr.absenceRate')}
          labels={rate.map((m) => monthLabel(m.month, withYear))}
          tooltipLabels={rate.map((m) => monthTitle(m.month))}
          format={(value) => formatShare(value)}
          series={[
            {
              key: 'rate',
              label: t('dashboards.hr.rate'),
              color: SERIES[0],
              values: rate.map((m) => m.rate_percent ?? 0),
              primary: true,
            },
          ]}
        />
      </ChartCard>

      <ChartCard
        title={t('dashboards.hr.headcount')}
        className={SPAN.third}
        link={{ to: '/users', label: t('dashboards.open.users') }}
      >
        <StatTile
          label={t('dashboards.hr.active')}
          value={formatNumber(headcount.active)}
          hint={t('dashboards.hr.headcountHint', {
            arrivals: headcount.new_arrivals_in_month,
            invited: headcount.invited_not_accepted,
          })}
        />
        <BarList
          rows={headcount.by_job_title.map((j) => ({
            key: j.job_title ?? '—',
            name: j.job_title ?? t('dashboards.hr.noJobTitle'),
            label: j.job_title ?? t('dashboards.hr.noJobTitle'),
            value: j.count,
            display: formatNumber(j.count),
          }))}
        />
        <p className="text-xs text-muted-foreground">
          {headcount.by_role.map((r) => `${roleLabel(r.role)} : ${r.count}`).join(' · ')}
        </p>
      </ChartCard>

      <ChartCard
        title={t('dashboards.hr.trainings', { month: monthTitle(data.trainings.month) })}
        className={SPAN.full}
        link={{ to: '/trainings', label: t('dashboards.open.trainings') }}
      >
        <StatTile
          label={t('dashboards.hr.approvedTrainings')}
          value={formatNumber(data.trainings.approved)}
        />
        {data.trainings.people.length === 0 ? (
          <NoData>{t('dashboards.hr.noTraining')}</NoData>
        ) : (
          <ItemList
            empty=""
            items={data.trainings.people.map((p) => ({
              key: p.user_id,
              title: p.name,
              meta: p.trainings.join(', '),
              aside: formatNumber(p.count),
            }))}
          />
        )}
      </ChartCard>
    </BoardGrid>
  );
}
