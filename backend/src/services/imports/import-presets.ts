import { findHeader } from './csv-reader.js';
import type { RawRecord } from './csv-reader.js';
import type { PresetSpec } from './import-types.js';
import { normalize, oneLine, parseRelations } from './import-values.js';

const hasHeaders = (headers: readonly string[], ...needed: string[]): boolean =>
  needed.every((name) => findHeader(headers, [name]) !== null);

const isArchived = (value: string): boolean => normalize(value) === 'archive';
const joinParts = (parts: string[]): string => parts.map(oneLine).filter(Boolean).join(', ');

/** Pipeline CRM → clients. Les lignes « Archivé » sont ignorées (réactivables ligne par ligne). */
const CRM: PresetSpec = {
  id: 'notion-crm',
  type: 'clients',
  label: 'Notion : Pipeline CRM',
  description: 'Nom client (repli : Nom de société), adresse composée, état Archivé ignoré.',
  detect: (h) => hasHeaders(h, 'Nom client', 'Etat'),
  aliases: { company_name: ['Nom client', 'Nom de société'] },
  compose: (rec: RawRecord) => ({
    address: joinParts([
      rec.get('Adresse', 'Adresse postale'),
      rec.get('Code postal'),
      rec.get('Ville'),
      rec.get('Pays (initale)', 'Pays'),
    ]),
  }),
  composedFields: ['address'],
  usedHeaders: ['Adresse', 'Adresse postale', 'Code postal', 'Ville', 'Pays (initale)', 'Pays', 'Etat'],
  archived: (rec) => isArchived(rec.get('Etat')),
};

/** Commandes → projets. */
const ORDERS: PresetSpec = {
  id: 'notion-orders',
  type: 'projects',
  label: 'Notion : Commandes',
  description: 'Titre = Commande (+ client), budget = Montant facturé HT, client retrouvé par son nom.',
  detect: (h) => hasHeaders(h, 'Commande', 'Type de Commandes'),
  aliases: { budget_ht: ['Montant facturé HT', 'Budget HT'], status: ['État', 'Etat'] },
  compose: (rec) => {
    const name = oneLine(rec.get('Commande'));
    const client = parseRelations(rec.get('Client'))[0] ?? '';
    const title =
      name && client && !normalize(name).includes(normalize(client)) ? `${name} – ${client}` : name || client;
    const kind = oneLine(rec.get('Type de Commandes'));
    return { title, client, description: kind ? `Type de commande : ${kind}` : '' };
  },
  composedFields: ['title', 'client', 'description'],
  usedHeaders: ['Commande', 'Client', 'Type de Commandes', 'Etat', 'État'],
  archived: (rec) => isArchived(rec.get('Etat', 'État')),
};

/** User Stories → tâches, avec sous-tâches issues de « 🛠 Tâches ». */
const STORIES: PresetSpec = {
  id: 'notion-user-stories',
  type: 'tasks',
  label: 'Notion : User Stories',
  description: 'Une user story devient une tâche ; la colonne « 🛠 Tâches » devient ses sous-tâches.',
  detect: (h) => hasHeaders(h, 'User Story', 'Priorité'),
  aliases: {
    title: ['User Story'],
    assignees: ['Assigné'],
    priority: ['Priorité'],
    end_date: ['date de livraison', 'date de livraison :'],
  },
  compose: (rec) => {
    const state = normalize(rec.get('Etat'));
    const progress = Number(rec.get('Tâches progression'));
    let status = '';
    if (state === 'archive') status = 'done';
    else if (state === 'validation test' || state === 'validation') status = 'review';
    else if (state === 'en cours' || state === 'en courrs') status = 'in_progress';
    else if (Number.isFinite(progress)) status = progress >= 1 ? 'done' : progress > 0 ? 'in_progress' : 'todo';

    const sprint = oneLine(rec.get('Sprint'));
    return {
      status,
      description: sprint ? `Sprint : ${sprint}` : '',
      // Les noms peuvent contenir des virgules : séparés par des sauts de ligne
      subtasks: parseRelations(rec.getExact('🛠 Tâches')).join('\n'),
    };
  },
  composedFields: ['status', 'description', 'subtasks'],
  usedHeaders: [
    'User Story', 'Assigné', 'Etat', 'Priorité', 'Sprint', 'Tâches progression',
    'date de livraison', 'date de livraison :', '🛠 Tâches',
  ],
  archived: (rec) => isArchived(rec.get('Etat')),
};

const LEDGER_DEFAULTS = { status: 'paid', default_supplier: 'Non renseigné' } as const;

/** Dépenses (base « Dépenses »). */
const EXPENSES: PresetSpec = {
  id: 'notion-expenses',
  type: 'expenses',
  label: 'Notion : Dépenses',
  description: 'Nom, Catégories, Date, Montant ; importées comme payées (aucune TVA, aucun fournisseur dans l’export).',
  detect: (h) => hasHeaders(h, 'Nom', 'Catégories', 'Montant', 'Date') && !hasHeaders(h, 'Type'),
  aliases: { category: ['Catégories'], date: ['Date'], amount_ht: ['Montant'] },
  usedHeaders: ['Mois'],
  defaults: LEDGER_DEFAULTS,
};

/** Revenu Mensuel : seules les lignes « Dépense » sont importées. */
const LEDGER: PresetSpec = {
  id: 'notion-ledger',
  type: 'expenses',
  label: 'Notion : Revenu Mensuel (lignes Dépense)',
  description: 'Lignes Type = Dépense seulement ; les encaissements ne sont pas importés.',
  detect: (h) => hasHeaders(h, 'Type', 'Mode de paiement', 'Montant'),
  aliases: {
    date: ["Date d'opération", 'Date opération', 'Date de paiement', 'Date'],
    category: ['Catégorie', 'Catégories'],
    amount_ht: ['Montant'],
  },
  skip: (rec) =>
    normalize(rec.get('Type')) === 'depense'
      ? null
      : `Type « ${rec.get('Type') || 'vide'} » : seules les dépenses sont importées (les encaissements ne le sont pas).`,
  usedHeaders: ['Type', 'Note', 'Mois'],
  defaults: LEDGER_DEFAULTS,
};

export const PRESETS: readonly PresetSpec[] = [CRM, ORDERS, STORIES, LEDGER, EXPENSES];
export const presetsFor = (type: PresetSpec['type']): PresetSpec[] => PRESETS.filter((p) => p.type === type);