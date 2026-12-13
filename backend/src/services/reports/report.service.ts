import { Injectable } from '@nestjs/common';
import { CompanyRepository } from '../../repository/company.repository.js';
import { MailService } from '../mail/mail.service.js';
import { MonthlyDashboardService } from '../dashboards/monthly-dashboard.service.js';
import { todayIn } from '../projects/project-dates.js';
import { reportMonth } from './report-period.js';
import type { ReportFrequency } from './report-period.js';
import { buildReport } from './report-text.js';

const DASHBOARD_PATH = '/dashboards/monthly';

@Injectable()
export class ReportService {
  constructor(
    private readonly monthly: MonthlyDashboardService,
    private readonly mail: MailService,
    private readonly companies: CompanyRepository,
  ) {}

  /** Texte du rapport. Les calculs sont mis en cache 60 s : les destinataires d'un même envoi les partagent. */
  async compose(companyId: string, frequency: ReportFrequency, today: string) {
    const { month, closed } = reportMonth(frequency, today);
    const data = await this.monthly.snapshot(companyId, month);
    return buildReport(data, { frequency, closed, today });
  }

  /** Lève une erreur si l'envoi échoue (l'appelant décide quoi en faire). */
  async send(
    recipient: { email: string; name: string },
    companyId: string,
    frequency: ReportFrequency,
    today: string,
  ): Promise<void> {
    const report = await this.compose(companyId, frequency, today);
    await this.mail.sendReport(recipient.email, recipient.name, report.subject, report.body, DASHBOARD_PATH);
  }

  async todayOf(companyId: string): Promise<string> {
    return todayIn((await this.companies.getById(companyId)).timezone);
  }
}