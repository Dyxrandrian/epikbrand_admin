import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAuthStore } from '../auth-store';
import { LoginPage } from './login-page';
import { profile, sessionTokens } from '@/testing/msw/fixtures';
import { apiError, mock, type RecordedRequest } from '@/testing/msw/mock';
import { server } from '@/testing/msw/server';
import { renderWithRouter } from '@/testing/render';

const renderLogin = (at = '/login') =>
  renderWithRouter(<LoginPage />, {
    path: '/login',
    at,
    layoutId: 'auth-shell',
    routes: { '/': <p>Accueil test</p>, '/invoices': <p>Factures test</p> },
  });

async function fillAndSubmit(user: Awaited<ReturnType<typeof renderLogin>>['user']) {
  await user.type(screen.getByLabelText(/adresse e-mail/i), 'aina@exemple.test');
  await user.type(screen.getByLabelText(/^mot de passe/i), 'motdepasse-solide');
  await user.click(screen.getByRole('button', { name: 'Se connecter' }));
}

describe('connexion (parcours critique R39)', () => {
  it('ouvre la session puis va à l’accueil', async () => {
    const sent: RecordedRequest[] = [];
    server.use(
      mock(
        'post',
        '/auth/login',
        200,
        { data: sessionTokens() },
        { onRequest: (r) => sent.push(r) },
      ),
      mock('get', '/me', 200, { data: profile() }),
    );
    const { user, router } = await renderLogin();

    await waitFor(() => expect(screen.getByLabelText(/adresse e-mail/i)).toHaveFocus());
    await fillAndSubmit(user);

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(sent[0]?.body).toEqual({ email: 'aina@exemple.test', password: 'motdepasse-solide' });
    // R10 : le jeton d'accès reste en mémoire, jamais dans le stockage du navigateur.
    expect(useAuthStore.getState().profile?.name).toBe('Aina Rakoto');
    expect(
      Object.keys(localStorage)
        .map((key) => localStorage.getItem(key))
        .join(),
    ).not.toContain('jeton-de-test');
  });

  it('respecte la redirection demandée, si elle est interne', async () => {
    server.use(
      mock('post', '/auth/login', 200, { data: sessionTokens() }),
      mock('get', '/me', 200, { data: profile() }),
    );
    const { user, router } = await renderLogin('/login?redirect=%2Finvoices');
    await fillAndSubmit(user);
    await waitFor(() => expect(router.state.location.pathname).toBe('/invoices'));
  });

  it('affiche un message clair si les identifiants sont faux', async () => {
    server.use(
      mock(
        'post',
        '/auth/login',
        401,
        apiError('INVALID_CREDENTIALS', 'E-mail ou mot de passe incorrect.'),
      ),
    );
    const { user, router } = await renderLogin();
    await fillAndSubmit(user);

    expect(await screen.findByText('Adresse e-mail ou mot de passe incorrect.')).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
    expect(useAuthStore.getState().profile).toBeNull();
  });

  it('propose de renvoyer l’e-mail si le compte n’est pas confirmé', async () => {
    server.use(mock('post', '/auth/login', 403, apiError('EMAIL_NOT_VERIFIED')));
    const { user } = await renderLogin();
    await fillAndSubmit(user);

    expect(
      await screen.findByText('Confirmez votre adresse e-mail avant de vous connecter.'),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: /renvoyer l’e-mail/i })).toBeVisible();
  });

  it('valide le formulaire avant tout appel', async () => {
    const { user } = await renderLogin();
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(
      await screen.findAllByText(/./, { selector: '[id$="-error"], [role="alert"], p' }),
    ).not.toHaveLength(0);
    // Aucune requête de connexion : sinon la vérification « requêtes sans simulation » échouerait.
  });
});
