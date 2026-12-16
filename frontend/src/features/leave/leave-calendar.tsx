import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { formatDate, toCompanyIsoDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useLeaveCalendar, type CalendarView, type LeaveCalendar } from './leave-api';
import { addDays, shiftMonth, weekday } from './leave-math';
import { TAB_CLASS, type HrPerson } from './request-ui';

type Day = LeaveCalendar['days'][number];
type Conflict = LeaveCalendar['conflicts'][number];

/**
 * Calendrier des absences approuvées (mois ou semaine). Les jours où plusieurs personnes
 * d'un même poste sont absentes ensemble sont signalés : c'est là que l'équipe se dégarnit.
 */
export function LeaveCalendarView({
  view,
  date,
  onChange,
}: {
  view: CalendarView;
  date: string | undefined;
  onChange: (patch: { view?: CalendarView; date?: string }) => void;
}) {
  const { t, i18n } = useTranslation();
  const today = toCompanyIsoDate();
  const anchor = date ?? today;
  const calendar = useLeaveCalendar(view, anchor);
  const data = calendar.data;

  const move = (delta: number) =>
    onChange({ date: view === 'month' ? shiftMonth(anchor, delta) : addDays(anchor, 7 * delta) });

  const title = data
    ? view === 'month'
      ? new Intl.DateTimeFormat(i18n.language, {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(`${data.from}T00:00:00Z`))
      : t('leave.calendar.weekOf', { from: formatDate(data.from), to: formatDate(data.to) })
    : '';

  return (
    <section aria-label={t('leave.calendar.label')} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label={
              view === 'month' ? t('leave.calendar.prevMonth') : t('leave.calendar.prevWeek')
            }
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={
              view === 'month' ? t('leave.calendar.nextMonth') : t('leave.calendar.nextWeek')
            }
            onClick={() => move(1)}
          >
            <ChevronRight />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onChange({ date: undefined })}>
            {t('leave.calendar.today')}
          </Button>
          <h2 className="ml-2 text-base font-semibold capitalize" aria-live="polite">
            {title}
          </h2>
        </div>
        <fieldset className="flex gap-1 rounded-lg bg-muted p-1">
          <legend className="sr-only">{t('leave.calendar.viewLabel')}</legend>
          {(['month', 'week'] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-current={item === view ? 'page' : undefined}
              className={TAB_CLASS}
              onClick={() => onChange({ view: item === 'month' ? undefined : item })}
            >
              {t(`leave.calendar.views.${item}` as const)}
            </button>
          ))}
        </fieldset>
      </div>

      {calendar.isPending ? (
        <LoadingState />
      ) : calendar.isError ? (
        <ErrorState error={calendar.error} onRetry={() => void calendar.refetch()} />
      ) : data ? (
        <>
          <CalendarGrid data={data} view={view} today={today} />
          <ConflictList data={data} />
          {data.absences.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('leave.calendar.none')}</p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function usePeople(data: LeaveCalendar) {
  const people = new Map<string, HrPerson>();
  for (const absence of data.absences) people.set(absence.user.id, absence.user);
  return people;
}

function CalendarGrid({
  data,
  view,
  today,
}: {
  data: LeaveCalendar;
  view: CalendarView;
  today: string;
}) {
  const { t, i18n } = useTranslation();
  const people = usePeople(data);
  const conflictsByDate = new Map<string, Conflict[]>();
  for (const conflict of data.conflicts)
    conflictsByDate.set(conflict.date, [...(conflictsByDate.get(conflict.date) ?? []), conflict]);

  // La grille commence un lundi : cases vides avant le premier jour du mois.
  const lead = data.days.length > 0 ? (weekday(data.days[0]!.date) + 6) % 7 : 0;
  const cells: (Day | null)[] = [...Array<null>(lead).fill(null), ...data.days];
  const weekdayFormat = new Intl.DateTimeFormat(i18n.language, {
    weekday: 'short',
    timeZone: 'UTC',
  });
  // 2024-01-01 est un lundi.
  const headers = Array.from({ length: 7 }, (_, i) =>
    weekdayFormat.format(new Date(Date.UTC(2024, 0, 1 + i))),
  );
  const max = view === 'month' ? 3 : 12;

  // Semaines complètes : cases vides en fin de grille.
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[44rem] table-fixed border-collapse">
        <caption className="sr-only">{t('leave.calendar.label')}</caption>
        <thead className="bg-muted/50">
          <tr>
            {headers.map((label) => (
              <th
                key={label}
                scope="col"
                className="border-b border-border px-2 py-1.5 text-left text-xs font-medium text-muted-foreground capitalize"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, row) => (
            <tr key={week.find(Boolean)?.date ?? row}>
              {week.map((day, index) =>
                day ? (
                  <DayCell
                    key={day.date}
                    day={day}
                    people={people}
                    conflicts={conflictsByDate.get(day.date) ?? []}
                    isToday={day.date === today}
                    max={max}
                    tall={view === 'week'}
                  />
                ) : (
                  <td
                    aria-hidden
                    key={`empty-${index}`}
                    className="border-r border-b border-border bg-muted/20"
                  />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DayCell({
  day,
  people,
  conflicts,
  isToday,
  max,
  tall,
}: {
  day: Day;
  people: Map<string, HrPerson>;
  conflicts: Conflict[];
  isToday: boolean;
  max: number;
  tall: boolean;
}) {
  const { t } = useTranslation();
  const conflictIds = new Set(conflicts.flatMap((conflict) => conflict.user_ids));
  const shown = day.absent.slice(0, max);
  const label = [
    formatDate(day.date),
    day.absent_count > 0 ? t('leave.calendar.absentCount', { count: day.absent_count }) : null,
    conflicts.length > 0 ? t('leave.calendar.conflictShort') : null,
  ]
    .filter(Boolean)
    .join(' — ');

  return (
    <td
      aria-label={label}
      className={cn(
        'border-r border-b border-border p-1.5 align-top',
        tall ? 'h-40' : 'h-24',
        !day.is_working_day && 'bg-muted/30',
        conflicts.length > 0 && 'bg-warning-bg/60',
      )}
    >
      <div className="flex items-center justify-between">
        <span
          className={cn(
            'flex size-6 items-center justify-center rounded-full text-xs tabular-nums',
            isToday ? 'bg-primary font-semibold text-primary-foreground' : 'text-muted-foreground',
          )}
        >
          {Number(day.date.slice(8, 10))}
        </span>
        {conflicts.length > 0 ? (
          <AlertTriangle
            className="size-3.5 text-warning"
            aria-label={t('leave.calendar.conflictShort')}
          />
        ) : null}
      </div>
      <ul className="mt-1 space-y-0.5">
        {shown.map((entry) => {
          const person = people.get(entry.user_id);
          return (
            <li
              key={entry.user_id}
              className={cn(
                'truncate rounded px-1 py-0.5 text-xs',
                conflictIds.has(entry.user_id)
                  ? 'bg-warning/20 font-medium text-foreground'
                  : 'bg-accent text-accent-foreground',
              )}
              title={person?.job_title ?? undefined}
            >
              {person?.name ?? '—'}
              {entry.fraction < 1 ? <span className="text-muted-foreground"> · ½</span> : null}
            </li>
          );
        })}
        {day.absent.length > max ? (
          <li className="px-1 text-xs text-muted-foreground">
            {t('leave.calendar.more', { count: day.absent.length - max })}
          </li>
        ) : null}
      </ul>
    </td>
  );
}

/** Chevauchements regroupés par poste : quelles personnes, quels jours. */
function ConflictList({ data }: { data: LeaveCalendar }) {
  const { t } = useTranslation();
  const people = usePeople(data);
  if (data.conflicts.length === 0) return null;

  const groups = new Map<string, { jobTitle: string; names: Set<string>; dates: string[] }>();
  for (const conflict of data.conflicts) {
    const key = `${conflict.job_title}|${[...conflict.user_ids].sort().join(',')}`;
    const group = groups.get(key) ?? {
      jobTitle: conflict.job_title,
      names: new Set(conflict.user_ids.map((id) => people.get(id)?.name ?? '—')),
      dates: [],
    };
    group.dates.push(conflict.date);
    groups.set(key, group);
  }

  return (
    <div
      role="note"
      className="space-y-2 rounded-lg border border-warning/40 bg-warning-bg px-4 py-3 text-sm"
    >
      <p className="flex items-center gap-2 font-semibold text-warning">
        <AlertTriangle className="size-4" aria-hidden />
        {t('leave.calendar.conflictsTitle', { count: data.conflicts.length })}
      </p>
      <ul className="space-y-1">
        {[...groups.values()].map((group) => (
          <li key={`${group.jobTitle}-${group.dates[0]}`}>
            {t('leave.calendar.conflictLine', {
              job: group.jobTitle,
              names: [...group.names].join(', '),
              dates: formatDates(group.dates),
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Jours consécutifs regroupés : « 3 févr. → 5 févr., 9 févr. ». */
function formatDates(dates: string[]): string {
  const sorted = [...dates].sort();
  const ranges: [string, string][] = [];
  for (const date of sorted) {
    const last = ranges.at(-1);
    if (last && addDays(last[1], 1) === date) last[1] = date;
    else ranges.push([date, date]);
  }
  return ranges
    .map(([from, to]) =>
      from === to ? formatDate(from) : `${formatDate(from)} → ${formatDate(to)}`,
    )
    .join(', ');
}
