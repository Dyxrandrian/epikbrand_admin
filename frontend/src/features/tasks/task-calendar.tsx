import { useMemo, useState } from 'react';
import FullCalendar, { type EventDropInfo, type EventInput } from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import frLocale from '@fullcalendar/react/locales/fr';
import classicTheme from '@fullcalendar/react/themes/classic';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/classic/theme.css';
import '@fullcalendar/react/themes/classic/palette.css';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';
import { ErrorState } from '@/components/states/error-state';
import { useCan } from '@/features/auth';
import { toCompanyIsoDate } from '@/lib/format';
import { companyDayToIso, daysBetween, shiftDay } from '@/lib/zoned-date';
import {
  useInvalidateTasks,
  useTaskCalendar,
  useUpdateTask,
  type CalendarParams,
  type Task,
} from './tasks-api';

const DAY_MS = 86_400_000;

/** Couleurs du thème (R31) : terminée en sourdine, en retard en rouge, sinon couleur principale. */
function colorsOf(task: Task) {
  if (task.status === 'done')
    return {
      backgroundColor: 'var(--muted)',
      borderColor: 'var(--border)',
      textColor: 'var(--muted-foreground)',
    };
  if (task.is_overdue)
    return {
      backgroundColor: 'var(--destructive)',
      borderColor: 'var(--destructive)',
      textColor: 'var(--primary-foreground)',
    };
  return {
    backgroundColor: 'var(--primary)',
    borderColor: 'var(--primary)',
    textColor: 'var(--primary-foreground)',
  };
}

/**
 * Calendrier des échéances. Admin et manager déplacent une tâche d'un jour à l'autre : l'échéance
 * (et le début, du même nombre de jours) suit ; en cas de refus, la tâche revient à sa date.
 */
export function TaskCalendarView({
  filters,
  onOpenTask,
}: {
  filters: Omit<CalendarParams, 'from' | 'to'>;
  onOpenTask: (id: string) => void;
}) {
  const { t } = useTranslation();
  const canMove = useCan('tasks.manage');
  const update = useUpdateTask();
  const invalidate = useInvalidateTasks();
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const calendar = useTaskCalendar(range ? { ...range, ...filters } : null);

  const events = useMemo<EventInput[]>(
    () =>
      (calendar.data?.projects ?? []).flatMap((group) =>
        group.tasks.flatMap((task) =>
          task.end_date
            ? [
                {
                  id: task.id,
                  title: task.title,
                  // Jour de l'échéance dans le fuseau de l'entreprise (R27).
                  start: toCompanyIsoDate(new Date(task.end_date)),
                  allDay: true,
                  editable: canMove && !task.archived_at,
                  extendedProps: { task, project: group.project.title },
                  ...colorsOf(task),
                },
              ]
            : [],
        ),
      ),
    [calendar.data, canMove],
  );

  const onDrop = async (info: EventDropInfo) => {
    const task = info.event.extendedProps.task as Task | undefined;
    const day = info.event.startStr.slice(0, 10);
    if (!task?.end_date || !day) {
      info.revert();
      return;
    }
    const delta = daysBetween(toCompanyIsoDate(new Date(task.end_date)), day);
    try {
      await update.mutateAsync({
        id: task.id,
        body: {
          version: task.version,
          end_date: companyDayToIso(day, 'end'),
          ...(task.start_date
            ? {
                start_date: companyDayToIso(
                  shiftDay(toCompanyIsoDate(new Date(task.start_date)), delta),
                  'start',
                ),
              }
            : {}),
        },
      });
      toast.success(t('tasks.calendar.moved', { title: task.title }));
    } catch (error) {
      info.revert();
      if (isApiError(error) && error.is('VERSION_CONFLICT')) {
        invalidate();
        toast.error(t('tasks.versionConflict'));
        return;
      }
      toast.error(errorMessage(error, t));
    }
  };

  return (
    <div className="space-y-3" aria-busy={calendar.isFetching}>
      {calendar.isError ? (
        <ErrorState error={calendar.error} onRetry={() => void calendar.refetch()} />
      ) : null}
      <p className="text-sm text-muted-foreground">
        {canMove ? t('tasks.calendar.hintManage') : t('tasks.calendar.hint')}
      </p>
      <div className="rounded-lg border border-border bg-card p-3 text-sm app-calendar">
        <FullCalendar
          plugins={[dayGridPlugin, interactionPlugin, classicTheme]}
          locale={frLocale}
          initialView="dayGridMonth"
          firstDay={1}
          height="auto"
          dayMaxEvents={4}
          headerToolbar={{ start: 'title', end: 'today prev,next' }}
          eventDurationEditable={false}
          events={events}
          datesSet={(info) =>
            // Un jour de marge de chaque côté : les échéances sont des jours de l'entreprise,
            // la grille est bornée par minuit du navigateur.
            setRange({
              from: new Date(info.start.getTime() - DAY_MS).toISOString(),
              to: new Date(info.end.getTime() + DAY_MS).toISOString(),
            })
          }
          eventClick={(info) => {
            info.jsEvent.preventDefault();
            onOpenTask(info.event.id);
          }}
          eventDrop={(info) => void onDrop(info)}
        />
      </div>
    </div>
  );
}
