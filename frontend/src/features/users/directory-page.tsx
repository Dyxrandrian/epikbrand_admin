import { useMemo, useState } from 'react';
import { Network } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { mediaUrl } from '@/api/media-url';
import { SearchFilter } from '@/components/data/filter-bar';
import { Page } from '@/components/page';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { initials } from '@/lib/initials';
import { useDirectory, type DirectoryGroup } from './users-api';
import { UsersTabs } from './users-tabs';

function normalize(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Filtre local : l'annuaire est renvoyé en entier par le serveur, sans pagination. */
function filterGroups(groups: DirectoryGroup[], query: string): DirectoryGroup[] {
  const needle = normalize(query.trim());
  if (!needle) return groups;
  return groups.flatMap((group) => {
    if (normalize(group.job_title).includes(needle)) return [group];
    const users = (group.users ?? []).filter(
      (user) => normalize(user.name).includes(needle) || normalize(user.email).includes(needle),
    );
    return users.length > 0 ? [{ ...group, users }] : [];
  });
}

/** Organigramme : les personnes actives groupées par poste, sans données sensibles. */
export function DirectoryPage() {
  const { t } = useTranslation();
  const directory = useDirectory();
  const [query, setQuery] = useState('');
  const groups = useMemo(() => filterGroups(directory.data ?? [], query), [directory.data, query]);

  return (
    <Page
      title={t('users.title')}
      description={t('users.directoryPageDescription')}
      actions={<UsersTabs />}
    >
      <SearchFilter
        value={query || undefined}
        onChange={(value) => setQuery(value ?? '')}
        placeholder={t('users.searchPlaceholder')}
      />
      {directory.isPending ? <LoadingState rows={6} /> : null}
      {directory.isError ? (
        <ErrorState error={directory.error} onRetry={() => void directory.refetch()} />
      ) : null}
      {directory.isSuccess && groups.length === 0 ? (
        <EmptyState
          icon={Network}
          title={query ? t('users.emptyFiltered') : t('users.empty')}
          action={
            query ? (
              <Button variant="outline" size="sm" onClick={() => setQuery('')}>
                {t('filters.reset')}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {directory.isSuccess && groups.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((group) => (
            <section
              key={group.job_title ?? ''}
              className="space-y-3 rounded-lg border border-border bg-card p-4"
            >
              <h2 className="flex items-baseline justify-between gap-2 text-sm font-semibold text-card-foreground">
                <span className="truncate">{group.job_title ?? t('users.noJobTitle')}</span>
                <span className="text-xs font-normal text-muted-foreground tabular-nums">
                  {group.users?.length ?? 0}
                </span>
              </h2>
              <ul className="space-y-2">
                {(group.users ?? []).map((user) => (
                  <li key={user.id} className="flex items-center gap-3">
                    <Avatar className="size-8">
                      {user.avatar_url ? (
                        <AvatarImage src={mediaUrl(user.avatar_url)} alt="" />
                      ) : null}
                      <AvatarFallback className="text-xs">{initials(user.name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
                      {user.email ? (
                        <a
                          href={`mailto:${user.email}`}
                          className="block truncate text-xs text-muted-foreground hover:underline"
                        >
                          {user.email}
                        </a>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : null}
    </Page>
  );
}
