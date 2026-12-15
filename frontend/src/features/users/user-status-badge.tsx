import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

/**
 * Statut d'un compte. Un compte actif jamais vérifié est une invitation en attente :
 * le serveur ne le vérifie qu'à l'acceptation (mot de passe choisi via le lien reçu).
 */
export function UserStatusBadge({ active, verified }: { active: boolean; verified?: boolean }) {
  const { t } = useTranslation();
  if (active && verified === false) {
    return <Badge variant="outline">{t('users.status.pending')}</Badge>;
  }
  return (
    <Badge
      variant={active ? 'secondary' : 'outline'}
      className={active ? undefined : 'text-muted-foreground'}
    >
      {active ? t('users.status.active') : t('users.status.inactive')}
    </Badge>
  );
}
