/**
 * Données de démonstration : `node dist/demo/demo-seed.js` (npm run demo:seed), après le build et
 * les migrations. Tout passe par l'API elle-même, démarrée localement le temps du script : numéros,
 * TVA, soldes et bulletins sont donc calculés comme pour de vraies saisies.
 *
 * Sans DEMO_SEED=true, le script ne fait rien. Si l'entreprise existe déjà, il ne touche à rien :
 * il peut rester dans la commande de build de l'hébergeur.
 */
import 'dotenv/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AddressInfo } from 'node:net';
import {
  ARTICLES, CLIENTS, EXPENSES, INTERACTIONS, INVOICES, MONTHLY_EXPENSES, PROJECTS, QUOTES, USERS,
} from './demo-data.js';

const TIME_ZONE = 'Indian/Antananarivo';
const DAY_MS = 86_400_000;

/** Aujourd'hui pour l'entreprise (AAAA-MM-JJ), décalé de quelques jours. */
const day = (offset = 0): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date(Date.now() + offset * DAY_MS));
/** Mois précédents (1 = le mois dernier), AAAA-MM. */
const monthAgo = (count: number): string => {
  const [year, month] = day().split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 - count, 1)).toISOString().slice(0, 7);
};
/** Prochain lundi, dans `weeks` semaines. */
const monday = (weeks: number): number => {
  const weekday = new Date(`${day()}T00:00:00Z`).getUTCDay();
  return ((8 - weekday) % 7 || 7) + 7 * weeks;
};

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH';

async function main(): Promise<void> {
  if (process.env.DEMO_SEED !== 'true') {
    console.log('Données de démo : ignorées (DEMO_SEED n’est pas « true »).');
    return;
  }
  const password = process.env.DEMO_PASSWORD ?? '';
  if (password.length < 12) throw new Error('DEMO_PASSWORD doit contenir au moins 12 caractères.');
  const slug = process.env.DEMO_SLUG?.trim() || 'epikbrand';
  const name = process.env.DEMO_COMPANY?.trim() || 'EpikBrand';

  // Avant le chargement de l'application : aucun e-mail envoyé, limites de débit adaptées au script.
  Object.assign(process.env, {
    MAIL_DRIVER: 'console',
    JOBS_ENABLED: 'false',
    RATE_LIMIT_IP_PER_MINUTE: '5000',
    RATE_LIMIT_USER_PER_MINUTE: '5000',
  });
  const { NestFactory } = await import('@nestjs/core');
  const { DataSource } = await import('typeorm');
  const { AppModule } = await import('../app.module.js');
  const { configureApp } = await import('../app.setup.js');
  const { seedCompanyDefaults } = await import('../database/seeds/company-defaults.js');
  const { AccessTokenService } = await import('../security/access-token.service.js');
  const { PasswordService } = await import('../security/password.service.js');

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error'] });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1`;
  const ds = app.get(DataSource);
  let companyId: string | null = null;

  try {
    const existing: unknown[] = await ds.query('SELECT 1 FROM companies WHERE slug = $1', [slug]);
    if (existing.length > 0) {
      console.log(`Données de démo : l’entreprise « ${slug} » existe déjà, rien n’est modifié.`);
      return;
    }

    // ----- Entreprise et comptes (l'API n'a pas de création avec mot de passe : elle invite par e-mail) -----
    const passwordHash = await app.get(PasswordService).hash(password);
    const people = new Map<string, { id: string; token: string; email: string }>();
    companyId = await ds.transaction(async (manager) => {
      const [company]: { id: string }[] = await manager.query(
        `INSERT INTO companies (name, slug, timezone, default_currency) VALUES ($1, $2, $3, 'MGA') RETURNING id`,
        [name, slug, TIME_ZONE],
      );
      await seedCompanyDefaults(manager, company.id);
      for (const user of USERS) {
        const email = `${user.key}@${slug}.demo`;
        const [row]: { id: string }[] = await manager.query(
          `INSERT INTO users (company_id, name, email, password_hash, role, job_title, is_active, is_verified)
           VALUES ($1, $2, $3, $4, $5, $6, true, true) RETURNING id`,
          [company.id, user.name, email, passwordHash, user.role, user.job],
        );
        await manager.query('INSERT INTO user_preferences (user_id) VALUES ($1)', [row.id]);
        people.set(user.key, { id: row.id, email, token: '' });
      }
      return company.id;
    });
    for (const person of people.values()) {
      person.token = await app.get(AccessTokenService).sign(person.id, companyId);
    }
    const person = (key: string) => {
      const found = people.get(key);
      if (!found) throw new Error(`Personne inconnue : ${key}`);
      return found;
    };

    const call = async <T = { id: string }>(method: Method, path: string, body?: object, as = 'admin'): Promise<T> => {
      const response = await fetch(base + path, {
        method,
        headers: { Authorization: `Bearer ${person(as).token}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await response.text();
      if (!response.ok) throw new Error(`${method} ${path} → ${response.status} ${text}`);
      return (text ? (JSON.parse(text) as { data: T }).data : undefined) as T;
    };
    const idsByName = async (path: string) =>
      new Map((await call<{ id: string; name: string }[]>('GET', path)).map((item) => [item.name, item.id]));

    await call('PATCH', '/company', {
      brand_color: '#b05724',
      bio: 'Agence de communication et de développement web.',
      address: 'Lot II M 42, Analakely, Antananarivo 101',
      phone: '+261 34 00 000 00',
      nif: '0000000000',
      stat: '00000 00 0000 0 00000',
    });

    // ----- Clients, projets, tâches -----
    const clients: string[] = [];
    for (const c of CLIENTS) {
      const created = await call('POST', '/clients', {
        company_name: c.name,
        contact_name: c.contact,
        email: `contact@${c.sector}.demo`,
        address: 'Antananarivo, Madagascar',
      });
      clients.push(created.id);
    }
    for (const i of INTERACTIONS) {
      await call('POST', `/clients/${clients[i.client]}/interactions`, {
        type: i.type,
        summary: i.summary,
        interaction_date: `${day(-i.daysAgo)}T07:30:00.000Z`,
      });
    }

    const projects: string[] = [];
    const team = ['collaborateur', 'tiana', 'lova', 'manager'];
    for (const [index, p] of PROJECTS.entries()) {
      const project = await call('POST', '/projects', {
        client_id: clients[p.client],
        title: p.title,
        budget_ht: p.budget,
        deadline: day(p.due),
        status: p.status === 'delivered' ? 'ongoing' : p.status,
      });
      projects.push(project.id);
      for (const [position, title] of p.tasks.entries()) {
        const done = p.status === 'delivered' || (p.status === 'ongoing' && position < Math.floor(p.tasks.length / 2));
        const current = p.status === 'ongoing' && position === Math.floor(p.tasks.length / 2);
        await call('POST', '/tasks', {
          project_id: project.id,
          title,
          status: done ? 'done' : current ? 'in_progress' : 'todo',
          priority: current ? 'high' : 'medium',
          end_date: `${day(p.due - (p.tasks.length - 1 - position) * 9)}T17:00:00+03:00`,
          assignee_ids: [person(team[(index + position) % team.length]).id],
        });
      }
      if (p.status === 'delivered') {
        const { version } = await call<{ version: number }>('GET', `/projects/${project.id}`);
        await call('PATCH', `/projects/${project.id}/status`, { status: 'delivered', version });
      }
    }

    // ----- Factures (dans l'ordre des dates : les numéros se suivent), paiements, devis -----
    const items = (lines: [string, number, number][]) =>
      lines.map(([description, quantity, unit_price]) => ({ description, quantity, unit_price }));
    for (const invoice of INVOICES) {
      const draft = await call('POST', '/invoices', {
        type: 'invoice',
        client_id: clients[invoice.client],
        project_id: invoice.project === undefined ? undefined : projects[invoice.project],
        issue_date: day(-invoice.daysAgo),
        due_date: day(30 - invoice.daysAgo),
        vat_rate: 0.2,
        items: items(invoice.lines),
      });
      const issued = await call<{ id: string; total_ttc: number }>('POST', `/invoices/${draft.id}/issue`);
      if (invoice.paid > 0) {
        await call('POST', `/invoices/${draft.id}/payments`, {
          amount: Math.round(issued.total_ttc * invoice.paid * 100) / 100,
          method: invoice.daysAgo % 3 === 0 ? 'mobile_money' : 'virement',
          paid_at: day(-Math.max(1, invoice.daysAgo - 18)),
        });
      }
    }
    for (const quote of QUOTES) {
      const draft = await call('POST', '/invoices', {
        type: 'quote',
        client_id: clients[quote.client],
        issue_date: day(-quote.daysAgo),
        valid_until: day(30 - quote.daysAgo),
        vat_rate: 0.2,
        items: items([quote.line]),
      });
      await call('POST', `/invoices/${draft.id}/issue`);
      if (quote.accepted) await call('POST', `/invoices/${draft.id}/accept`);
    }

    // ----- Dépenses -----
    const categories = await idsByName('/expense-categories');
    const addExpense = async (
      e: { title: string; supplier: string; category: string; ht: number; vat: number },
      date: string, paid: boolean, projectId?: string,
    ) => {
      const expense = await call<{ id: string }>('POST', '/expenses', {
        title: e.title,
        supplier_name: e.supplier,
        category_id: categories.get(e.category),
        project_id: projectId,
        amount_ht: e.ht,
        vat_rate: e.vat,
        expense_date: date,
      });
      if (paid) await call('POST', `/expenses/${expense.id}/pay`, { method: 'virement', paid_at: date });
    };
    for (let count = 5; count >= 0; count -= 1) {
      for (const e of MONTHLY_EXPENSES) {
        const date = `${monthAgo(count)}-${String(e.day).padStart(2, '0')}`;
        if (date <= day()) await addExpense(e, date, true);
      }
    }
    for (const e of EXPENSES) {
      await addExpense(e, day(-e.daysAgo), e.paid, e.project === undefined ? undefined : projects[e.project]);
    }
    // Note de frais d'un collaborateur, à valider pendant la démonstration.
    await call('POST', '/expenses', {
      title: 'Taxi pour le rendez-vous client', supplier_name: 'Taxi Be', amount_ht: 45_000,
      category_id: categories.get('Déplacements'), expense_date: day(-1),
    }, 'lova');

    // ----- Équipe : congés, formations, paie -----
    const leaveTypes = await idsByName('/leave-types');
    const leave = (as: string, start: number, length: number, type: string, reason: string) =>
      call('POST', '/leave-requests', {
        leave_type_id: leaveTypes.get(type), start_date: day(start), end_date: day(start + length - 1), reason,
      }, as);
    const approved = await leave('tiana', monday(1), 3, 'Congé sans solde', 'Déménagement');
    await call('POST', `/leave-requests/${approved.id}/approve`, { comment: 'Bon déménagement !' });
    await leave('collaborateur', monday(3), 2, 'Congé sans solde', 'Raison familiale');
    await call('POST', '/training-requests', {
      training_name: 'Accessibilité des sites web',
      description: 'Deux jours pour mettre nos projets aux normes.',
    }, 'tiana');

    await call('POST', '/payroll/rules/presets/mg-2026');
    for (const user of USERS) {
      await call('PUT', `/payroll/compensations/${person(user.key).id}`, {
        base_salary: user.salary,
        dependents_count: user.dependents,
      });
    }
    // Les règles de paie valent à partir de janvier 2026 ; le dernier mois reste à payer.
    for (let count = 4; count >= 1; count -= 1) {
      const month = monthAgo(count);
      if (month < '2026-01') continue;
      await call('POST', '/salaries/generate', { month });
      if (count === 1) continue;
      for (const salary of await call<{ id: string }[]>('GET', `/salaries?month=${month}&per_page=100`)) {
        await call('POST', `/salaries/${salary.id}/pay`, { method: 'virement', payment_date: `${month}-28` });
      }
    }

    // ----- Base de connaissance -----
    const sections = await idsByName('/article-sections');
    for (const article of ARTICLES) {
      await call('POST', '/articles', {
        title: article.title,
        section_id: sections.get(article.section),
        content: article.paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text, styles: {} }] })),
      });
    }

    console.log(`Données de démo créées : ${name} (${slug}).`);
    console.log(['admin', 'manager', 'collaborateur'].map((key) => `- ${person(key).email}`).join('\n'));
  } catch (error) {
    // Tout ou rien : une démo à moitié remplie empêcherait de relancer le script.
    if (companyId) await ds.query('DELETE FROM companies WHERE id = $1', [companyId]);
    throw error;
  } finally {
    await app.close();
  }
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
