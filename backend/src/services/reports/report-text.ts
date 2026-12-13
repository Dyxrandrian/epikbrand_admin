import { moneyText } from '../../jobs/job-helpers.js';
import { formatDate } from '../invoices/pdf/pdf-format.js';
import { monthLabel } from '../payroll/payroll-calendar.js';
import type { ReportFrequency } from './report-period.js';

/** Les seules données du dashboard mensuel dont le rapport a besoin. */
export interface ReportData {
  currency: string;
  period: { month: string };
  revenue: { revenue_ht: number; change_percent: number | null; invoices: number };
  cash: { inflows: number; expenses_paid: number; net: number };
  collection: {
    collection_rate_percent: number | null;
    remaining_ttc: number;
    overdue_open_ttc: number;
    invoices_due: number;
  };
  orders: { count: number; total_ht: number };
  top_clients: { clients: Array<{ name: string; revenue_ht: number; share_percent: number | null }> };
  top_team: { members: Array<{ name: string; completed: number; on_time_rate_percent: number | null }> };
}

const TITLES: Record<ReportFrequency, string> = {
  weekly: 'Rapport hebdomadaire',
  monthly: 'Rapport mensuel',
};

const percent = (value: number | null): string =>
  value === null ? 'n/d' : `${String(value).replace('.', ',')} %`;

const signed = (value: number): string => `${value > 0 ? '+' : ''}${percent(value)}`;

export function buildReport(
  data: ReportData,
  options: { frequency: ReportFrequency; closed: boolean; today: string },
): { subject: string; body: string } {
  const money = (amount: number): string => moneyText(amount, data.currency);
  const month = monthLabel(data.period.month);
  const header = options.closed ? `${month} (mois clos)` : `${month}, cumul au ${formatDate(options.today)}`;

  const lines: string[] = [`${TITLES[options.frequency]} : ${header}`, ''];

  const change =
    options.closed && data.revenue.change_percent !== null
      ? ` (${signed(data.revenue.change_percent)} par rapport au mois précédent)`
      : '';
  lines.push(`Chiffre d'affaires HT : ${money(data.revenue.revenue_ht)}${change}, ${data.revenue.invoices} facture(s)`);
  lines.push(`Encaissements : ${money(data.cash.inflows)}`);
  lines.push(`Dépenses payées : ${money(data.cash.expenses_paid)}`);
  lines.push(`Trésorerie nette (hors salaires) : ${money(data.cash.net)}`);
  lines.push('');

  lines.push(
    `Recouvrement des factures échues dans le mois : ${percent(data.collection.collection_rate_percent)} ` +
      `(${data.collection.invoices_due} facture(s) ; reste à encaisser ${money(data.collection.remaining_ttc)}, ` +
      `dont ${money(data.collection.overdue_open_ttc)} déjà en retard)`,
  );
  lines.push(`Commandes : ${data.orders.count} (${money(data.orders.total_ht)} HT)`);

  const clients = data.top_clients.clients.slice(0, 3);
  if (clients.length > 0) {
    lines.push('', 'Meilleurs clients du mois :');
    clients.forEach((client, index) =>
      lines.push(`  ${index + 1}. ${client.name} : ${money(client.revenue_ht)} (${percent(client.share_percent)} du CA)`),
    );
  }

  const team = data.top_team.members.slice(0, 3);
  if (team.length > 0) {
    lines.push('', 'Équipe, tâches terminées :');
    team.forEach((member, index) =>
      lines.push(`  ${index + 1}. ${member.name} : ${member.completed} (dans les délais : ${percent(member.on_time_rate_percent)})`),
    );
  }

  lines.push('', 'Les salaires ne figurent jamais dans les rapports envoyés par e-mail.');
  return { subject: `${TITLES[options.frequency]} — ${month}`, body: lines.join('\n') };
}