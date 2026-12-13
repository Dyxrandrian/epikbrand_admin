import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { User } from '../../../entities/user.entity.js';
import { UserRole, UserTokenPurpose } from '../../../enums/app.enums.js';
import { INVITATION_TTL_DAYS } from '../../../security/index.js';
import { UserTokenService } from '../../auth/user-token.service.js';
import { MailService } from '../../mail/mail.service.js';
import type { RawRecord } from '../csv-reader.js';
import type {
  ApplyContext, ApplyResult, FieldReader, FieldSpec, ImportContext, ImportHandler, ImportedRow, ParsedRow,
} from '../import-types.js';
import { normalize } from '../import-values.js';
import { EMAIL, optional, required, shortLabel } from '../import-validation.js';
import { stale } from './stale.js';

const ROLES: Record<string, UserRole> = {
  admin: UserRole.ADMIN, administrateur: UserRole.ADMIN,
  manager: UserRole.MANAGER, responsable: UserRole.MANAGER,
  collaborator: UserRole.COLLABORATOR, collaborateur: UserRole.COLLABORATOR,
};

interface Refs {
  taken: Set<string>;
}

@Injectable()
export class UsersImportHandler implements ImportHandler {
  readonly type = 'users' as const;
  readonly label = 'Utilisateurs';
  readonly adminOnly = true;
  readonly maxRows = 200;
  readonly presets = [];
  readonly fields: FieldSpec[] = [
    { name: 'name', label: 'Nom', required: true, description: 'Nom complet (100 caractères).', aliases: ['Nom', 'Nom complet', 'Name', 'Prénom et nom'] },
    { name: 'email', label: 'E-mail', required: true, description: "Adresse e-mail (unique sur toute la plateforme).", aliases: ['E-mail', 'Email', 'Mail', 'Adresse e-mail'] },
    { name: 'role', label: 'Rôle', required: false, description: 'admin, manager ou collaborator (ou administrateur, responsable, collaborateur). Option role par défaut : collaborator.', aliases: ['Rôle', 'Role'] },
    { name: 'job_title', label: 'Poste', required: false, description: 'Poste (100 caractères).', aliases: ['Poste', 'Fonction', 'Job title'] },
    { name: 'matricule', label: 'Matricule', required: false, description: 'Matricule (50 caractères).', aliases: ['Matricule'] },
  ];
  readonly example = { name: 'Rado Rakoto', email: 'rado@exemple.test', role: 'collaborator', job_title: 'Designer', matricule: '' };
  readonly optionsHelp = {
    role: 'Rôle des lignes sans rôle (collaborator par défaut).',
    duplicates: 'Ignoré pour ce type : une adresse déjà utilisée est toujours sautée.',
  };

  private readonly logger = new Logger(UsersImportHandler.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly userTokens: UserTokenService,
    private readonly mail: MailService,
  ) {}

  async load(ctx: ImportContext, records: readonly RawRecord[]): Promise<Refs> {
    const emails = [
      ...new Set(records.map((rec) => ctx.readerFor(rec).get('email').toLowerCase()).filter((e) => EMAIL.test(e))),
    ];
    const rows: Array<{ email: string }> = emails.length
      ? await this.dataSource.query(`SELECT lower(email::text) AS email FROM users WHERE lower(email::text) = ANY($1::text[])`, [emails])
      : [];
    return { taken: new Set(rows.map((r) => r.email)) };
  }

  parse(input: { rec: RawRecord; reader: FieldReader; ctx: ImportContext }, raw: unknown): ParsedRow {
    const refs = raw as Refs;
    const { reader, ctx } = input;
    const errors: string[] = [];
    const warnings: string[] = [];

    const name = required(reader.get('name'), 'Le nom', 100, errors);
    const email = reader.get('email').toLowerCase();
    if (!email) errors.push("L'adresse e-mail est obligatoire.");
    else if (!EMAIL.test(email) || email.length > 254) errors.push(`Adresse e-mail invalide (« ${shortLabel(email, 40)} »).`);

    let role = ctx.options.role ?? UserRole.COLLABORATOR;
    const roleText = reader.get('role');
    if (roleText) {
      const found = ROLES[normalize(roleText)];
      if (found) role = found;
      else warnings.push(`Rôle inconnu (« ${shortLabel(roleText, 30)} ») : ${role} retenu.`);
    }

    const row: ParsedRow = {
      label: name ?? email ?? '(sans nom)',
      data: errors.length
        ? null
        : {
            name,
            email,
            role,
            job_title: optional(reader.get('job_title'), 'Le poste', 100, warnings),
            matricule: optional(reader.get('matricule'), 'Le matricule', 50, warnings),
          },
      errors,
      warnings,
    };
    if (!errors.length) {
      row.dedupeKey = email;
      if (refs.taken.has(email)) row.duplicateOf = 'adresse e-mail déjà utilisée par un compte';
    }
    return row;
  }

  async apply(manager: EntityManager, ctx: ApplyContext, rows: ImportedRow[]): Promise<ApplyResult> {
    const emails = rows.map((r) => String(r.data.email));
    const taken: unknown[] = await manager.query(
      `SELECT 1 FROM users WHERE lower(email::text) = ANY($1::text[]) LIMIT 1`,
      [emails],
    );
    if (taken.length > 0) throw stale('Une adresse e-mail a été prise entre-temps');

    const company: Array<{ name: string }> = await manager.query(`SELECT name FROM companies WHERE id = $1`, [ctx.companyId]);
    const invites: Array<{ email: string; name: string; token: string }> = [];

    for (const { data: d } of rows) {
      const user = await manager.save(
        manager.create(User, {
          companyId: ctx.companyId,
          name: d.name as string,
          email: d.email as string,
          passwordHash: null,
          role: d.role as UserRole,
          jobTitle: (d.job_title as string | null) ?? null,
          matricule: (d.matricule as string | null) ?? null,
          isActive: true,
          isVerified: false,
        }),
      );
      await manager.query('INSERT INTO user_preferences (user_id) VALUES ($1)', [user.id]);
      const token = await this.userTokens.issue(manager, user.id, UserTokenPurpose.INVITATION, INVITATION_TTL_DAYS * 86_400_000);
      invites.push({ email: user.email, name: user.name, token });
    }

    return {
      created: rows.length,
      afterCommit: async () => {
        for (const invite of invites) {
          try {
            await this.mail.sendInvitation(invite.email, invite.name, ctx.importer.name, company[0]?.name ?? '', invite.token);
          } catch (error) {
            this.logger.error(`Invitation non envoyée à ${invite.email} (renvoyez-la depuis l'administration)`, error as Error);
          }
        }
      },
    };
  }
}