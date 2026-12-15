import { Link } from '@tanstack/react-router';
import { Network, List } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const TAB_CLASS =
  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[status=active]:bg-background data-[status=active]:text-foreground data-[status=active]:shadow-sm';

/** Deux vues des personnes de l'entreprise : la liste (tableau) et l'organigramme (par poste). */
export function UsersTabs() {
  const { t } = useTranslation();
  return (
    <nav aria-label={t('users.views')} className="inline-flex gap-1 rounded-lg bg-muted p-1">
      <Link to="/users" activeOptions={{ exact: true, includeSearch: false }} className={TAB_CLASS}>
        <List className="size-4" aria-hidden />
        {t('users.listView')}
      </Link>
      <Link to="/users/directory" className={TAB_CLASS}>
        <Network className="size-4" aria-hidden />
        {t('users.directoryView')}
      </Link>
    </nav>
  );
}
