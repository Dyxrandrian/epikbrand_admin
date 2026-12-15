import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { fr } from './locales/fr';

export const defaultNS = 'common';
export const resources = { fr } as const;

void i18next.use(initReactI18next).init({
  resources,
  lng: 'fr',
  fallbackLng: 'fr',
  defaultNS,
  ns: [defaultNS],
  interpolation: { escapeValue: false },
});

export default i18next;
