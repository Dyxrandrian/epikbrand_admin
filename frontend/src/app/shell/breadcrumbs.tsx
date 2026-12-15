import { Link, useMatches } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * Fil d'Ariane construit depuis le `staticData.crumb` des routes actives.
 * L'accueil est toujours en tête ; la dernière étape est la page courante.
 */
export function Breadcrumbs() {
  const { t } = useTranslation();
  const crumbs = useMatches({
    select: (matches) =>
      matches.flatMap((match) =>
        match.staticData.crumb && match.staticData.crumb !== 'home'
          ? [{ id: match.id, label: t(`nav.items.${match.staticData.crumb}` as const) }]
          : [],
      ),
  });

  return (
    <nav aria-label={t('shell.breadcrumb')} className="min-w-0">
      <ol className="flex items-center gap-1 text-sm">
        <li className="flex items-center">
          {crumbs.length === 0 ? (
            <span aria-current="page" className="font-medium text-foreground">
              {t('nav.items.home')}
            </span>
          ) : (
            <Link
              to="/"
              className="rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('nav.items.home')}
            </Link>
          )}
        </li>
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={crumb.id} className="flex min-w-0 items-center gap-1">
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span
                aria-current={last ? 'page' : undefined}
                className={
                  last ? 'truncate font-medium text-foreground' : 'truncate text-muted-foreground'
                }
              >
                {crumb.label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
