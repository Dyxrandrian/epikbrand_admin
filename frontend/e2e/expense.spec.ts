import { expect, test, unique } from './support';

/** PNG 1×1 : un vrai fichier image, que le serveur contrôle (type, taille, analyse). */
const RECEIPT = {
  name: 'recu-taxi.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  ),
};

test('dépense avec justificatif', async ({ signedIn: page }) => {
  const title = unique('Taxi aéroport E2E');
  await page.goto('/expenses/new');

  await page.getByLabel('Titre').fill(title);
  await page.getByLabel('Fournisseur').fill('Taxi Be Antananarivo');
  await page.getByLabel('Total HT').fill('45000');
  await page.locator('input[type="file"]').setInputFiles(RECEIPT);
  await page.getByRole('button', { name: 'Enregistrer la dépense' }).click();

  await expect(page.getByText('Dépense enregistrée.')).toBeVisible();
  await expect(
    page.getByText('Dépense enregistrée, mais le justificatif n’a pas pu être joint.'),
  ).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByText(RECEIPT.name)).toBeVisible();
});
