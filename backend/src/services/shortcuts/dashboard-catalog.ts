export interface DashboardEntry {
  key: string;
  id: string;
  title: string;
  managersOnly: boolean;
  link: string;
}

export const DASHBOARD_ENTRIES: readonly DashboardEntry[] = [
  { key: 'monthly', id: '00000000-0000-4000-8000-000000000d01', title: 'Tableau de bord mensuel', managersOnly: true, link: '/dashboards/monthly' },
  { key: 'general', id: '00000000-0000-4000-8000-000000000d02', title: 'Tableau de bord général', managersOnly: true, link: '/dashboards/general' },
  { key: 'finance', id: '00000000-0000-4000-8000-000000000d03', title: 'Dashboard finance', managersOnly: true, link: '/dashboards/finance' },
  { key: 'projects', id: '00000000-0000-4000-8000-000000000d04', title: 'Dashboard projets', managersOnly: true, link: '/dashboards/projects' },
  { key: 'crm', id: '00000000-0000-4000-8000-000000000d05', title: 'Dashboard CRM', managersOnly: true, link: '/dashboards/crm' },
  { key: 'hr', id: '00000000-0000-4000-8000-000000000d06', title: 'Dashboard RH', managersOnly: true, link: '/dashboards/hr' },
  { key: 'me', id: '00000000-0000-4000-8000-000000000d07', title: 'Mon espace', managersOnly: false, link: '/dashboards/me' },
];

export const dashboardById = (id: string): DashboardEntry | undefined =>
  DASHBOARD_ENTRIES.find((entry) => entry.id === id);