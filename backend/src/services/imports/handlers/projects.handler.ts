import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { insertRows } from '../bulk-insert.js';
import type { RawRecord } from '../csv-reader.js';
import { presetsFor } from '../import-presets.js';
import type {
  ApplyContext, ApplyResult, FieldReader, FieldSpec, ImportContext, ImportHandler, ImportedRow, ParsedRow,
} from '../import-types.js';
import { normalize, oneLine, parseAmount, parseDate } from '../import-values.js';
import { MAX_MONEY, optional, required, shortLabel } from '../import-validation.js';
import { stale } from './stale.js';

interface Refs {
  clients: Map<string, Array<{ id: string; name: string }>>;
  existing: Set<string>;
}

const STATUS: Record<string, string[]> = {
  pending: ['pending', 'en attente', 'pas commence', 'non commence', 'a faire'],
  ongoing: ['ongoing', 'en cours', 'en courrs', 'demarre'],
  delivered: ['delivered', 'livre', 'termine', 'terminee', 'fini'],
};

@Injectable()
export class ProjectsImportHandler implements ImportHandler {
  readonly type = 'projects' as const;
  readonly label = 'Projets';
  readonly adminOnly = false;
  readonly maxRows = 2000;
  readonly presets = presetsFor('projects');
  readonly fields: FieldSpec[] = [
    { name: 'client', label: 'Client', required: true, description: "Nom d'un client actif (retrouvé sans tenir compte des accents ni de la casse).", aliases: ['Client', 'Nom du client', 'Entreprise cliente'] },
    { name: 'title', label: 'Titre', required: true, description: 'Titre du projet (150 caractères).', aliases: ['Titre', 'Projet', 'Nom du projet', 'Nom', 'Commande'] },
    { name: 'description', label: 'Description', required: false, description: 'Description (10 000 caractères).', aliases: ['Description'] },
    { name: 'budget_ht', label: 'Budget HT', required: false, description: 'Montant, sans symbole obligatoire (devise de l’entreprise).', aliases: ['Budget HT', 'Budget', 'Montant HT'] },
    { name: 'deadline', label: 'Échéance', required: false, description: 'AAAA-MM-JJ, JJ/MM/AAAA ou « 16 septembre 2024 ».', aliases: ['Échéance', 'Echeance', 'Deadline', 'Date limite', 'Date de livraison'] },
    { name: 'status', label: 'Statut', required: false, description: 'pending (défaut) ou ongoing ; « livré » est ramené à « en attente ».', aliases: ['Statut', 'État', 'Etat', 'Status'] },
  ];
  readonly example = { client: 'Agence Soleil', title: 'Refonte du site', description: '', budget_ht: '1500000', deadline: '2026-12-15', status: 'ongoing' };
  readonly optionsHelp = { duplicates: 'skip (défaut) ignore un projet de même titre pour le même client ; create le crée quand même.' };

  constructor(private readonly dataSource: DataSource) {}

  async load(ctx: ImportContext): Promise<Refs> {
    const clients: Array<{ id: string; company_name: string }> = await this.dataSource.query(
      `SELECT id, company_name FROM clients WHERE company_id = $1 AND archived_at IS NULL`,
      [ctx.companyId],
    );
    const projects: Array<{ title: string; client_id: string }> = await this.dataSource.query(
      `SELECT title, client_id FROM projects WHERE company_id = $1 AND archived_at IS NULL`,
      [ctx.companyId],
    );
    const refs: Refs = { clients: new Map(), existing: new Set() };
    for (const client of clients) {
      const key = normalize(client.company_name);
      refs.clients.set(key, [...(refs.clients.get(key) ?? []), { id: client.id, name: client.company_name }]);
    }
    for (const project of projects) refs.existing.add(`${normalize(project.title)}|${project.client_id}`);
    return refs;
  }

  parse(input: { rec: RawRecord; reader: FieldReader; ctx: ImportContext }, raw: unknown): ParsedRow {
    const refs = raw as Refs;
    const { reader } = input;
    const errors: string[] = [];
    const warnings: string[] = [];

    const title = required(reader.get('title'), 'Le titre', 150, errors);

    let clientId: string | null = null;
    const clientName = oneLine(reader.get('client'));
    if (!clientName) {
      errors.push('Le client est obligatoire.');
    } else {
      const hits = refs.clients.get(normalize(clientName)) ?? [];
      if (hits.length === 0) {
        errors.push(`Client « ${shortLabel(clientName)} » introuvable parmi vos clients actifs : importez-le ou réactivez-le d'abord.`);
      } else if (hits.length > 1) {
        errors.push(`Plusieurs clients actifs portent le nom « ${shortLabel(clientName)} » : précisez-le.`);
      } else {
        clientId = hits[0].id;
      }
    }

    let budget: number | null = null;
    const budgetText = reader.get('budget_ht');
    if (budgetText) {
      const value = parseAmount(budgetText);
      if (value === null || value < 0 || value > MAX_MONEY) warnings.push(`Budget illisible (« ${shortLabel(budgetText, 30)} ») : ignoré.`);
      else budget = value;
    }

    let deadline: string | null = null;
    const deadlineText = reader.get('deadline');
    if (deadlineText) {
      deadline = parseDate(deadlineText);
      if (!deadline) warnings.push(`Échéance illisible (« ${shortLabel(deadlineText, 30)} ») : ignorée.`);
    }

    let status = 'pending';
    const statusText = normalize(reader.get('status'));
    if (statusText) {
      const found = Object.entries(STATUS).find(([, values]) => values.includes(statusText))?.[0];
      if (!found) warnings.push(`Statut inconnu (« ${shortLabel(statusText, 30)} ») : projet créé en attente.`);
      else if (found === 'delivered') warnings.push('Statut « livré » non importé : projet créé en attente.');
      else status = found;
    }

    const row: ParsedRow = {
      label: title ?? '(sans titre)',
      data: errors.length
        ? null
        : {
            client_id: clientId,
            client_name: clientName,
            title,
            description: optional(reader.get('description'), 'La description', 10_000, warnings),
            budget_ht: budget ?? 0,
            deadline,
            status,
          },
      errors,
      warnings,
    };
    if (title && clientId) {
      row.dedupeKey = `${normalize(title)}|${clientId}`;
      if (refs.existing.has(row.dedupeKey)) row.duplicateOf = 'projet existant de même titre pour ce client';
    }
    return row;
  }

  async apply(manager: EntityManager, ctx: ApplyContext, rows: ImportedRow[]): Promise<ApplyResult> {
    const clientIds = [...new Set(rows.map((r) => String(r.data.client_id)))];
    const found: unknown[] = await manager.query(
      `SELECT id FROM clients WHERE company_id = $1 AND id = ANY($2::uuid[]) AND archived_at IS NULL`,
      [ctx.companyId, clientIds],
    );
    if (found.length !== clientIds.length) throw stale('Un client a été archivé ou supprimé depuis la prévisualisation');

    await insertRows(
      manager,
      'projects',
      ['company_id', 'client_id', 'title', 'description', 'budget_ht', 'status', 'deadline', 'version'],
      rows.map(({ data: d }) => [
        ctx.companyId, d.client_id, d.title, d.description, d.budget_ht, d.status, d.deadline, 1,
      ]),
    );
    return { created: rows.length };
  }
}