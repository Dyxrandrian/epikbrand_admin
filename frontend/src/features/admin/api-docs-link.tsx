import { BookOpen, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { API_DOCS_URL } from './admin-api';

/** Documentation interactive de l'API (Swagger), dans un nouvel onglet (R14). */
export function ApiDocsLink() {
  const { t } = useTranslation();
  return (
    <Button variant="outline" asChild>
      <a href={API_DOCS_URL} target="_blank" rel="noopener noreferrer">
        <BookOpen aria-hidden />
        {t('apiDocs.link')}
        <ExternalLink className="size-3.5 opacity-60" aria-hidden />
        <span className="sr-only">{t('apiDocs.newTab')}</span>
      </a>
    </Button>
  );
}
