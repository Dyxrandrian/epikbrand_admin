import type { Page } from '@playwright/test';
import { ADMIN, apiAs, expect, test } from './support';

/** Choisit le type, envoie le CSV et attend l'analyse (rien n'est écrit avant la validation). */
async function preview(page: Page, type: RegExp, name: string, lines: string[]) {
  await page.goto('/imports');
  // Bouton radio visuellement masqué : on clique son libellé, comme un utilisateur.
  const radio = page.getByRole('radio', { name: type });
  await page.locator('label').filter({ has: radio }).click();
  await expect(radio).toBeChecked();
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: 'text/csv',
    buffer: Buffer.from(lines.join('\n'), 'utf8'),
  });
  await page.getByRole('button', { name: 'Prévisualiser' }).click();
}

test('import de clients depuis un CSV', async ({ signedIn: page }) => {
  const stamp = Date.now().toString(36);
  await preview(page, /Clients/, 'clients.csv', [
    'Entreprise;Contact;E-mail',
    `Hôtel Ravinala ${stamp};Hery Rabe;hery.${stamp}@exemple.test`,
    `Épicerie Fanilo ${stamp};Lova Rasoa;lova.${stamp}@exemple.test`,
    // Déjà présent (données de départ) : doublon, ignoré par défaut.
    'Client E2E;Rova Andria;client.e2e@tupleo.test',
  ]);

  await expect(page.getByRole('button', { name: 'Importer 2 lignes' })).toBeVisible();
  await expect(page.getByText(/Existe déjà/)).toBeVisible();
  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();

  await expect(page.getByText('2 éléments importés')).toBeVisible();
  await page.getByRole('link', { name: 'Voir la liste' }).click();
  await expect(page.getByText(`Hôtel Ravinala ${stamp}`)).toBeVisible();
  await expect(page.getByText(`Épicerie Fanilo ${stamp}`)).toBeVisible();
});

test('import de dépenses : montants et TVA enregistrés', async ({ signedIn: page, baseURL }) => {
  const stamp = Date.now().toString(36);
  await preview(page, /Dépenses/, 'depenses.csv', [
    'Titre;Fournisseur;Catégorie;Montant HT;Taux de TVA;Date',
    `Billet avion ${stamp};Air Madagascar;Déplacements;100 000;20 %;2026-12-01`,
    // Virgule décimale, séparateur de milliers et taux sans « % ».
    `Timbres ${stamp};La Poste;Autres;1 234,56;20;2026-12-02`,
  ]);

  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
  await expect(page.getByText('2 éléments importés')).toBeVisible();

  await page.goto(`/expenses?q=${encodeURIComponent(stamp)}`);
  await expect(page.getByRole('row', { name: new RegExp(`Billet avion ${stamp}`) })).toBeVisible();

  // Montants exacts tels qu'enregistrés : HT, TVA calculée sur le taux, TTC.
  const admin = await apiAs(ADMIN, baseURL!);
  try {
    const response = await admin.api.get(`expenses?q=${encodeURIComponent(stamp)}`);
    const { data } = (await response.json()) as {
      data: { title: string; amount_ht: number; vat_amount: number; amount_ttc: number }[];
    };
    const byTitle = (prefix: string) => data.find((e) => e.title.startsWith(prefix));
    expect(byTitle('Billet avion')).toMatchObject({
      amount_ht: 100_000,
      vat_amount: 20_000,
      amount_ttc: 120_000,
    });
    expect(byTitle('Timbres')).toMatchObject({
      amount_ht: 1234.56,
      vat_amount: 246.91,
      amount_ttc: 1481.47,
    });
  } finally {
    await admin.dispose();
  }
});

test('import de projets rattachés à un client existant', async ({ signedIn: page }) => {
  const stamp = Date.now().toString(36);
  await preview(page, /Projets/, 'projets.csv', [
    'Client;Titre;Budget HT',
    `Client E2E;Site vitrine ${stamp};2 500 000`,
    `client e2e;Campagne réseaux ${stamp};800 000`,
  ]);

  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
  await expect(page.getByText('2 éléments importés')).toBeVisible();

  await page.goto(`/projects?q=${encodeURIComponent(stamp)}`);
  await expect(page.getByText(`Site vitrine ${stamp}`)).toBeVisible();
  await expect(page.getByText(`Campagne réseaux ${stamp}`)).toBeVisible();
});
