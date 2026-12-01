import { Injectable } from '@nestjs/common';
import { CompanyRepository } from '../../repository/company.repository.js';
import { NavigationCountersRepository } from '../../repository/navigation-counters.repository.js';
import { isManagerOrAdmin } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { todayIn } from '../projects/project-dates.js';

@Injectable()
export class NavigationCountersService {
  constructor(
    private readonly companies: CompanyRepository,
    private readonly counters: NavigationCountersRepository,
  ) {}

  /**
   * Pastilles du menu en un seul appel. Admin et manager reçoivent en plus ce qui attend leur
   * décision et les factures en retard ; un collaborateur ne voit jamais ces deux blocs.
   */
  async get(viewer: AuthenticatedUser) {
    const { companyId } = viewer;
    const company = await this.companies.getById(companyId);
    const today = todayIn(company.timezone);

    const [mine, pending] = await Promise.all([
      this.counters.forUser(companyId, viewer.id, today, company.timezone),
      isManagerOrAdmin(viewer)
        ? this.counters.forManager(companyId, viewer.id, today)
        : Promise.resolve(null),
    ]);

    return {
      notifications: { unread: mine.unread },
      my_tasks: { open: mine.open, overdue: mine.overdue, due_today: mine.today },
      ...(pending
        ? {
            to_validate: {
              leave_requests: pending.leave,
              training_requests: pending.training,
              expenses: pending.expenses,
              total: pending.leave + pending.training + pending.expenses,
            },
            overdue_invoices: pending.overdue_invoices,
          }
        : {}),
    };
  }
}