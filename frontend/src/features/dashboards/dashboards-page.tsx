import type { ReactNode } from 'react';
import { getRouteApi } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Page } from '@/components/page';
import { FavoriteButton, useFavoriteDashboards } from '@/features/shortcuts';
import { useAuthStore, useCan } from '@/features/auth';
import { OnboardingChecklist } from '@/features/onboarding';
import { CrmBoardView } from './crm-board';
import { DashboardFrame } from './dashboard-frame';
import { BOARD_OPERATION, type Board, type TabBoard } from './dashboards-api';
import type { DashboardSearch } from './dashboards-search';
import { FinanceBoardView } from './finance-board';
import { GeneralBoardView } from './general-board';
import { HrBoardView } from './hr-board';
import { MeBoardView } from './me-board';
import { MonthlyBoardView } from './monthly-board';
import { ProjectsBoardView } from './projects-board';

const homeRoute = getRouteApi('/app/');
/** Une route par tableau (une entrée de menu chacun) ; leurs paramètres de recherche sont identiques. */
const BOARD_ROUTES = {
  general: getRouteApi('/app/dashboards/general'),
  finance: getRouteApi('/app/dashboards/finance'),
  projects: getRouteApi('/app/dashboards/projects'),
  crm: getRouteApi('/app/dashboards/crm'),
  hr: getRouteApi('/app/dashboards/hr'),
  me: getRouteApi('/app/dashboards/me'),
} as const;

/** Rendu d'un tableau à partir de sa réponse vérifiée. */
function BoardBody({
  board,
  search,
  onSearch,
}: {
  board: Board;
  search: DashboardSearch;
  onSearch: (patch: DashboardSearch) => void;
}): ReactNode {
  const frame = { search, onSearch };
  switch (board) {
    case 'monthly':
      return (
        <DashboardFrame board="monthly" {...frame}>
          {(data) => <MonthlyBoardView data={data} />}
        </DashboardFrame>
      );
    case 'general':
      return (
        <DashboardFrame board="general" {...frame}>
          {(data) => <GeneralBoardView data={data} />}
        </DashboardFrame>
      );
    case 'finance':
      return (
        <DashboardFrame board="finance" {...frame}>
          {(data) => <FinanceBoardView data={data} />}
        </DashboardFrame>
      );
    case 'projects':
      return (
        <DashboardFrame board="projects" {...frame}>
          {(data) => <ProjectsBoardView data={data} />}
        </DashboardFrame>
      );
    case 'crm':
      return (
        <DashboardFrame board="crm" {...frame}>
          {(data) => <CrmBoardView data={data} />}
        </DashboardFrame>
      );
    case 'hr':
      return (
        <DashboardFrame board="hr" {...frame}>
          {(data) => <HrBoardView data={data} />}
        </DashboardFrame>
      );
    case 'me':
      return (
        <DashboardFrame board="me" {...frame}>
          {(data) => <MeBoardView data={data} />}
        </DashboardFrame>
      );
  }
}

/**
 * Accueil : le tableau mensuel pour la direction (admin, manager), « Mon espace » pour les autres.
 * Le choix suit le contrat, jamais le nom du rôle (R17).
 */
export function HomeDashboardPage() {
  const { t } = useTranslation();
  const search = homeRoute.useSearch();
  const navigate = homeRoute.useNavigate();
  const name = useAuthStore((s) => s.profile?.name ?? '');
  const monthly = useCan(BOARD_OPERATION.monthly);
  const board: Board = monthly ? 'monthly' : 'me';
  return (
    <Page
      title={monthly ? t('dashboards.monthly.title') : t('dashboards.me.title')}
      description={t('dashboards.home.hello', { name })}
      wide
    >
      <OnboardingChecklist />
      <BoardBody
        board={board}
        search={search}
        onSearch={(patch) => void navigate({ search: patch, replace: true })}
      />
    </Page>
  );
}

/** Un tableau de bord thématique, sur toute la largeur : on y accède par son entrée du menu. */
export function DashboardsPage({ board }: { board: TabBoard }) {
  const { t } = useTranslation();
  const route = BOARD_ROUTES[board] as (typeof BOARD_ROUTES)['general'];
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const favoriteId = useFavoriteDashboards().data?.find((d) => d.key === board)?.id;
  return (
    <Page
      title={t(`dashboards.tabs.${board}` as const)}
      description={t(`dashboards.tabs.${board}Hint` as const)}
      actions={favoriteId ? <FavoriteButton type="dashboard" id={favoriteId} /> : null}
      wide
    >
      <BoardBody
        board={board}
        search={search}
        onSearch={(patch) => void navigate({ search: patch, replace: true })}
      />
    </Page>
  );
}
