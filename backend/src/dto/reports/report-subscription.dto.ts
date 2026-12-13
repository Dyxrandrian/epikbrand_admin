import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { REPORT_FREQUENCIES } from '../../services/reports/report-period.js';
import type { ReportFrequency } from '../../services/reports/report-period.js';

export class SetReportSubscriptionDto {
  @IsIn([...REPORT_FREQUENCIES], { message: `frequency doit valoir : ${REPORT_FREQUENCIES.join(', ')}.` })
  frequency: ReportFrequency;

  /** false : mise en pause sans perdre le réglage (true par défaut). */
  @IsOptional()
  @IsBoolean({ message: 'is_active doit valoir true ou false.' })
  is_active?: boolean;
}