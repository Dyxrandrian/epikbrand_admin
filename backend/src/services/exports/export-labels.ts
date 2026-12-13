export const LABELS = {
  projectStatus: { pending: 'En attente', ongoing: 'En cours', delivered: 'Livré' },
  taskStatus: { todo: 'À faire', in_progress: 'En cours', review: 'En revue', done: 'Terminée' },
  taskPriority: { low: 'Basse', medium: 'Moyenne', high: 'Haute', urgent: 'Urgente' },
  invoiceType: { quote: 'Devis', invoice: 'Facture', credit_note: 'Avoir' },
  invoiceStatus: {
    draft: 'Brouillon', sent: 'Envoyé', paid: 'Payé', overdue: 'En retard', cancelled: 'Annulé',
  },
  expenseStatus: { pending: 'En attente', paid: 'Payée', cancelled: 'Annulée' },
  salaryStatus: { pending: 'En attente', paid: 'Payé', cancelled: 'Annulé' },
  paymentMethod: {
    virement: 'Virement', cheque: 'Chèque', especes: 'Espèces', mobile_money: 'Mobile money', autre: 'Autre',
  },
  recurrence: { weekly: 'Hebdomadaire', monthly: 'Mensuelle', quarterly: 'Trimestrielle', yearly: 'Annuelle' },
} as const;

/** Libellé français d'une valeur ; la valeur brute si elle est inconnue. */
export function label(
  map: Readonly<Record<string, string>>,
  key: string | null | undefined,
): string | null {
  if (!key) return null;
  return map[key] ?? key;
}