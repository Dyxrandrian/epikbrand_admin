import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { AuthCard } from '../components/auth-layout';

/**
 * L'inscription publique est fermée : chaque entreprise est ouverte par l'équipe Tupleo
 * (console du super-administrateur), puis son administrateur invite ses collègues.
 */
export function RegisterPage() {
  const { t } = useTranslation();
  return (
    <AuthCard
      title={t('auth.register.title')}
      subtitle={t('auth.register.subtitle')}
      footer={
        <>
          {t('auth.register.haveAccount')}{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            {t('auth.register.login')}
          </Link>
        </>
      }
    >
      <div className="space-y-3 text-sm text-muted-foreground">
        <p>{t('auth.register.invited')}</p>
        <p>{t('auth.register.newCompany')}</p>
      </div>
      <Button asChild className="w-full">
        <Link to="/login">{t('auth.register.login')}</Link>
      </Button>
    </AuthCard>
  );
}
