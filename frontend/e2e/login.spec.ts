import { ADMIN, expect, test } from './support';

test.describe('connexion', () => {
  test('refuse un mauvais mot de passe puis ouvre la session', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);

    await page.getByLabel('Adresse e-mail').fill(ADMIN.email);
    await page.getByLabel('Mot de passe', { exact: true }).fill('mauvais-mot-de-passe');
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page.getByText('Adresse e-mail ou mot de passe incorrect.')).toBeVisible();

    await page.getByLabel('Mot de passe', { exact: true }).fill(ADMIN.password);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();

    // La session survit à un rechargement (cookie httpOnly + rafraîchissement silencieux).
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
  });
});
