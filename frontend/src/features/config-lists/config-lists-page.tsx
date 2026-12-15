import { useMemo, useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ListChecks, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { can } from '@/api/permissions';
import { DataTable } from '@/components/data/data-table';
import { ResetFilters, SearchFilter } from '@/components/data/filter-bar';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';
import type { DataColumn } from '@/components/data/table-features';
import { Page } from '@/components/page';
import { EmptyState } from '@/components/states/empty-state';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuthStore } from '@/features/auth';
import { formatNumber } from '@/lib/format';
import { ConfigItemDialog } from './config-item-dialog';
import {
  CONFIG_LIST_DEFINITIONS,
  CONFIG_LISTS,
  useConfigList,
  type ConfigItem,
  type ConfigListKey,
} from './config-lists-api';
import type { ConfigListsSearch } from './config-lists-search';
import { DeleteConfigItemDialog } from './delete-config-item-dialog';

const route = getRouteApi('/app/settings/lists');

const TAB_CLASS =
  'shrink-0 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm';

/** Les six listes de configuration : étiquettes, catégories de dépenses, types de congé… */
export function ConfigListsPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const list: ConfigListKey = search.list ?? CONFIG_LISTS[0];
  const definition = CONFIG_LIST_DEFINITIONS[list];
  const canManage = useAuthStore((s) => can(s.profile?.role, definition.manage));

  const [editing, setEditing] = useState<ConfigItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<ConfigItem | null>(null);

  const query = {
    page: search.page,
    per_page: search.per_page ?? DEFAULT_PER_PAGE,
    q: search.q,
    sort: search.sort,
  };
  const items = useConfigList(list, query);

  const setSearch = (patch: Partial<ConfigListsSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (item: ConfigItem) => {
    setEditing(item);
    setFormOpen(true);
  };

  const columns = useMemo<DataColumn<ConfigItem>[]>(() => {
    const result: DataColumn<ConfigItem>[] = [
      {
        id: 'name',
        enableSorting: true,
        enableHiding: false,
        header: t('configLists.fields.name'),
        meta: { label: t('configLists.fields.name') },
        cell: ({ row }) =>
          definition.extra === 'color' ? (
            <span className="inline-flex items-center gap-2 font-medium text-foreground">
              {/* Couleur choisie par l'utilisateur : donnée, pas style de l'interface. */}
              <span
                aria-hidden
                className="size-3 shrink-0 rounded-full border border-border"
                style={{ backgroundColor: row.original.color ?? undefined }}
              />
              {row.original.name}
            </span>
          ) : (
            <span className="font-medium text-foreground">{row.original.name}</span>
          ),
      },
    ];
    if (definition.extra === 'description') {
      result.push({
        id: 'description',
        header: t('configLists.fields.description'),
        meta: { label: t('configLists.fields.description') },
        cell: ({ row }) => (
          <span className="line-clamp-2 text-muted-foreground">{row.original.description}</span>
        ),
      });
    }
    if (definition.extra === 'days') {
      result.push({
        id: 'default_annual_days',
        header: t('configLists.fields.days'),
        meta: { label: t('configLists.fields.days'), className: 'text-right tabular-nums' },
        cell: ({ row }) =>
          row.original.default_annual_days === null ||
          row.original.default_annual_days === undefined
            ? null
            : formatNumber(row.original.default_annual_days, { maximumFractionDigits: 2 }),
      });
    }
    if (definition.extra === 'slug') {
      result.push({
        id: 'slug',
        header: t('configLists.fields.slug'),
        meta: { label: t('configLists.fields.slug') },
        cell: ({ row }) => (
          <code className="text-xs text-muted-foreground">{row.original.slug}</code>
        ),
      });
    }
    if (canManage) {
      result.push({
        id: 'actions',
        enableHiding: false,
        header: () => <span className="sr-only">{t('configLists.actions')}</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('configLists.actionsFor', { name: row.original.name ?? '' })}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => openEdit(row.original)}>
                <Pencil />
                {t('configLists.edit')}
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(row.original)}>
                <Trash2 />
                {t('configLists.delete')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      });
    }
    return result;
  }, [t, definition.extra, canManage]);

  const filtersActive = Boolean(search.q);
  const listName = t(`configLists.lists.${list}.title` as const);

  return (
    <Page
      title={t('configLists.title')}
      description={t('configLists.description')}
      actions={
        canManage ? (
          <Button onClick={openCreate}>
            <Plus />
            {t('configLists.add', { item: t(`configLists.lists.${list}.one` as const) })}
          </Button>
        ) : null
      }
    >
      <nav
        aria-label={t('configLists.title')}
        className="flex gap-1 overflow-x-auto rounded-lg bg-muted p-1"
      >
        {CONFIG_LISTS.map((key) => (
          <Link
            key={key}
            from="/settings/lists"
            to="/settings/lists"
            search={{ list: key }}
            aria-current={key === list ? 'page' : undefined}
            className={TAB_CLASS}
          >
            {t(`configLists.lists.${key}.title` as const)}
          </Link>
        ))}
      </nav>

      <p className="text-sm text-muted-foreground">
        {t(`configLists.lists.${list}.hint` as const)}
      </p>

      <DataTable
        // Une préférence de colonnes par liste : leurs colonnes diffèrent.
        tableId={`config-${list}`}
        columns={columns}
        data={items.data?.items}
        getRowId={(item) => item.id ?? ''}
        meta={items.data?.meta}
        status={items.status}
        error={items.error}
        onRetry={() => void items.refetch()}
        isFetching={items.isFetching && items.isPlaceholderData}
        sort={search.sort}
        onSortChange={(sort) => setSearch({ sort })}
        onPageChange={(page) => setSearch({ page }, true)}
        onPerPageChange={(per_page) => setSearch({ per_page })}
        toolbar={
          <>
            <SearchFilter
              value={search.q}
              onChange={(q) => setSearch({ q })}
              placeholder={t('configLists.searchPlaceholder', { list: listName })}
            />
            <ResetFilters active={filtersActive} onReset={() => setSearch({ q: undefined })} />
          </>
        }
        empty={
          <EmptyState
            icon={ListChecks}
            title={filtersActive ? t('configLists.emptyFiltered') : t('configLists.empty')}
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={() => setSearch({ q: undefined })}>
                  {t('filters.reset')}
                </Button>
              ) : canManage ? (
                <Button size="sm" onClick={openCreate}>
                  <Plus />
                  {t('configLists.add', { item: t(`configLists.lists.${list}.one` as const) })}
                </Button>
              ) : undefined
            }
          />
        }
      />

      <ConfigItemDialog list={list} item={editing} open={formOpen} onOpenChange={setFormOpen} />
      <DeleteConfigItemDialog
        list={list}
        item={deleting}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      />
    </Page>
  );
}
