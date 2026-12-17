import { useTranslation } from 'react-i18next';
import { Logo } from '@/components/brand/logo';
import { StatusPageLink } from '@/components/status-page-link';
import { Button } from '@/components/ui/button';

export function ErrorPage({ detail, onReload }: { detail?: string; onReload: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <Logo className="h-10 w-auto" />
      <h1 className="text-xl font-semibold">{t('errorPage.title')}</h1>
      <p className="max-w-md text-muted-foreground">{t('errorPage.description')}</p>
      {import.meta.env.DEV && detail ? (
        <pre className="max-w-xl overflow-auto rounded-md border bg-card p-3 text-left text-xs">
          {t('errorPage.detail')} : {detail}
        </pre>
      ) : null}
      <Button onClick={onReload}>{t('actions.reload')}</Button>
      <StatusPageLink label={t('status.checkIncident')} />
    </main>
  );
}
