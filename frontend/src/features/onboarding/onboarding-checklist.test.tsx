import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAuthStore } from '@/features/auth/auth-store';
import { companyProfile, companyUsage, emptyPage, profile } from '@/testing/msw/fixtures';
import { mock } from '@/testing/msw/mock';
import { server } from '@/testing/msw/server';
import { renderWithRouter } from '@/testing/render';
import { OnboardingChecklist } from './onboarding-checklist';

const destinations = Object.fromEntries(
  ['/company', '/users', '/clients', '/projects', '/invoices/new'].map((to) => [
    to,
    <p key={to}>{to}</p>,
  ]),
);
const renderChecklist = () => renderWithRouter(<OnboardingChecklist />, { routes: destinations });

function signInAs(role: 'admin' | 'manager') {
  useAuthStore.getState().setTokens('jeton', 'session');
  useAuthStore.getState().setProfile(profile({ role }));
}

function mockCompany(done: boolean) {
  server.use(
    mock('get', '/company', 200, {
      data: companyProfile(
        done
          ? {
              logo_url: '/files/logo.png',
              address: 'Lot II A 12, Antananarivo',
              phone: '+261 34 00 000 00',
              nif: '1234567890',
              bank_account_number: '00005 00001 12345678901 23',
              brand_color: '#106c5d',
            }
          : { logo_url: '/files/logo.png' },
      ),
    }),
    mock('get', '/company/usage', 200, { data: companyUsage({ total_users: done ? 4 : 1 }) }),
    mock('get', '/clients', 200, emptyPage(done ? 3 : 0)),
    mock('get', '/projects', 200, emptyPage(done ? 2 : 0)),
    mock('get', '/invoices', 200, emptyPage(done ? 5 : 0, { totals: [] })),
  );
}

describe('premiers pas de l’entreprise', () => {
  it('coche les étapes d’après les données réelles et indique la suivante', async () => {
    signInAs('admin');
    mockCompany(false);
    await renderChecklist();

    const section = await screen.findByRole('region', { name: 'Bien démarrer avec Tupleo' });
    expect(within(section).getByText(/1 étape sur 9 terminée/)).toBeVisible();
    expect(
      within(section).getByRole('link', { name: /^Fait : Ajouter le logo de l’entreprise$/ }),
    ).toBeVisible();
    expect(
      within(section).getByRole('link', {
        name: /^À faire : Renseigner l’adresse et le téléphone — À faire ensuite$/,
      }),
    ).toHaveAttribute('href', '/company');
  });

  it('se masque et s’en souvient', async () => {
    signInAs('admin');
    mockCompany(false);
    const { user, unmount } = await renderChecklist();
    await user.click(await screen.findByRole('button', { name: 'Masquer les premiers pas' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    unmount();

    await renderChecklist();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('disparaît quand tout est fait', async () => {
    signInAs('admin');
    mockCompany(true);
    await renderChecklist();
    // Laisse les cinq lectures aboutir.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('n’est pas montrée à un manager (aucune lecture lancée)', async () => {
    signInAs('manager');
    await renderChecklist();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});
