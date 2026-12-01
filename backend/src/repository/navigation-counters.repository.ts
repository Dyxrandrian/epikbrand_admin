import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class NavigationCountersRepository {
  constructor(private readonly dataSource: DataSource) {}

  /** Notifications non lues et mes tâches ouvertes : appelé très souvent, quelques requêtes sur index. */
  async forUser(companyId: string, userId: string, today: string, timeZone: string) {
    const rows: Array<{ unread: number; open: number; overdue: number; today: number }> =
      await this.dataSource.query(
        `SELECT n.unread, m.open, m.overdue, m.today
           FROM (SELECT COUNT(*)::int AS unread FROM notifications
                  WHERE company_id = $1 AND user_id = $2 AND is_read = false) n
           CROSS JOIN (
             SELECT COUNT(*)::int AS open,
                    (COUNT(*) FILTER (WHERE t.end_date IS NOT NULL AND t.end_date < now()))::int AS overdue,
                    (COUNT(*) FILTER (WHERE t.end_date >= (($3::date)::timestamp AT TIME ZONE $4::text)
                                        AND t.end_date < ((($3::date + 1))::timestamp AT TIME ZONE $4::text)))::int AS today
               FROM tasks t
               JOIN task_assignees ta ON ta.task_id = t.id AND ta.user_id = $2
              WHERE t.company_id = $1 AND t.archived_at IS NULL AND t.status <> 'done') m`,
        [companyId, userId, today, timeZone],
      );
    return rows[0];
  }

  /** Ce qui attend la décision d'un manager, et les factures en retard. */
  async forManager(companyId: string, userId: string, today: string) {
    const rows: Array<{ leave: number; training: number; expenses: number; overdue_invoices: number }> =
      await this.dataSource.query(
        `SELECT
           (SELECT COUNT(*)::int FROM leave_requests
             WHERE company_id = $1 AND status = 'pending' AND user_id <> $2) AS leave,
           (SELECT COUNT(*)::int FROM training_requests
             WHERE company_id = $1 AND status = 'pending' AND user_id <> $2) AS training,
           (SELECT COUNT(*)::int FROM expenses
             WHERE company_id = $1 AND status = 'pending' AND validated_at IS NULL) AS expenses,
           (SELECT COUNT(*)::int FROM invoices i
             WHERE i.company_id = $1 AND i.type = 'invoice' AND i.status IN ('sent', 'overdue')
               AND i.due_date < $3::date
               AND i.total_ttc - i.amount_paid - i.credited_total > 0) AS overdue_invoices`,
        [companyId, userId, today],
      );
    return rows[0];
  }
}