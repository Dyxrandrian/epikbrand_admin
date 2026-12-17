import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { localClock } from '../../../jobs/job-time.js';
import { insertRows } from '../bulk-insert.js';
import type { RawRecord } from '../csv-reader.js';
import { presetsFor } from '../import-presets.js';
import type {
  ApplyContext, ApplyResult, FieldReader, FieldSpec, ImportContext, ImportHandler, ImportedRow, ParsedRow,
} from '../import-types.js';
import { applyRate, fromCents, toCents } from '../../../common/money.js';
import { normalize, oneLine, parseAmount, parseDate, parseRate } from '../import-values.js';
import { MAX_MONEY, cents, optional, required, shortLabel } from '../import-validation.js';

interface Refs {
  categories: Set<string>;
  existing: Set<string>;
}

const METHODS: Record<string, string[]> = {
  virement: ['virement', 'virement bancaire', 'banque'],
  cheque: ['cheque'],
  especes: ['espece', 'especes', 'cash', 'liquide'],
  mobile_money: ['mobile money', 'mvola', 'orange money', 'airtel money', 'mobile'],
  autre: ['autre', 'autres'],
};

const methodOf = (text: string): string | null =>
  Object.entries(METHODS).find(([, values]) => values.includes(normalize(text)))?.[0] ?? null;

@Injectable()
export class ExpensesImportHandler implements ImportHandler {
  readonly type = 'expenses' as const;
  readonly label = 'Dépenses';
  readonly adminOnly = false;
  readonly maxRows = 2000;
  readonly presets = presetsFor('expenses');
  readonly fields: FieldSpec[] = [
    { name: 'title', label: 'Titre', required: true, description: 'Intitulé de la dépense (150 caractères).', aliases: ['Titre', 'Nom', 'Libellé', 'Libelle', 'Description'] },
    { name: 'supplier_name', label: 'Fournisseur', required: false, description: 'Fournisseur ; à défaut, la valeur de l’option default_supplier.', aliases: ['Fournisseur', 'Supplier', 'Bénéficiaire'] },
    { name: 'category', label: 'Catégorie', required: false, description: 'Nom de catégorie ; créée si elle n’existe pas (option create_categories).', aliases: ['Catégorie', 'Categorie', 'Catégories'] },
    { name: 'amount_ht', label: 'Montant HT', required: true, description: 'Montant, espaces et symbole de devise tolérés.', aliases: ['Montant HT', 'Montant', 'Prix', 'Total'] },
    { name: 'vat_rate', label: 'Taux de TVA', required: false, description: '0.2, 20 ou 20 % ; sans TVA si absent.', aliases: ['Taux de TVA', 'TVA'] },
    { name: 'expense_date', label: 'Date', required: true, description: 'Date de la dépense.', aliases: ['Date', 'Date de la dépense', "Date d'opération"] },
    { name: 'due_date', label: 'Échéance', required: false, description: "Date d'échéance de paiement.", aliases: ['Échéance', 'Echeance'] },
    { name: 'payment_method', label: 'Moyen de paiement', required: false, description: 'virement, cheque, especes, mobile_money ou autre.', aliases: ['Moyen de paiement', 'Mode de paiement', 'Paiement'] },
  ];
  readonly example = { title: 'Abonnement logiciel', supplier_name: 'Adobe', category: 'Logiciels', amount_ht: '120000', vat_rate: '20%', expense_date: '2026-11-01', due_date: '', payment_method: 'virement' };
  readonly optionsHelp = {
    status: 'paid : payées à leur date ; pending (défaut en CSV) : en attente. Les préréglages Notion importent en paid.',
    default_payment_method: 'Moyen de paiement des lignes payées qui n’en ont pas (autre par défaut).',
    default_supplier: 'Fournisseur des lignes qui n’en ont pas.',
    create_categories: 'true (défaut) : crée les catégories absentes ; false : ignore la catégorie inconnue.',
    duplicates: 'skip (défaut) ignore une dépense de même titre, date et montant ; create la crée quand même.',
  };

  constructor(private readonly dataSource: DataSource) { }

  async load(ctx: ImportContext): Promise<Refs> {
    const categories: Array<{ name: string }> = await this.dataSource.query(
      `SELECT name FROM expense_categories WHERE company_id = $1`,
      [ctx.companyId],
    );
    const expenses: Array<{ title: string; day: string; amount: string }> = await this.dataSource.query(
      `SELECT title, to_char(expense_date, 'YYYY-MM-DD') AS day, amount_ht::text AS amount
         FROM expenses WHERE company_id = $1 AND status <> 'cancelled' AND expense_date >= current_date - interval '5 years'
        LIMIT 50000`,
      [ctx.companyId],
    );
    return {
      categories: new Set(categories.map((c) => normalize(c.name))),
      existing: new Set(expenses.map((e) => `${normalize(e.title)}|${e.day}|${cents(Number(e.amount))}`)),
    };
  }

  parse(input: { rec: RawRecord; reader: FieldReader; ctx: ImportContext }, raw: unknown): ParsedRow {
    const refs = raw as Refs;
    const { reader, ctx } = input;
    const { options } = ctx;
    const errors: string[] = [];
    const warnings: string[] = [];
    const status = options.status ?? 'pending';

    const title = required(reader.get('title'), 'Le titre', 150, errors);
    const supplier =
      optional(reader.get('supplier_name'), 'Le fournisseur', 150, warnings) ?? oneLine(options.default_supplier ?? '');
    if (!supplier) errors.push('Le fournisseur est obligatoire (colonne, ou option default_supplier).');

    let amount: number | null = null;
    const amountText = reader.get('amount_ht');
    if (!amountText) errors.push('Le montant est obligatoire.');
    else {
      amount = parseAmount(amountText);
      if (amount === null || amount < 0 || amount > MAX_MONEY) {
        errors.push(`Montant illisible ou négatif (« ${shortLabel(amountText, 30)} »).`);
        amount = null;
      }
    }

    const dateText = reader.get('expense_date');
    const expenseDate = dateText ? parseDate(dateText) : null;
    if (!dateText) errors.push('La date est obligatoire.');
    else if (!expenseDate) errors.push(`Date illisible (« ${shortLabel(dateText, 30)} »).`);

    const today = localClock(ctx.timeZone, new Date()).date;
    if (expenseDate && status === 'paid' && expenseDate > today) {
      errors.push('Une dépense payée ne peut pas être datée dans le futur : importez-la en attente (status=pending).');
    }

    let dueDate: string | null = null;
    const dueText = reader.get('due_date');
    if (dueText) {
      dueDate = parseDate(dueText);
      if (!dueDate) warnings.push(`Échéance illisible (« ${shortLabel(dueText, 30)} ») : ignorée.`);
      else if (expenseDate && dueDate < expenseDate) {
        warnings.push("L'échéance précède la date de la dépense : ignorée.");
        dueDate = null;
      }
    }

    let vatAmount = 0;
    const vatText = reader.get('vat_rate');
    if (vatText && amount !== null) {
      const rate = parseRate(vatText);
      if (rate === null) warnings.push(`Taux de TVA illisible (« ${shortLabel(vatText, 20)} ») : ignoré.`);
      // Même calcul qu'une dépense saisie (resolveAmounts) : centimes entiers, moitié arrondie au-dessus.
      else vatAmount = fromCents(applyRate(toCents(amount), rate));
    }

    let method: string | null = null;
    if (status === 'paid') {
      const methodText = reader.get('payment_method');
      method = (methodText ? methodOf(methodText) : null) ?? options.default_payment_method ?? 'autre';
      if (methodText && !methodOf(methodText)) {
        warnings.push(`Moyen de paiement inconnu (« ${shortLabel(methodText, 30)} ») : ${method} retenu.`);
      }
    }

    const category = optional(reader.get('category'), 'La catégorie', 100, warnings);
    if (category && !options.create_categories && !refs.categories.has(normalize(category))) {
      warnings.push(`Catégorie « ${shortLabel(category, 40)} » introuvable : ignorée.`);
    }

    const row: ParsedRow = {
      label: title ?? '(sans titre)',
      data: errors.length
        ? null
        : {
          title,
          supplier_name: supplier,
          category_name: category,
          amount_ht: amount,
          vat_amount: vatAmount,
          amount_ttc: ((cents(amount as number) + cents(vatAmount)) / 100),
          expense_date: expenseDate,
          due_date: dueDate,
          status,
          payment_method: method,
        },
      errors,
      warnings,
    };
    if (title && expenseDate && amount !== null) {
      row.dedupeKey = `${normalize(title)}|${expenseDate}|${cents(amount)}`;
      if (refs.existing.has(row.dedupeKey)) row.duplicateOf = 'dépense existante (même titre, date et montant)';
    }
    return row;
  }

  async apply(manager: EntityManager, ctx: ApplyContext, rows: ImportedRow[]): Promise<ApplyResult> {
    // Catégories : réutilisées (sans tenir compte des accents), créées si l'option le permet
    const wanted = new Map<string, string>();
    for (const { data } of rows) {
      const name = data.category_name as string | null;
      if (name) wanted.set(normalize(name), name);
    }
    const known: Array<{ id: string; name: string }> = await manager.query(
      `SELECT id, name FROM expense_categories WHERE company_id = $1`,
      [ctx.companyId],
    );
    const ids = new Map(known.map((c) => [normalize(c.name), c.id]));
    for (const [key, display] of wanted) {
      if (ids.has(key) || !ctx.options.create_categories) continue;
      const created: Array<{ id: string }> = await manager.query(
        `INSERT INTO expense_categories (company_id, name) VALUES ($1, $2) RETURNING id`,
        [ctx.companyId, display],
      );
      ids.set(key, created[0].id);
    }

    // Même horodatage de validation pour toutes les lignes, comme now() dans une transaction.
    const validatedAt = new Date();
    await insertRows(
      manager,
      'expenses',
      [
        'company_id', 'category_id', 'user_id', 'title', 'supplier_name', 'amount_ht', 'vat_amount',
        'amount_ttc', 'status', 'is_recurring', 'expense_date', 'due_date', 'paid_at',
        'payment_method', 'validated_by', 'validated_at',
      ],
      rows.map(({ data: d }) => {
        const paid = d.status === 'paid';
        const categoryId =
          typeof d.category_name === 'string' && d.category_name ? (ids.get(normalize(d.category_name)) ?? null) : null;
        return [
          ctx.companyId, categoryId, ctx.importer.id, d.title, d.supplier_name, d.amount_ht, d.vat_amount,
          d.amount_ttc, paid ? 'paid' : 'pending', false, d.expense_date, d.due_date,
          paid ? d.expense_date : null, paid ? d.payment_method : null, ctx.importer.id, validatedAt,
        ];
      }),
    );
    return { created: rows.length };
  }
}