import { apiAs, COLLABORATOR, expect, test } from './support';

/** Lundi dans `weeksAhead` semaines (heure locale du navigateur de test). */
function mondayIn(weeksAhead: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + ((8 - date.getDay()) % 7 || 7) + 7 * weeksAhead);
  return date;
}
const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(date.getDate() + days);
  return next;
};
const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// « Sans solde » : aucune dépendance aux soldes, quelle que soit l'année des dates.
const LEAVE_TYPE = 'Congé sans solde';

test('congé : demande de la personne connectée', async ({ signedIn: page }) => {
  const monday = mondayIn(2);

  await page.goto('/leave');
  await page.getByRole('button', { name: 'Demander un congé' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Demander un congé' });
  await dialog.getByRole('combobox', { name: 'Type de congé' }).click();
  await page.getByRole('option', { name: LEAVE_TYPE }).click();
  await dialog.getByLabel('Du').fill(iso(monday));
  await dialog.getByLabel('Au').fill(iso(addDays(monday, 2)));
  await expect(dialog.getByText('3 jours ouvrés décomptés')).toBeVisible();
  await dialog.getByLabel('Motif').fill('Congé de test E2E');
  await dialog.getByRole('button', { name: 'Envoyer la demande' }).click();

  await expect(page.getByText('Demande envoyée (3 jours).')).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: `${LEAVE_TYPE} — Admin E2E` }),
  ).toBeVisible();
  await expect(page.getByText('En attente')).toBeVisible();
  // On ne décide pas de sa propre demande.
  await expect(page.getByRole('button', { name: /^Approuver/ })).toHaveCount(0);
});

test('congé : approbation de la demande d’un collaborateur', async ({
  signedIn: page,
  baseURL,
}) => {
  const monday = mondayIn(4);
  const collaborator = await apiAs(COLLABORATOR, baseURL!);
  try {
    const types = await collaborator.api.get('leave-types');
    const { data } = (await types.json()) as { data: { id: string; name: string }[] };
    const type = data.find((item) => item.name === LEAVE_TYPE);
    const created = await collaborator.api.post('leave-requests', {
      data: {
        leave_type_id: type?.id,
        start_date: iso(monday),
        end_date: iso(addDays(monday, 1)),
        start_half_day: false,
        end_half_day: false,
        reason: 'Déménagement',
      },
    });
    expect(created.status(), await created.text()).toBe(201);
  } finally {
    await collaborator.dispose();
  }

  await page.goto('/leave');
  await page
    .getByRole('button', { name: `Approuver la demande de ${COLLABORATOR.name}` })
    .first()
    .click();
  const confirm = page.getByRole('dialog', {
    name: `Approuver le congé de ${COLLABORATOR.name} ?`,
  });
  await confirm.getByLabel('Commentaire').fill('Bon déménagement !');
  await confirm.getByRole('button', { name: 'Approuver' }).click();
  await expect(page.getByText(`Congé de ${COLLABORATOR.name} approuvé.`)).toBeVisible();
});
