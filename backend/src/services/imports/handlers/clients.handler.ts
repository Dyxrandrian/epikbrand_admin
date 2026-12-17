import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { insertRows } from '../bulk-insert.js';
import type { RawRecord } from '../csv-reader.js';
import { presetsFor } from '../import-presets.js';
import type { ApplyContext, ApplyResult, FieldSpec, ImportContext, ImportHandler, ImportedRow, ParsedRow } from '../import-types.js';
import { normalize } from '../import-values.js';
import { optional, optionalEmail, optionalPhone, required } from '../import-validation.js';
import type { FieldReader } from '../import-types.js';

interface Refs {
  byName: Map<string, string>;
  byEmail: Map<string, string>;
}

@Injectable()
export class ClientsImportHandler implements ImportHandler {
  readonly type = 'clients' as const;
  readonly label = 'Clients';
  readonly adminOnly = false;
  readonly maxRows = 2000;
  readonly presets = presetsFor('clients');
  readonly fields: FieldSpec[] = [
    { name: 'company_name', label: 'Entreprise', required: true, description: "Nom de l'entreprise cliente (100 caractères).", aliases: ['Entreprise', "Nom de l'entreprise", 'Société', 'Raison sociale', 'Nom client', 'Nom de société', 'Client', 'Company', 'Nom'] },
    { name: 'contact_name', label: 'Contact', required: false, description: 'Nom du contact (100 caractères).', aliases: ['Contact', 'Nom du contact', 'Interlocuteur'] },
    { name: 'email', label: 'E-mail', required: false, description: "Adresse e-mail du client.", aliases: ['E-mail', 'Email', 'Mail', 'Adresse e-mail', 'Adresse mail'] },
    { name: 'phone', label: 'Téléphone', required: false, description: 'Chiffres, espaces, + ( ) - . (5 à 30 caractères).', aliases: ['Téléphone', 'Telephone', 'Tél', 'Tel', 'Mobile', 'Phone'] },
    { name: 'address', label: 'Adresse', required: false, description: 'Adresse postale (500 caractères).', aliases: ['Adresse', 'Adresse postale', 'Address'] },
    { name: 'nif', label: 'NIF', required: false, description: "Numéro d'identification fiscale (50 caractères).", aliases: ['NIF'] },
    { name: 'stat', label: 'STAT', required: false, description: 'Numéro statistique (50 caractères).', aliases: ['STAT'] },
  ];
  readonly example = { company_name: 'Agence Soleil', contact_name: 'Rado Rakoto', email: 'contact@soleil.test', phone: '+261 34 00 000 00', address: 'Lot 12, Antananarivo', nif: '', stat: '' };
  readonly optionsHelp = { duplicates: 'skip (défaut) ignore les clients déjà présents (même nom ou même e-mail) ; create les crée quand même.' };

  constructor(private readonly dataSource: DataSource) {}

  async load(ctx: ImportContext): Promise<Refs> {
    const rows: Array<{ name: string; email: string | null }> = await this.dataSource.query(
      `SELECT company_name AS name, lower(email) AS email FROM clients WHERE company_id = $1`,
      [ctx.companyId],
    );
    const refs: Refs = { byName: new Map(), byEmail: new Map() };
    for (const row of rows) {
      refs.byName.set(normalize(row.name), row.name);
      if (row.email) refs.byEmail.set(row.email, row.name);
    }
    return refs;
  }

  parse(input: { rec: RawRecord; reader: FieldReader; ctx: ImportContext }, raw: unknown): ParsedRow {
    const refs = raw as Refs;
    const { reader } = input;
    const errors: string[] = [];
    const warnings: string[] = [];

    const name = required(reader.get('company_name'), "Le nom de l'entreprise", 100, errors);
    const data = {
      company_name: name,
      contact_name: optional(reader.get('contact_name'), 'Le contact', 100, warnings),
      email: optionalEmail(reader.get('email'), 150, warnings),
      phone: optionalPhone(reader.get('phone'), warnings),
      address: optional(reader.get('address'), "L'adresse", 500, warnings),
      nif: optional(reader.get('nif'), 'Le NIF', 50, warnings),
      stat: optional(reader.get('stat'), 'Le STAT', 50, warnings),
    };

    const row: ParsedRow = { label: name ?? '(sans nom)', data: errors.length ? null : data, errors, warnings };
    if (name && !errors.length) {
      row.dedupeKey = normalize(name);
      const existing = refs.byName.get(normalize(name)) ?? (data.email ? refs.byEmail.get(data.email) : undefined);
      if (existing) row.duplicateOf = `client existant « ${existing} »`;
    }
    return row;
  }

  async apply(manager: EntityManager, ctx: ApplyContext, rows: ImportedRow[]): Promise<ApplyResult> {
    await insertRows(
      manager,
      'clients',
      ['company_id', 'company_name', 'contact_name', 'email', 'phone', 'address', 'nif', 'stat', 'version'],
      rows.map(({ data: d }) => [
        ctx.companyId, d.company_name, d.contact_name, d.email, d.phone, d.address, d.nif, d.stat, 1,
      ]),
    );
    return { created: rows.length };
  }
}