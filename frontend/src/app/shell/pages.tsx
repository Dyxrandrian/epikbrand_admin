import { Link, useMatches } from '@tanstack/react-router';
import { Construction, SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isRole } from '@/api/permissions';
import { EmptyState } from '@/components/states/empty-state';
import { Button } from '@/components/ui/button';
import { Page } from '@/components/page';
import { useAuthStore } from '@/features/auth';

function BackHome() {
  const { t } = useTranslation();
  return (
    <Button variant="outline" size="sm" asChild>
      <Link to="/">{t('shell.backHome')}</Link>
    </Button>
  );
}

/** Page d'attente d'un module pas encore construit : le titre vient du `staticData.crumb` de la route. */
export function ModulePlaceholder() {
  const { t } = useTranslation();
  const crumb = useMatches({ select: (matches) => matches.at(-1)?.staticData.crumb });
  const title = crumb ? t(`nav.items.${crumb}` as const) : '';
  return (
    <Page title={title}>
      <EmptyState
        icon={Construction}
        title={t('shell.comingSoonTitle')}
        description={t('shell.comingSoon')}
        action={<BackHome />}
      />
    </Page>
  );
}

/** Page introuvable dans la coque. Un 404 peut aussi vouloir dire « pas à vous » (R16). */
export function ShellNotFound() {
  const { t } = useTranslation();
  return (
    <Page title={t('shell.notFoundTitle')}>
      <EmptyState
        icon={SearchX}
        title={t('shell.notFoundTitle')}
        description={t('shell.notFound')}
        action={<BackHome />}
      />
    </Page>
  );
}

/** Accueil provisoire, remplacé par le tableau mensuel à l'étape F17. */
export function HomePage() {
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.profile);
  const role = profile?.role;
  return (
    <Page
      title={t('home.welcome', { name: profile?.name ?? '' })}
      description={isRole(role) ? t('home.role', { role: t(`roles.${role}` as const) }) : undefined}
    >
      <EmptyState icon={Construction} title={t('home.soonTitle')} description={t('home.soon')} />
    </Page>
  );
}
