import { z } from 'zod';

/*
 * Le contrat décrit les tableaux de bord librement (`additionalProperties`) : chaque réponse est
 * vérifiée ici plutôt que supposée (R9). Les champs réservés à l'admin sont optionnels (R18).
 */

const amount = z.number();
const percent = z.number().nullable();
const count = z.number();
const id = z.string();

const served = {
  generated_at: z.string(),
  cached: z.boolean(),
  cache_ttl_seconds: z.number(),
};

const period = z.object({
  month: z.string(),
  from: z.string(),
  to: z.string(),
  previous_month: z.string(),
  months: z.number(),
  window_from: z.string(),
  today: z.string(),
});

const person = z.object({
  id,
  name: z.string(),
  avatar_url: z.string().nullable().optional(),
  job_title: z.string().nullable().optional(),
});

/* ---------- Tableau mensuel (8 widgets) ---------- */

export const monthlySchema = z.object({
  ...served,
  period,
  currency: z.string(),
  definitions: z.record(z.string(), z.string()),
  revenue: z.object({
    revenue_ht: amount,
    revenue_ttc: amount,
    invoices: count,
    previous_revenue_ht: amount,
    change_percent: percent,
    average_invoice_ht: amount.nullable(),
  }),
  revenue_evolution: z.object({
    months: z.array(
      z.object({
        month: z.string(),
        revenue_ht: amount,
        previous_year_revenue_ht: amount,
        collected: amount,
      }),
    ),
  }),
  cash: z.object({
    inflows: amount,
    expenses_paid: amount,
    salaries_paid: amount.nullable(),
    includes_salaries: z.boolean(),
    net: amount,
    previous_net: amount,
    inflows_by_method: z.array(z.object({ method: z.string(), amount, payments: count })),
    daily: z.array(
      z.object({ date: z.string(), inflows: amount, outflows: amount, balance: amount }),
    ),
  }),
  collection: z.object({
    invoices_due: count,
    due_ttc: amount,
    settled_ttc: amount,
    remaining_ttc: amount,
    collection_rate_percent: percent,
    overdue_open_ttc: amount,
    collected_in_month: amount,
  }),
  top_clients: z.object({
    clients: z.array(
      z.object({
        id,
        name: z.string(),
        revenue_ht: amount,
        invoices: count,
        share_percent: percent,
      }),
    ),
  }),
  orders: z.object({
    count,
    total_ht: amount,
    average_order_ht: amount.nullable(),
    previous_count: count,
    change_percent: percent,
    by_source: z.object({
      accepted_quotes: z.object({ count, total_ht: amount }),
      direct_invoices: z.object({ count, total_ht: amount }),
    }),
  }),
  top_offers: z.object({
    offers: z.array(
      z.object({
        label: z.string(),
        revenue_ht: amount,
        quantity: z.number(),
        documents: count,
        share_percent: percent,
      }),
    ),
  }),
  top_team: z.object({
    members: z.array(
      z.object({
        user: person,
        name: z.string(),
        completed: count,
        on_time: count,
        on_time_rate_percent: percent,
      }),
    ),
  }),
});

/* ---------- Général ---------- */

export const generalSchema = z.object({
  ...served,
  period,
  currency: z.string(),
  kpis: z.object({
    revenue_ht: amount,
    revenue_change_percent: percent,
    collected: amount,
    unpaid_invoices: z.object({ count, total: amount }),
    overdue_invoices: z.object({ count, total: amount }),
    ongoing_projects: count,
    open_tasks: count,
    overdue_tasks: count,
    active_clients: count,
    new_clients: count,
    pending_requests: z.object({ leave: count, training: count, expenses: count }),
  }),
  recent_activity: z.object({
    clients: z.array(z.object({ id, name: z.string(), created_at: z.string() })),
    tasks: z.array(
      z.object({
        id,
        title: z.string(),
        status: z.string(),
        project: z.string().nullable(),
        created_at: z.string(),
      }),
    ),
    invoices: z.array(
      z.object({
        id,
        invoice_number: z.string().nullable(),
        type: z.string(),
        status: z.string(),
        total_ttc: amount,
        currency: z.string(),
        client: z.string().nullable(),
        created_at: z.string(),
      }),
    ),
    interactions: z.array(
      z.object({
        id,
        type: z.string(),
        summary: z.string().nullable(),
        date: z.string(),
        client: z.object({ id, name: z.string() }).nullable(),
        author: z.string().nullable(),
      }),
    ),
  }),
  alerts: z.object({
    overdue_invoices: z.object({
      total: count,
      items: z.array(
        z.object({
          id,
          invoice_number: z.string().nullable(),
          client: z.string().nullable(),
          due_date: z.string().nullable(),
          balance_due: amount,
          days_late: z.number(),
        }),
      ),
    }),
    projects_due: z.object({
      total: count,
      items: z.array(
        z.object({ id, title: z.string(), deadline: z.string().nullable(), days_left: z.number() }),
      ),
    }),
    overdue_tasks: z.object({
      total: count,
      items: z.array(
        z.object({
          id,
          title: z.string(),
          project: z.string().nullable(),
          end_date: z.string().nullable(),
        }),
      ),
    }),
    overdue_expenses: z.object({
      total: count,
      items: z.array(
        z.object({ id, title: z.string(), amount_ttc: amount, due_date: z.string().nullable() }),
      ),
    }),
  }),
  todo: z.object({
    tasks: z.array(
      z.object({
        id,
        title: z.string(),
        status: z.string(),
        project: z.string().nullable(),
        end_date: z.string().nullable(),
        is_overdue: z.boolean(),
      }),
    ),
    awaiting_my_validation: z.object({
      leave_requests: count,
      training_requests: count,
      expenses: count,
    }),
    unread_notifications: count,
  }),
});

/* ---------- Finance ---------- */

const breakdownRow = z.object({
  id: z.string().nullable(),
  label: z.string(),
  amount_ht: amount,
  count: count.nullable(),
  share_percent: percent,
});

export const financeSchema = z.object({
  ...served,
  period,
  currency: z.string(),
  definitions: z.record(z.string(), z.string()),
  includes_payroll: z.boolean(),
  excluded: z.object({ other_currency_documents: count }),
  revenue_vs_expenses: z.object({
    months: z.array(
      z.object({
        month: z.string(),
        revenue_ht: amount,
        expenses_ht: amount,
        payroll_gross: amount.optional(),
        result_ht: amount,
      }),
    ),
    totals: z.object({
      revenue_ht: amount,
      expenses_ht: amount,
      payroll_gross: amount.optional(),
      result_ht: amount,
    }),
  }),
  expense_breakdown: z.object({
    by_category: z.array(breakdownRow),
    by_supplier: z.array(breakdownRow),
    by_project: z.array(breakdownRow),
  }),
  receivables: z.object({
    total: amount,
    invoices: count,
    aging: z.array(z.object({ bucket: z.string(), amount, share_percent: percent })),
    by_client: z.array(
      z.object({
        id,
        name: z.string(),
        invoices: count,
        due: amount,
        overdue_invoices: count,
        oldest_due_date: z.string().nullable(),
      }),
    ),
  }),
  revenue_by_client: z.object({
    top: z.array(
      z.object({
        id,
        name: z.string(),
        revenue_ht: amount,
        invoices: count,
        share_percent: percent,
      }),
    ),
    concentration: z.object({
      top1_percent: z.number(),
      top3_percent: z.number(),
      top5_percent: z.number(),
      risk_level: z.enum(['low', 'medium', 'high']).nullable(),
    }),
  }),
  quote_conversion: z.object({
    sent: count,
    accepted: count,
    rejected: count,
    converted: count,
    acceptance_rate_percent: percent,
    conversion_rate_percent: percent,
    quoted_ht: amount,
    converted_ht: amount,
  }),
  cash_forecast: z.object({
    months: z.array(
      z.object({
        month: z.string(),
        expected_inflows: amount,
        expected_outflows: amount,
        breakdown: z.object({
          expenses_due: amount,
          recurring_expenses: amount,
          estimated_payroll: amount.optional(),
        }),
        net: amount,
        cumulative_net: amount,
      }),
    ),
    overdue_inflows_carried: amount,
    undated: z.object({ inflows: amount, expenses: amount }),
    includes_payroll: z.boolean(),
  }),
  payroll: z
    .object({
      months: z.array(
        z.object({
          month: z.string(),
          gross: amount,
          deductions: amount,
          net: amount,
          paid_net: amount,
          employees: count,
          share_of_expenses_percent: percent,
        }),
      ),
    })
    .optional(),
  project_profitability: z.object({
    projects: z.array(
      z.object({
        id,
        title: z.string(),
        status: z.string(),
        budget_ht: amount.nullable(),
        invoiced_ht: amount,
        collected_ttc: amount,
        expenses_ht: amount,
        margin_ht: amount,
        margin_percent: percent,
        budget_consumed_percent: percent,
      }),
    ),
  }),
});

/* ---------- Projets ---------- */

export const projectsSchema = z.object({
  ...served,
  period,
  thresholds: z.object({ at_risk_days: z.number(), at_risk_progress_percent: z.number() }),
  status_distribution: z.object({
    current: z.array(z.object({ status: z.string(), count })),
    evolution: z.array(z.object({ month: z.string(), created: count, delivered: count })),
  }),
  at_risk: z.object({
    total: count,
    projects: z.array(
      z.object({
        id,
        title: z.string(),
        client: z.string().nullable(),
        deadline: z.string().nullable(),
        days_left: z.number().nullable(),
        progress: z.number(),
        reason: z.string(),
      }),
    ),
  }),
  progress: z.object({
    active_projects: count,
    projects: z.array(
      z.object({
        id,
        title: z.string(),
        client: z.string().nullable(),
        status: z.string(),
        deadline: z.string().nullable(),
        days_left: z.number().nullable(),
        progress: z.number(),
        tasks: z.object({ total: count, done: count }),
      }),
    ),
  }),
  budget_vs_consumed: z.object({
    projects: z.array(
      z.object({
        id,
        title: z.string(),
        budget_ht: amount,
        consumed_ht: amount,
        consumed_percent: percent,
        over_budget: z.boolean(),
      }),
    ),
  }),
  task_funnel: z.object({
    stages: z.array(z.object({ status: z.string(), count })),
    weekly_throughput: z.array(z.object({ week: z.string(), done: count })),
  }),
  workload: z.object({
    people: z.array(
      z.object({
        user: person,
        open: count,
        overdue: count,
        done_last_30_days: count,
        overloaded: z.boolean(),
      }),
    ),
    thresholds: z.object({ open_tasks: z.number(), overdue_tasks: z.number() }),
  }),
  lead_time: z.object({
    completed_tasks: count,
    average_days: z.number().nullable(),
    median_days: z.number().nullable(),
  }),
});

/* ---------- CRM ---------- */

export const crmSchema = z.object({
  ...served,
  period,
  currency: z.string(),
  thresholds: z.object({ follow_up_days: z.number(), dormant_days: z.number() }),
  new_clients: z.object({
    months: z.array(z.object({ month: z.string(), new_clients: count, total_clients: count })),
    current_month: count,
    change_percent: percent,
  }),
  interactions: z.object({
    month: z.string(),
    total: count,
    by_type: z.array(z.object({ type: z.string(), count })),
    by_user: z.array(z.object({ user_id: z.string().nullable(), name: z.string(), count })),
    evolution: z.array(z.object({ month: z.string(), count })),
  }),
  to_follow_up: z.object({
    total: count,
    clients: z.array(
      z.object({
        id,
        name: z.string(),
        contact: z.string().nullable(),
        email: z.string().nullable(),
        phone: z.string().nullable(),
        last_interaction_at: z.string().nullable(),
      }),
    ),
  }),
  client_value: z.object({
    clients: z.array(
      z.object({ id, name: z.string(), revenue_ht: amount, projects: count, balance_due: amount }),
    ),
  }),
  most_active: z.object({
    clients: z.array(z.object({ id, name: z.string(), interactions: count, invoices: count })),
  }),
  dormant: z.object({
    total: count,
    clients: z.array(z.object({ id, name: z.string(), last_activity_at: z.string().nullable() })),
  }),
});

/* ---------- RH ---------- */

const absence = z.object({
  request_id: id,
  user: person,
  leave_type: z.object({ id, name: z.string() }),
  start_date: z.string(),
  end_date: z.string(),
  days_count: z.union([z.number(), z.string()]),
});

export const hrSchema = z.object({
  ...served,
  period,
  definitions: z.record(z.string(), z.string()),
  absences: z.object({
    today: z.object({ date: z.string(), is_working_day: z.boolean(), people: z.array(absence) }),
    this_week: z.object({ from: z.string(), to: z.string(), people: z.array(absence) }),
  }),
  pending_requests: z.object({
    leave: z.object({
      total: count,
      oldest_waiting_days: z.number(),
      average_waiting_days: z.number(),
      items: z.array(
        z.object({
          id,
          name: z.string(),
          type: z.string(),
          startDate: z.string(),
          endDate: z.string(),
          days: z.number(),
          waitingDays: z.number(),
        }),
      ),
    }),
    training: z.object({
      total: count,
      oldest_waiting_days: z.number(),
      average_waiting_days: z.number(),
      items: z.array(
        z.object({ id, name: z.string(), training: z.string(), waitingDays: z.number() }),
      ),
    }),
  }),
  absence_rate: z.object({
    months: z.array(
      z.object({
        month: z.string(),
        absence_days: z.number(),
        working_days: z.number(),
        rate_percent: percent,
      }),
    ),
  }),
  headcount: z.object({
    active: count,
    invited_not_accepted: count,
    new_arrivals_in_month: count,
    by_role: z.array(z.object({ role: z.string(), count })),
    by_job_title: z.array(z.object({ job_title: z.string().nullable(), count })),
  }),
  trainings: z.object({
    month: z.string(),
    approved: count,
    people: z.array(
      z.object({ user_id: z.string(), name: z.string(), count, trainings: z.array(z.string()) }),
    ),
  }),
});

/* ---------- Mon espace ---------- */

export const meSchema = z.object({
  ...served,
  today: z.string(),
  tasks: z.object({
    by_status: z.array(z.object({ status: z.string(), count })),
    by_due: z.object({
      overdue: count,
      today: count,
      this_week: count,
      later: count,
      no_date: count,
    }),
    completion_percent: percent,
    next: z.array(
      z.object({
        id,
        title: z.string(),
        status: z.string(),
        priority: z.string().nullable(),
        project: z.string().nullable(),
        end_date: z.string().nullable(),
      }),
    ),
  }),
  planned_week: z.object({
    from: z.string(),
    to: z.string(),
    total: count,
    days: z.array(z.object({ date: z.string(), count })),
  }),
  leave: z.object({
    by_status: z.array(z.object({ status: z.string(), count })),
    recent: z.array(
      z.object({
        id,
        leave_type: z.string(),
        start_date: z.string(),
        end_date: z.string(),
        days_count: z.union([z.number(), z.string()]),
        status: z.string(),
      }),
    ),
    balances: z.array(
      z.object({
        leave_type: z.object({ id, name: z.string() }),
        year: z.number(),
        has_quota: z.boolean(),
        allowance_days: z.number().nullable(),
        used_days: z.number(),
        pending_days: z.number(),
        remaining_days: z.number().nullable(),
      }),
    ),
  }),
  notifications: z.object({
    unread_count: count,
    recent: z.array(
      z.object({
        id,
        type: z.string(),
        title: z.string(),
        is_read: z.boolean(),
        redirect_url: z.string().nullable(),
        created_at: z.string(),
      }),
    ),
  }),
  projects: z.array(
    z.object({
      id,
      title: z.string(),
      status: z.string(),
      deadline: z.string().nullable(),
      my_open_tasks: count,
      progress: z.number(),
    }),
  ),
  expenses: z.object({ pending: count, awaiting_validation: count }),
  recent_articles: z.array(z.object({ id, title: z.string(), viewed_at: z.string() })),
  recent_payslips: z.array(
    z.object({ id, month: z.string(), payment_date: z.string().nullable() }),
  ),
});

export const BOARD_SCHEMAS = {
  monthly: monthlySchema,
  general: generalSchema,
  finance: financeSchema,
  projects: projectsSchema,
  crm: crmSchema,
  hr: hrSchema,
  me: meSchema,
} as const;

export type MonthlyBoard = z.infer<typeof monthlySchema>;
export type GeneralBoard = z.infer<typeof generalSchema>;
export type FinanceBoard = z.infer<typeof financeSchema>;
export type ProjectsBoard = z.infer<typeof projectsSchema>;
export type CrmBoard = z.infer<typeof crmSchema>;
export type HrBoard = z.infer<typeof hrSchema>;
export type MeBoard = z.infer<typeof meSchema>;
