import { useState } from 'react';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  CalendarClock,
  FolderKanban,
  Mail,
  MapPin,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DataTablePagination } from '@/components/data/data-table-pagination';
import { SegmentedFilter, type FilterOption } from '@/components/data/filter-bar';
import { DetailList } from '@/components/data/preview-panel';
import { Page } from '@/components/page';
import { Section } from '@/components/section';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuthStore, useCan } from '@/features/auth';
import { FavoriteButton } from '@/features/shortcuts';
import { formatDate, formatDateTime, formatMoney, formatRelative } from '@/lib/format';
import { ClientActions } from './client-actions';
import {
  INTERACTION_TYPES,
  isInteractionType,
  useClient,
  useClientInteractions,
  useDeleteInteraction,
  type ClientDetail,
  type Interaction,
  type InteractionType,
} from './clients-api';
import { InteractionDialog } from './interaction-dialog';

const route = getRouteApi('/app/clients/$clientId');

const TYPE_ICONS: Record<InteractionType, LucideIcon> = {
  call: Phone,
  email: Mail,
  meeting: Users,
  visit: MapPin,
  other: MessageSquare,
};

const PROJECT_STATUSES = ['pending', 'ongoing', 'delivered'] as const;
type ProjectStatus = (typeof PROJECT_STATUSES)[number];
const isProjectStatus = (value: unknown): value is ProjectStatus =>
  typeof value === 'string' && (PROJECT_STATUSES as readonly string[]).includes(value);

/** Fiche client à 360° : coordonnées, indicateurs, projets et historique des échanges. */
export function ClientPage() {
  const { t } = useTranslation();
  const { clientId } = route.useParams();
  const navigate = useNavigate();
  const client = useClient(clientId);

  const data = client.data;
  return (
    <Page
      title={data?.company_name ?? t('clients.sheet')}
      description={data?.contact_name ?? undefined}
      actions={
        data ? (
          <div className="flex items-center gap-2">
            <FavoriteButton type="client" id={clientId} />
            <ClientActions
              client={data}
              inlineEdit
              onDeleted={() => void navigate({ to: '/clients' })}
            />
          </div>
        ) : null
      }
    >
      <Link
        to="/clients"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('clients.backToList')}
      </Link>

      {client.isPending ? <LoadingState rows={8} /> : null}
      {client.isError ? (
        <ErrorState error={client.error} onRetry={() => void client.refetch()} />
      ) : null}
      {data ? <ClientSheet client={data} /> : null}
    </Page>
  );
}

function ClientSheet({ client }: { client: ClientDetail }) {
  const { t } = useTranslation();
  const archived = Boolean(client.archived_at);
  const stats = client.stats;

  const contact = [
    { label: t('clients.fields.contactName'), value: client.contact_name },
    {
      label: t('clients.fields.email'),
      value: client.email ? (
        <a href={`mailto:${client.email}`} className="hover:underline">
          {client.email}
        </a>
      ) : null,
    },
    {
      label: t('clients.fields.phone'),
      value: client.phone ? (
        <a href={`tel:${client.phone}`} className="hover:underline">
          {client.phone}
        </a>
      ) : null,
    },
    {
      label: t('clients.fields.address'),
      value: client.address ? <span className="whitespace-pre-line">{client.address}</span> : null,
    },
    { label: t('clients.fields.nif'), value: client.nif },
    { label: t('clients.fields.stat'), value: client.stat },
    {
      label: t('clients.fields.createdAt'),
      value: client.created_at ? formatDate(client.created_at) : null,
    },
  ].filter((item) => item.value !== undefined && item.value !== null && item.value !== '');

  return (
    <div className="space-y-6">
      {archived ? (
        <p className="rounded-md border border-border bg-muted px-3 py-2 text-sm text-muted-foreground">
          {t('clients.archivedNotice', {
            date: client.archived_at ? formatDate(client.archived_at) : '',
          })}
        </p>
      ) : null}

      <dl className="grid gap-4 sm:grid-cols-3">
        <Stat
          icon={FolderKanban}
          label={t('clients.stats.projects')}
          value={String(stats?.projects_count ?? 0)}
        />
        <Stat
          icon={MessageSquare}
          label={t('clients.stats.interactions')}
          value={String(stats?.interactions_count ?? 0)}
        />
        <Stat
          icon={CalendarClock}
          label={t('clients.stats.lastInteraction')}
          value={
            stats?.last_interaction_at
              ? formatRelative(stats.last_interaction_at)
              : t('clients.stats.never')
          }
        />
      </dl>

      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-6">
          <Section title={t('clients.contact')}>
            {contact.length > 0 ? (
              <DetailList items={contact} />
            ) : (
              <p className="text-sm text-muted-foreground">{t('clients.noContact')}</p>
            )}
          </Section>
          <ProjectsSection client={client} />
          <Section title={t('clients.upcoming.title')}>
            <p className="text-sm text-muted-foreground">{t('clients.upcoming.description')}</p>
          </Section>
        </div>
        <InteractionsSection client={client} />
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 rounded-lg border border-border bg-card p-4">
      <dt className="contents">
        <span className="row-span-2 grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="text-xs text-muted-foreground">{label}</span>
      </dt>
      <dd className="col-start-2 truncate text-lg font-semibold text-foreground tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function ProjectsSection({ client }: { client: ClientDetail }) {
  const { t } = useTranslation();
  const projects = client.projects ?? [];
  const total = client.stats?.projects_count ?? projects.length;

  return (
    <Section
      title={t('clients.projects.title')}
      description={
        total > projects.length
          ? t('clients.projects.partial', { shown: projects.length, total })
          : undefined
      }
    >
      {projects.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('clients.projects.empty')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {projects.map((project) => (
            <li key={project.id} className="flex items-start justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{project.title}</p>
                <p className="text-xs text-muted-foreground">
                  {project.deadline
                    ? t('clients.projects.deadline', { date: formatDate(project.deadline) })
                    : t('clients.projects.noDeadline')}
                  {project.budget_ht !== undefined && project.budget_ht !== null
                    ? ` · ${formatMoney(project.budget_ht)}`
                    : ''}
                </p>
              </div>
              {isProjectStatus(project.status) ? (
                <Badge variant={project.status === 'ongoing' ? 'secondary' : 'outline'}>
                  {t(`clients.projects.status.${project.status}` as const)}
                </Badge>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/* ---------- Historique des interactions ---------- */

type TypeFilter = 'all' | InteractionType;
const PER_PAGE = 10;

function authorName(interaction: Interaction): string | null {
  const name = interaction.author?.name;
  return typeof name === 'string' ? name : null;
}

function InteractionsSection({ client }: { client: ClientDetail }) {
  const { t } = useTranslation();
  const clientId = client.id ?? '';
  const archived = Boolean(client.archived_at);
  const canAdd = useCan('POST /clients/{clientId}/interactions');
  const [page, setPage] = useState(1);
  const [type, setType] = useState<TypeFilter>('all');
  const [editing, setEditing] = useState<Interaction | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const interactions = useClientInteractions(clientId, {
    page,
    per_page: PER_PAGE,
    type: type === 'all' ? undefined : type,
  });

  const typeOptions: FilterOption<TypeFilter>[] = [
    { value: 'all', label: t('clients.interactions.allTypes') },
    ...INTERACTION_TYPES.map((value) => ({
      value,
      label: t(`clients.interactions.types.${value}` as const),
    })),
  ];
  // On n'ajoute pas d'échange à un client archivé : il faut d'abord le restaurer.
  const showAdd = canAdd && !archived;
  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const items = interactions.data?.items ?? [];

  return (
    <Section
      title={t('clients.interactions.title')}
      actions={
        showAdd ? (
          <Button size="sm" onClick={openAdd}>
            <Plus />
            {t('clients.interactions.add')}
          </Button>
        ) : null
      }
    >
      <SegmentedFilter
        label={t('clients.interactions.type')}
        value={type}
        options={typeOptions}
        onChange={(value) => {
          setType(value);
          setPage(1);
        }}
      />

      {interactions.isPending ? <LoadingState rows={4} /> : null}
      {interactions.isError ? (
        <ErrorState error={interactions.error} onRetry={() => void interactions.refetch()} />
      ) : null}
      {interactions.isSuccess && items.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title={
            type === 'all' ? t('clients.interactions.empty') : t('clients.interactions.emptyType')
          }
          description={showAdd && type === 'all' ? t('clients.interactions.emptyHint') : undefined}
          action={
            showAdd && type === 'all' ? (
              <Button size="sm" onClick={openAdd}>
                <Plus />
                {t('clients.interactions.add')}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {items.length > 0 ? (
        <ol className="space-y-4" aria-busy={interactions.isFetching}>
          {items.map((interaction) => (
            <InteractionItem
              key={interaction.id}
              clientId={clientId}
              interaction={interaction}
              onEdit={() => {
                setEditing(interaction);
                setFormOpen(true);
              }}
            />
          ))}
        </ol>
      ) : null}
      {interactions.data && (interactions.data.meta.total_pages ?? 1) > 1 ? (
        <DataTablePagination meta={interactions.data.meta} onPageChange={setPage} />
      ) : null}

      <InteractionDialog
        clientId={clientId}
        clientName={client.company_name ?? ''}
        interaction={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
      />
    </Section>
  );
}

function InteractionItem({
  clientId,
  interaction,
  onEdit,
}: {
  clientId: string;
  interaction: Interaction;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const selfId = useAuthStore((s) => s.profile?.id);
  const privileged = useCan('interactions.any');
  const remove = useDeleteInteraction(clientId);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const type: InteractionType = isInteractionType(interaction.type) ? interaction.type : 'other';
  const Icon = TYPE_ICONS[type];
  const author = authorName(interaction);
  // Modifier ou supprimer : l'auteur, ou un admin ou manager (le serveur décide en dernier).
  const canChange = privileged || (selfId !== undefined && interaction.user_id === selfId);

  return (
    <li className="flex gap-3">
      <div className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-4" aria-hidden />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="text-sm">
            <span className="font-medium text-foreground">
              {t(`clients.interactions.types.${type}` as const)}
            </span>
            {author ? (
              <span className="text-muted-foreground">
                {' · '}
                {author}
              </span>
            ) : null}
          </p>
          <div className="flex items-center gap-1">
            {interaction.interaction_date ? (
              <time
                dateTime={interaction.interaction_date}
                className="text-xs text-muted-foreground tabular-nums"
              >
                {formatDateTime(interaction.interaction_date)}
              </time>
            ) : null}
            {canChange && interaction.id ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t('clients.interactions.actions')}
                  >
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={onEdit}>
                    <Pencil />
                    {t('clients.interactions.edit')}
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                    <Trash2 />
                    {t('clients.interactions.delete')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
        <p className="text-sm whitespace-pre-line text-foreground">{interaction.summary}</p>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        tone="destructive"
        title={t('clients.interactions.deleteTitle', {
          date: interaction.interaction_date ? formatDateTime(interaction.interaction_date) : '',
        })}
        description={t('clients.interactions.deleteDescription')}
        confirmLabel={t('clients.interactions.delete')}
        onConfirm={async () => {
          await remove.mutateAsync(interaction.id ?? '');
          toast.success(t('clients.interactions.deleted'));
        }}
      />
    </li>
  );
}
