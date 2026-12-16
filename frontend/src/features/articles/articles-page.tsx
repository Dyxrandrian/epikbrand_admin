import { useMemo } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { BookOpen, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/data/data-table';
import {
  ResetFilters,
  SearchFilter,
  SelectFilter,
  type FilterOption,
} from '@/components/data/filter-bar';
import type { DataColumn } from '@/components/data/table-features';
import { Page } from '@/components/page';
import { SavedViewsMenu } from '@/features/shortcuts';
import { EmptyState } from '@/components/states/empty-state';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth';
import { TAB_CLASS } from '@/features/leave';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  useArticleNavigation,
  useArticles,
  type ArchivedFilter,
  type Article,
  type ArticleNavigation,
} from './articles-api';
import { ARTICLE_TABS, type ArticleTab, type ArticlesSearch } from './articles-search';
import { StructureTab } from './structure-tab';

const route = getRouteApi('/app/articles');

/** Base de connaissance : articles par section et catégorie, recherche, structure de l'agence. */
export function ArticlesPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const canWrite = useCan('POST /articles');
  const tab: ArticleTab = search.tab ?? 'articles';

  const setSearch = (patch: Partial<ArticlesSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });

  return (
    <Page
      title={t('articles.title')}
      description={t('articles.description')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'articles' ? (
            <SavedViewsMenu
              resource="articles"
              search={search}
              onApply={(next, { replace }) =>
                void navigate({ search: next as typeof search, replace })
              }
            />
          ) : null}
          {canWrite && tab === 'articles' ? (
            <Button asChild>
              <Link
                to="/articles/new"
                search={{ section_id: search.section_id, category_id: search.category_id }}
              >
                <Plus />
                {t('articles.create')}
              </Link>
            </Button>
          ) : null}
        </div>
      }
    >
      <nav
        aria-label={t('articles.tabs.label')}
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
      >
        {ARTICLE_TABS.map((item) => (
          <Link
            key={item}
            from="/articles"
            to="/articles"
            search={{ tab: item === 'articles' ? undefined : item }}
            replace
            aria-current={item === tab ? 'page' : undefined}
            className={TAB_CLASS}
          >
            {t(`articles.tabs.${item}` as const)}
          </Link>
        ))}
      </nav>
      {tab === 'structure' ? (
        <StructureTab />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <ArticleNav search={search} setSearch={setSearch} />
          <ArticleList search={search} setSearch={setSearch} />
        </div>
      )}
    </Page>
  );
}

/* ---------- Navigation par section et catégorie ---------- */

function ArticleNav({
  search,
  setSearch,
}: {
  search: ArticlesSearch;
  setSearch: (patch: Partial<ArticlesSearch>) => void;
}) {
  const { t } = useTranslation();
  const navigation = useArticleNavigation();
  const data: ArticleNavigation | undefined = navigation.data;
  const noFilter = !search.section_id && !search.category_id && !search.uncategorized;

  const item = (
    key: string,
    label: string,
    count: number | undefined,
    active: boolean,
    patch: Partial<ArticlesSearch>,
  ) => (
    <li key={key}>
      <button
        type="button"
        aria-current={active ? 'true' : undefined}
        onClick={() => setSearch(patch)}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
          active ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground',
        )}
      >
        <span className="truncate">{label}</span>
        {count !== undefined ? <span className="text-xs tabular-nums">{count}</span> : null}
      </button>
    </li>
  );

  return (
    <nav aria-label={t('articles.nav.label')} className="space-y-4">
      <ul className="space-y-0.5">
        {item('all', t('articles.nav.all'), data?.total, noFilter, {
          section_id: undefined,
          category_id: undefined,
          uncategorized: undefined,
        })}
      </ul>
      <div className="space-y-1">
        <h2 className="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t('articles.nav.sections')}
        </h2>
        <ul className="space-y-0.5">
          {(data?.sections ?? []).map((section) =>
            item(section.id, section.name, section.count, search.section_id === section.id, {
              section_id: search.section_id === section.id ? undefined : section.id,
            }),
          )}
        </ul>
      </div>
      <div className="space-y-1">
        <h2 className="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t('articles.nav.categories')}
        </h2>
        <ul className="space-y-0.5">
          {(data?.categories ?? []).map((category) =>
            item(category.id, category.name, category.count, search.category_id === category.id, {
              category_id: search.category_id === category.id ? undefined : category.id,
              uncategorized: undefined,
            }),
          )}
          {item(
            'none',
            t('articles.nav.uncategorized'),
            data?.uncategorized,
            Boolean(search.uncategorized),
            {
              uncategorized: search.uncategorized ? undefined : true,
              category_id: undefined,
            },
          )}
        </ul>
        {data && data.categories.length === 0 ? (
          <p className="px-2 text-xs text-muted-foreground">{t('articles.nav.noCategory')}</p>
        ) : null}
      </div>
    </nav>
  );
}

/* ---------- Liste ---------- */

function ArticleList({
  search,
  setSearch,
}: {
  search: ArticlesSearch;
  setSearch: (patch: Partial<ArticlesSearch>, keepPage?: boolean) => void;
}) {
  const { t } = useTranslation();
  const canSeeArchived = useCan('POST /articles');
  const list = useArticles({
    page: search.page,
    per_page: search.per_page,
    q: search.q,
    sort: search.sort,
    section_id: search.section_id,
    category_id: search.category_id,
    uncategorized: search.uncategorized,
    archived: canSeeArchived ? search.archived : undefined,
  });

  const columns = useMemo<DataColumn<Article>[]>(
    () => [
      {
        id: 'title',
        enableSorting: true,
        enableHiding: false,
        header: t('articles.fields.title'),
        meta: { label: t('articles.fields.title') },
        cell: ({ row }) => (
          <span className="flex min-w-0 flex-col gap-0.5">
            <Link
              to="/articles/$articleId"
              params={{ articleId: row.original.id }}
              className="rounded-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {row.original.title}
            </Link>
            {row.original.excerpt ? (
              <span className="line-clamp-2 text-xs text-muted-foreground">
                {row.original.excerpt}
              </span>
            ) : null}
          </span>
        ),
      },
      {
        id: 'section',
        header: t('articles.fields.section'),
        meta: { label: t('articles.fields.section') },
        cell: ({ row }) => (
          <span className="flex flex-col text-sm">
            <span>{row.original.section?.name}</span>
            {row.original.category ? (
              <span className="text-xs text-muted-foreground">{row.original.category.name}</span>
            ) : null}
          </span>
        ),
      },
      {
        id: 'updated_at',
        enableSorting: true,
        header: t('articles.fields.updatedAt'),
        meta: {
          label: t('articles.fields.updatedAt'),
          className: 'whitespace-nowrap text-muted-foreground',
        },
        cell: ({ row }) => (
          <span className="flex flex-col text-xs">
            <span>{formatDateTime(row.original.updated_at)}</span>
            {row.original.updated_by ? <span>{row.original.updated_by.name}</span> : null}
          </span>
        ),
      },
    ],
    [t],
  );

  const archivedOptions: FilterOption<ArchivedFilter>[] = [
    { value: 'only', label: t('articles.filters.archivedOnly') },
  ];
  const filtersActive = Boolean(search.q || search.archived);

  return (
    <DataTable
      tableId="articles"
      columns={columns}
      data={list.data?.items}
      getRowId={(article) => article.id}
      meta={list.data?.meta}
      status={list.status}
      error={list.error}
      onRetry={() => void list.refetch()}
      isFetching={list.isFetching && list.isPlaceholderData}
      sort={search.sort}
      onSortChange={(sort) => setSearch({ sort })}
      onPageChange={(page) => setSearch({ page }, true)}
      onPerPageChange={(per_page) => setSearch({ per_page })}
      toolbar={
        <>
          <SearchFilter
            value={search.q}
            onChange={(q) => setSearch({ q })}
            placeholder={t('articles.searchPlaceholder')}
          />
          {canSeeArchived ? (
            <SelectFilter
              label={t('articles.filters.archived')}
              value={search.archived === 'only' ? 'only' : undefined}
              options={archivedOptions}
              onChange={(archived) => setSearch({ archived })}
            />
          ) : null}
          <ResetFilters
            active={filtersActive}
            onReset={() => setSearch({ q: undefined, archived: undefined })}
          />
        </>
      }
      empty={
        <EmptyState
          icon={BookOpen}
          title={search.q ? t('articles.emptySearch', { q: search.q }) : t('articles.empty')}
          description={search.q ? t('articles.emptySearchHint') : t('articles.emptyHint')}
        />
      }
    />
  );
}
