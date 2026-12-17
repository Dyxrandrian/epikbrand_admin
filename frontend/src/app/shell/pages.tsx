import { Link } from '@tanstack/react-router';
import { SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/states/empty-state';
import { Button } from '@/components/ui/button';
import { Page } from '@/components/page';

function BackHome() {
  const { t } = useTranslation();
  return (
    <Button variant="outline" size="sm" asChild>
      <Link to="/">{t('shell.backHome')}</Link>
    </Button>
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
