import { expect, test, unique } from './support';

test('facture : création, émission puis paiement', async ({ signedIn: page }) => {
  const label = unique('Prestation E2E');
  await page.goto('/invoices/new');

  await page.getByRole('button', { name: 'Client', exact: true }).click();
  await page.getByRole('option', { name: /Client E2E/ }).click();
  await page.getByLabel('Désignation').first().fill(label);
  await page.getByLabel('Quantité').first().fill('2');
  await page.getByLabel('Prix unitaire HT').first().fill('150000');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Facture brouillon créée.')).toBeVisible();

  await page.getByRole('button', { name: 'Émettre' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Émettre' }).click();
  await expect(page.getByText(/Document émis sous le numéro FAC-/)).toBeVisible();

  await page.getByRole('button', { name: 'Enregistrer un paiement' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Montant').fill('100000');
  await dialog.getByRole('button', { name: 'Enregistrer le paiement' }).click();
  await expect(page.getByText(/Paiement enregistré sur FAC-.*Reste à payer/)).toBeVisible();

  // Solde du reste : 2 × 150 000 HT + 20 % de TVA = 360 000 TTC, moins 100 000 déjà payés.
  await page.getByRole('button', { name: /^Autres actions sur FAC-/ }).click();
  await page.getByRole('menuitem', { name: 'Marquer payée (solde)' }).click();
  await page.getByRole('button', { name: 'Solder la facture' }).click();
  await expect(page.getByText(/est soldée/)).toBeVisible();
  await expect(page.getByText('Payée').first()).toBeVisible();
});
