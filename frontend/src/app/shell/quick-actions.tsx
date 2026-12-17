import { lazy, Suspense, useCallback, useState } from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import {
  BookOpen,
  Building2,
  CalendarDays,
  FileSignature,
  FileText,
  FolderKanban,
  GraduationCap,
  ListChecks,
  MessageSquare,
  Plus,
  Receipt,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ClientPicker } from '@/components/pickers/pickers';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/components/ui/command';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  displayKeys,
  useQuickActions,
  useShortcuts,
  type QuickAction,
  type QuickActionContext,
} from '@/features/shortcuts';
import { useShellUi, type QuickCreate } from './ui-store';

/* Fenêtres de création chargées à leur première ouverture (R35) : elles ne pèsent pas sur le démarrage. */
const TaskFormDialog = lazy(() =>
  import('@/features/tasks/pages').then((m) => ({ default: m.TaskFormDialog })),
);
const ProjectFormDialog = lazy(() =>
  import('@/features/projects/pages').then((m) => ({ default: m.ProjectFormDialog })),
);
const ClientFormDialog = lazy(() =>
  import('@/features/clients/pages').then((m) => ({ default: m.ClientFormDialog })),
);
const InteractionDialog = lazy(() =>
  import('@/features/clients/pages').then((m) => ({ default: m.InteractionDialog })),
);
const LeaveRequestDialog = lazy(() =>
  import('@/features/leave/pages').then((m) => ({ default: m.LeaveRequestDialog })),
);
const TrainingRequestDialog = lazy(() =>
  import('@/features/trainings/pages').then((m) => ({ default: m.TrainingRequestDialog })),
);

const ICONS: Record<string, LucideIcon> = {
  new_task: ListChecks,
  new_client: Building2,
  new_project: FolderKanban,
  new_interaction: MessageSquare,
  new_quote: FileSignature,
  new_invoice: FileText,
  new_expense: Receipt,
  new_leave_request: CalendarDays,
  new_training_request: GraduationCap,
  new_article: BookOpen,
};

/** Objet de la page ouverte (fiche projet, client ou tâche) : les créations s'y rattachent. */
export function useQuickActionContext(): QuickActionContext | null {
  return useRouterState({
    select: (state) => {
      for (const match of [...state.matches].reverse()) {
        const params = match.params as Record<string, string | undefined>;
        // Un panneau de tâche ouvert (?task=, liste des tâches ou fiche projet) passe avant la page.
        const search = match.search as Record<string, unknown>;
        if (typeof search.task === 'string' && search.task)
          return { type: 'task', id: search.task };
        if (match.routeId === '/app/projects/$projectId' && params.projectId)
          return { type: 'project', id: params.projectId };
        if (match.routeId === '/app/clients/$clientId' && params.clientId)
          return { type: 'client', id: params.clientId };
      }
      return null;
    },
    structuralSharing: true,
  });
}

const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

/**
 * Lance une action rapide : les créations qui ont leur page (facture, devis, dépense, article)
 * y mènent préremplies ; les autres s'ouvrent dans une fenêtre, sans quitter la page.
 */
export function useRunQuickAction() {
  const navigate = useNavigate();
  const setQuickCreate = useShellUi((s) => s.setQuickCreate);
  return useCallback(
    (action: QuickAction) => {
      const values = { ...action.defaults, ...action.fixed };
      const clientId = text(values.client_id);
      const projectId = text(values.project_id);
      switch (action.key) {
        case 'new_invoice':
        case 'new_quote':
          useShellUi.getState().setQuickActionsOpen(false);
          return void navigate({
            to: '/invoices/new',
            search: {
              type: action.key === 'new_quote' ? 'quote' : 'invoice',
              client_id: clientId,
              project_id: projectId,
            },
          });
        case 'new_expense':
          useShellUi.getState().setQuickActionsOpen(false);
          return void navigate({ to: '/expenses/new', search: { project_id: projectId } });
        case 'new_article':
          useShellUi.getState().setQuickActionsOpen(false);
          return void navigate({
            to: '/articles/new',
            search: { section_id: text(values.section_id) },
          });
        default:
          return setQuickCreate({ key: action.key, values });
      }
    },
    [navigate, setQuickCreate],
  );
}

/** ⌘J : créations ouvertes au rôle, préremplies d'après la page en cours. */
export function QuickActionsDialog() {
  const { t } = useTranslation();
  const open = useShellUi((s) => s.quickActionsOpen);
  const setOpen = useShellUi((s) => s.setQuickActionsOpen);
  const context = useQuickActionContext();
  const actions = useQuickActions(context, open);
  const { data: shortcuts } = useShortcuts();
  const run = useRunQuickAction();

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={t('quickActions.title')}
      description={t('quickActions.description')}
    >
      {open ? (
        <Command loop>
          <CommandInput placeholder={t('quickActions.placeholder')} />
          <CommandList>
            <CommandEmpty>
              {actions.isPending ? t('actions.working') : t('quickActions.empty')}
            </CommandEmpty>
            {actions.data?.length ? (
              <CommandGroup
                heading={
                  context
                    ? t(`quickActions.context.${context.type}` as const)
                    : t('quickActions.heading')
                }
              >
                {actions.data.map((action) => {
                  const Icon = ICONS[action.key] ?? Plus;
                  const keys = shortcuts?.find((s) => s.action === action.key)?.keys;
                  return (
                    <CommandItem
                      key={action.key}
                      value={`${action.label} ${action.description ?? ''}`}
                      onSelect={() => run(action)}
                    >
                      <Icon />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate">{action.label}</span>
                        {action.context_applied ? (
                          <span className="truncate text-xs text-muted-foreground">
                            {t('quickActions.prefilled')}
                          </span>
                        ) : null}
                      </span>
                      {keys ? (
                        <CommandShortcut>
                          {displayKeys(keys)
                            .map((press) => press.join(''))
                            .join(' ')}
                        </CommandShortcut>
                      ) : null}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      ) : null}
    </CommandDialog>
  );
}

/** Fenêtres de création ouvertes par une action rapide. */
export function QuickCreateHost() {
  const request = useShellUi((s) => s.quickCreate);
  const setQuickCreate = useShellUi((s) => s.setQuickCreate);
  const close = (open: boolean) => {
    if (!open) setQuickCreate(null);
  };
  if (!request) return null;
  return (
    <Suspense fallback={null}>
      <QuickCreateDialog request={request} close={close} />
    </Suspense>
  );
}

function QuickCreateDialog({
  request,
  close,
}: {
  request: QuickCreate;
  close: (open: boolean) => void;
}) {
  const setQuickCreate = useShellUi((s) => s.setQuickCreate);
  const navigate = useNavigate();
  const clientId = text(request.values.client_id);
  const projectId = text(request.values.project_id);

  switch (request.key) {
    case 'new_task':
      return (
        <TaskFormDialog
          mode="create"
          open
          onOpenChange={close}
          projectId={projectId}
          onCreated={(task) =>
            void navigate({ to: '/tasks/$taskId', params: { taskId: task.id ?? '' } })
          }
        />
      );
    case 'new_project':
      return (
        <ProjectFormDialog mode="create" open onOpenChange={close} defaultClientId={clientId} />
      );
    case 'new_client':
      return <ClientFormDialog mode="create" open onOpenChange={close} />;
    case 'new_leave_request':
      return <LeaveRequestDialog open onOpenChange={close} />;
    case 'new_training_request':
      return <TrainingRequestDialog open onOpenChange={close} />;
    case 'new_interaction':
      return <InteractionFlow request={request} onClose={() => setQuickCreate(null)} />;
    default:
      return null;
  }
}

/** Un échange se rattache à un client : choisi ici s'il ne vient pas de la page. */
function InteractionFlow({ request, onClose }: { request: QuickCreate; onClose: () => void }) {
  const { t } = useTranslation();
  const fromContext = text(request.values.client_id);
  const [client, setClient] = useState<{ id: string; name: string } | null>(
    fromContext ? { id: fromContext, name: '' } : null,
  );
  const [choice, setChoice] = useState<{ id: string; name: string } | null>(null);

  if (client) {
    return (
      <InteractionDialog
        clientId={client.id}
        clientName={client.name}
        interaction={null}
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      />
    );
  }
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('quickActions.interaction.title')}</DialogTitle>
          <DialogDescription>{t('quickActions.interaction.description')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="quick-interaction-client">{t('quickActions.interaction.client')}</Label>
          <ClientPicker
            id="quick-interaction-client"
            value={choice?.id ?? null}
            onChange={(id, option) => setChoice(id && option ? { id, name: option.label } : null)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button disabled={!choice} onClick={() => setClient(choice)}>
            {t('quickActions.interaction.next')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
