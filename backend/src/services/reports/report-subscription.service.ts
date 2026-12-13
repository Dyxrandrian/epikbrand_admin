import { Injectable, Logger } from '@nestjs/common';
import type { SetReportSubscriptionDto } from '../../dto/reports/report-subscription.dto.js';
import {
  ErrorCode,
  ResourceNotFoundException,
  ServiceUnavailableAppException,
} from '../../exceptions/index.js';
import { ReportSubscriptionRepository } from '../../repository/report-subscription.repository.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { periodKey } from './report-period.js';
import type { ReportFrequency } from './report-period.js';
import { ReportService } from './report.service.js';

const SCHEDULE: Record<ReportFrequency, string> = {
  weekly: 'Chaque lundi matin : le mois en cours, cumulé à la date du jour (le mois précédent complet si le lundi tombe du 1er au 3).',
  monthly: 'Le 1er de chaque mois : le mois précédent complet, avec comparaison au mois d’avant.',
};

@Injectable()
export class ReportSubscriptionService {
  private readonly logger = new Logger(ReportSubscriptionService.name);

  constructor(
    private readonly subscriptions: ReportSubscriptionRepository,
    private readonly reports: ReportService,
  ) {}

  async get(viewer: AuthenticatedUser) {
    const row = await this.subscriptions.get(viewer.companyId, viewer.id);
    return row
      ? {
          subscribed: true,
          frequency: row.frequency,
          is_active: row.isActive,
          last_report_period: row.lastSentKey,
          schedule: SCHEDULE[row.frequency],
        }
      : { subscribed: false, frequency: null, is_active: false, last_report_period: null, schedule: null };
  }

  async set(viewer: AuthenticatedUser, dto: SetReportSubscriptionDto) {
    const today = await this.reports.todayOf(viewer.companyId);
    await this.subscriptions.upsert(
      viewer.companyId,
      viewer.id,
      dto.frequency,
      dto.is_active ?? true,
      periodKey(dto.frequency, today),
    );
    return this.get(viewer);
  }

  remove(viewer: AuthenticatedUser): Promise<void> {
    return this.subscriptions.remove(viewer.companyId, viewer.id);
  }

  /** Envoie tout de suite un rapport à l'utilisateur connecté (fréquence de son abonnement, sinon hebdomadaire). */
  async sendTest(viewer: AuthenticatedUser) {
    const contact = await this.subscriptions.contactOf(viewer.companyId, viewer.id);
    if (!contact) throw new ResourceNotFoundException('Utilisateur');

    const frequency = (await this.subscriptions.get(viewer.companyId, viewer.id))?.frequency ?? 'weekly';
    const today = await this.reports.todayOf(viewer.companyId);
    try {
      await this.reports.send(contact, viewer.companyId, frequency, today);
    } catch (error) {
      this.logger.error("Envoi d'un rapport d'essai impossible", error as Error);
      throw new ServiceUnavailableAppException(
        "Le rapport n'a pas pu être envoyé : réessayez plus tard.",
        ErrorCode.EMAIL_DELIVERY_FAILED,
      );
    }
    return { sent: true, frequency };
  }
}