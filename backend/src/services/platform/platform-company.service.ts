import { Injectable, Logger } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { seedCompanyDefaults } from '../../database/seeds/company-defaults.js';
import { PaginatedResult, toSkipTake } from '../../dto/paginated-result.js';
import type {
  CreatePlatformCompanyDto,
  PlatformCompanyListQueryDto,
  UpdatePlatformCompanyDto,
} from '../../dto/platform/platform-company.dto.js';
import { parseSort } from '../../dto/sort.js';
import { Company } from '../../entities/company.entity.js';
import { User } from '../../entities/user.entity.js';
import { UserRole, UserTokenPurpose } from '../../enums/app.enums.js';
import { AuditAction, AuditEntityType } from '../../enums/audit.enums.js';
import {
  ConflictAppException,
  ErrorCode,
  ResourceNotFoundException,
} from '../../exceptions/index.js';
import { INVITATION_TTL_DAYS } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { AuditService } from '../audit/audit.service.js';
import { UserTokenService } from '../auth/user-token.service.js';
import { MailService } from '../mail/mail.service.js';
import { slugProblem, slugify, type SlugProblem } from './company-slug.js';

const SORTABLE = ['name', 'slug', 'created_at'] as const;
const SORT_SQL: Record<(typeof SORTABLE)[number], string> = {
  name: 'lower(c.name)',
  slug: 'c.slug',
  created_at: 'c.created_at',
};

/** Ligne de la console : métadonnées et compteurs seulement, jamais de données métier. */
interface CompanyRow {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  suspended_at: Date | null;
  logo_url: string | null;
  default_currency: string;
  timezone: string;
  created_at: Date;
  storage_quota_bytes: string;
  storage_used_bytes: string;
  users_total: number;
  users_active: number;
  last_activity_at: Date | null;
  owner_id: string | null;
  owner_name: string | null;
  owner_email: string | null;
  owner_pending: boolean | null;
}

const SLUG_MESSAGES: Record<SlugProblem, string> = {
  invalid:
    "L'identifiant fait 3 à 40 caractères : minuscules, chiffres et tirets, sans tiret au début ni à la fin.",
  reserved: 'Cet identifiant est réservé à la plateforme.',
  taken: 'Cet identifiant est déjà utilisé par une autre entreprise.',
};

const SELECT = `
  SELECT c.id, c.name, c.slug, c.status, c.suspended_at, c.logo_url, c.default_currency, c.timezone,
         c.created_at, c.storage_quota_bytes::text AS storage_quota_bytes,
         (SELECT COALESCE(SUM(m.file_size), 0)::text FROM media_attachments m WHERE m.company_id = c.id) AS storage_used_bytes,
         (SELECT COUNT(*)::int FROM users u WHERE u.company_id = c.id) AS users_total,
         (SELECT COUNT(*)::int FROM users u WHERE u.company_id = c.id AND u.is_active) AS users_active,
         (SELECT MAX(u.last_login_at) FROM users u WHERE u.company_id = c.id) AS last_activity_at,
         o.id AS owner_id, o.name AS owner_name, o.email AS owner_email,
         (o.password_hash IS NULL) AS owner_pending
    FROM companies c
    LEFT JOIN LATERAL (
      SELECT u.id, u.name, u.email, u.password_hash FROM users u
       WHERE u.company_id = c.id AND u.role = 'admin'
       ORDER BY u.created_at, u.id LIMIT 1
    ) o ON true`;

export function toPlatformCompany(row: CompanyRow) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    suspended_at: row.suspended_at,
    logo_url: row.logo_url,
    default_currency: row.default_currency,
    timezone: row.timezone,
    created_at: row.created_at,
    storage_used_bytes: Number(row.storage_used_bytes),
    storage_quota_bytes: Number(row.storage_quota_bytes),
    users_total: row.users_total,
    users_active: row.users_active,
    last_activity_at: row.last_activity_at,
    owner: row.owner_id
      ? {
          id: row.owner_id,
          name: row.owner_name,
          email: row.owner_email,
          invitation_pending: row.owner_pending === true,
        }
      : null,
  };
}

/**
 * Console du super-administrateur : création, renommage, suspension des entreprises et invitation
 * de leur premier administrateur. Elle ne lit aucune donnée métier (clients, factures, paie…).
 */
@Injectable()
export class PlatformCompanyService {
  private readonly logger = new Logger(PlatformCompanyService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly userTokens: UserTokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  async list(query: PlatformCompanyListQueryDto) {
    const order = parseSort(query.sort, SORTABLE, { created_at: 'DESC' });
    const where: string[] = [];
    const params: unknown[] = [];
    if (query.q) {
      params.push(`%${query.q}%`);
      where.push(
        `(f_unaccent(c.name) ILIKE f_unaccent($${params.length}) OR c.slug ILIKE $${params.length})`,
      );
    }
    if (query.status) {
      params.push(query.status);
      where.push(`c.status = $${params.length}`);
    }
    const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const orderBy = Object.entries(order)
      .map(([field, dir]) => `${SORT_SQL[field as keyof typeof SORT_SQL]} ${dir}`)
      .concat('c.id ASC')
      .join(', ');
    const { skip, take } = toSkipTake(query);

    const [rows, count]: [CompanyRow[], { total: number }[]] = await Promise.all([
      this.dataSource.query(
        `${SELECT} ${filter} ORDER BY ${orderBy} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, take, skip],
      ),
      this.dataSource.query(`SELECT COUNT(*)::int AS total FROM companies c ${filter}`, params),
    ]);
    const totals: { status: string; n: number }[] = await this.dataSource.query(
      `SELECT status, COUNT(*)::int AS n FROM companies GROUP BY status`,
    );
    return new PaginatedResult(rows.map(toPlatformCompany), count[0]?.total ?? 0, query.page, query.per_page, {
      counts: {
        active: totals.find((t) => t.status === 'active')?.n ?? 0,
        suspended: totals.find((t) => t.status === 'suspended')?.n ?? 0,
      },
    });
  }

  async get(id: string) {
    const rows: CompanyRow[] = await this.dataSource.query(`${SELECT} WHERE c.id = $1`, [id]);
    if (!rows[0]) throw new ResourceNotFoundException('Entreprise');
    return toPlatformCompany(rows[0]);
  }

  /** Identifiant libre ? Sinon la raison, et une proposition libre. */
  async slugAvailability(slug: string) {
    const problem = await slugProblem(this.dataSource.manager, slug);
    let suggestion: string | null = null;
    if (problem) {
      const base = slugify(slug);
      for (let n = problem === 'taken' ? 2 : 1; n < 50 && !suggestion; n++) {
        const candidate = n === 1 ? base : `${base.slice(0, 36)}-${n}`;
        if (!(await slugProblem(this.dataSource.manager, candidate))) suggestion = candidate;
      }
    }
    return {
      slug,
      available: problem === null,
      reason: problem,
      message: problem ? SLUG_MESSAGES[problem] : null,
      suggestion,
    };
  }

  async create(actor: AuthenticatedUser, dto: CreatePlatformCompanyDto) {
    await this.assertSlug(this.dataSource.manager, dto.slug);
    // Un e-mail = un compte, tant que l'identité n'est pas séparée des espaces de travail (étape 3).
    const existing = await this.dataSource.manager.findOne(User, {
      where: { email: dto.admin_email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictAppException(
        'Un compte existe déjà avec cette adresse e-mail.',
        ErrorCode.DUPLICATE_RESOURCE,
        { field: 'admin_email' },
      );
    }

    const { company, admin, token } = await this.dataSource.transaction(async (manager) => {
      const company = await manager.save(
        manager.create(Company, {
          name: dto.name,
          slug: dto.slug,
          ...(dto.default_currency ? { defaultCurrency: dto.default_currency } : {}),
          ...(dto.timezone ? { timezone: dto.timezone } : {}),
        }),
      );
      const admin = await manager.save(
        manager.create(User, {
          companyId: company.id,
          name: dto.admin_name,
          email: dto.admin_email,
          passwordHash: null,
          role: UserRole.ADMIN,
          isActive: true,
          isVerified: false,
        }),
      );
      await manager.query('INSERT INTO user_preferences (user_id) VALUES ($1)', [admin.id]);
      await seedCompanyDefaults(manager, company.id);
      const token = await this.userTokens.issue(
        manager,
        admin.id,
        UserTokenPurpose.INVITATION,
        INVITATION_TTL_DAYS * 86_400_000,
      );
      // Tracé dans le journal de la nouvelle entreprise, sans nommer le super-admin (« Système »).
      await this.audit.record(
        {
          action: AuditAction.CREATE,
          entityType: AuditEntityType.COMPANY,
          entityId: company.id,
          companyId: company.id,
          userId: null,
          ip: null,
          changes: { after: { name: company.name, slug: company.slug, by: 'platform' } },
        },
        manager,
      );
      await this.audit.record(
        {
          action: AuditAction.CREATE,
          entityType: AuditEntityType.USER,
          entityId: admin.id,
          companyId: company.id,
          userId: null,
          ip: null,
          changes: { after: { name: admin.name, email: admin.email, role: admin.role, by: 'platform' } },
        },
        manager,
      );
      return { company, admin, token };
    });

    this.logger.log(`Entreprise « ${company.slug} » créée par le super-admin ${actor.id}`);
    this.sendInvitation(admin.email, admin.name, company.name, token);
    return this.get(company.id);
  }

  async update(actor: AuthenticatedUser, id: string, dto: UpdatePlatformCompanyDto) {
    const company = await this.dataSource.manager.findOne(Company, { where: { id } });
    if (!company) throw new ResourceNotFoundException('Entreprise');

    const before = { name: company.name, slug: company.slug, status: company.status };
    if (dto.slug !== undefined && dto.slug !== company.slug) {
      await this.assertSlug(this.dataSource.manager, dto.slug, company.id);
      company.slug = dto.slug;
    }
    if (dto.name !== undefined) company.name = dto.name;
    if (dto.status !== undefined && dto.status !== company.status) {
      if (dto.status === 'suspended' && company.id === actor.companyId) {
        throw new ConflictAppException(
          'Vous ne pouvez pas suspendre votre propre entreprise.',
          ErrorCode.SELF_ACTION_FORBIDDEN,
        );
      }
      company.status = dto.status;
      company.suspendedAt = dto.status === 'suspended' ? new Date() : null;
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        Company,
        { id: company.id },
        {
          name: company.name,
          slug: company.slug,
          status: company.status,
          suspendedAt: company.suspendedAt,
        },
      );
      if (dto.status === 'suspended' && before.status !== 'suspended') {
        // Coupe les sessions ouvertes : plus de renouvellement possible.
        await manager.query(
          `UPDATE refresh_tokens SET revoked_at = now()
            WHERE revoked_at IS NULL AND user_id IN (SELECT id FROM users WHERE company_id = $1)`,
          [company.id],
        );
      }
      const after = { name: company.name, slug: company.slug, status: company.status };
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        await this.audit.record(
          {
            action: AuditAction.UPDATE,
            entityType: AuditEntityType.COMPANY,
            entityId: company.id,
            companyId: company.id,
            userId: null,
            ip: null,
            changes: { before, after: { ...after, by: 'platform' } },
          },
          manager,
        );
      }
    });
    return this.get(company.id);
  }

  /** Renvoie l'invitation du premier administrateur tant qu'il n'a pas choisi son mot de passe. */
  async resendInvitation(id: string) {
    const company = await this.get(id);
    const owner = company.owner;
    if (!owner?.email || !owner.invitation_pending) {
      throw new ConflictAppException(
        "L'administrateur a déjà activé son compte.",
        ErrorCode.INVALID_STATE,
      );
    }
    const user = await this.dataSource.manager.findOne(User, {
      where: { id: owner.id, passwordHash: IsNull() },
      select: { id: true, isActive: true },
    });
    if (!user?.isActive) {
      throw new ConflictAppException('Ce compte est désactivé.', ErrorCode.INVALID_STATE);
    }
    const token = await this.dataSource.transaction((manager) =>
      this.userTokens.issue(
        manager,
        owner.id,
        UserTokenPurpose.INVITATION,
        INVITATION_TTL_DAYS * 86_400_000,
      ),
    );
    this.sendInvitation(owner.email, owner.name ?? '', company.name, token);
    return { message: 'Invitation renvoyée.', email: owner.email };
  }

  private async assertSlug(manager: EntityManager, slug: string, exceptId?: string) {
    const problem = await slugProblem(manager, slug, exceptId);
    if (problem) {
      throw new ConflictAppException(SLUG_MESSAGES[problem], ErrorCode.SLUG_UNAVAILABLE, {
        reason: problem,
      });
    }
  }

  private sendInvitation(email: string, name: string, companyName: string, token: string) {
    // Le compte existe déjà : un échec d'envoi se rattrape avec « Renvoyer l'invitation ».
    void this.mail.sendInvitation(email, name, 'Tupleo', companyName, token).catch((error: unknown) => {
      this.logger.error("Échec d'envoi de l'invitation", error as Error);
    });
  }
}
