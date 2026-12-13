import { Injectable, Logger } from '@nestjs/common';
import { ReportSubscriptionRepository } from '../repository/report-subscription.repository.js';
import { REPORT_FREQUENCIES, isDueToday, periodKey } from '../services/reports/report-period.js';
import { ReportService } from '../services/reports/report.service.js';
import { errorMessage } from './job-helpers.js';
import type { CompanyJob, CompanyJobContext, JobResult } from './job.types.js';

@Injectable()
export class PeriodicReportsJob implements CompanyJob {
  readonly name = 'periodic-reports';
  readonly scope = 'company' as const;
  readonly description =
    'Envoie les rapports périodiques (hebdomadaires le lundi, mensuels le 1er) aux admins et managers abonnés. Jamais de salaires.';

  private readonly logger = new Logger(PeriodicReportsJob.name);

  constructor(
    private readonly subscriptions: ReportSubscriptionRepository,
    private readonly reports: ReportService,
  ) {}

  async run(ctx: CompanyJobContext): Promise<JobResult> {
    const sent: Record<string, number> = { weekly: 0, monthly: 0 };
    const failures: string[] = [];

    for (const frequency of REPORT_FREQUENCIES) {
      if (!isDueToday(frequency, ctx.today)) continue;

      const key = periodKey(frequency, ctx.today);
      for (const recipient of await this.subscriptions.due(ctx.companyId, frequency, key)) {
        try {
          await this.reports.send(recipient, ctx.companyId, frequency, ctx.today);
          // Marqué tout de suite : une relance de la tâche ne renvoie rien à ceux déjà servis
          await this.subscriptions.markSent(ctx.companyId, recipient.id, key);
          sent[frequency] += 1;
        } catch (error) {
          failures.push(errorMessage(error));
          this.logger.error(`Rapport ${frequency} non envoyé (abonnement ${recipient.id})`, error as Error);
        }
      }
    }

    if (failures.length > 0) {
      throw new Error(`${failures.length} rapport(s) non envoyé(s) : ${failures[0]}`);
    }
    return sent;
  }
}