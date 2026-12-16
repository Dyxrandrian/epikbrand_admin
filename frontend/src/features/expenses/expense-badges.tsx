import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { expenseState, type Expense, type ExpenseState } from './expenses-api';

const STATE_CLASS: Record<ExpenseState, string> = {
  to_validate: 'border-transparent bg-warning-bg text-warning',
  to_pay: 'border-transparent bg-accent text-accent-foreground',
  paid: 'border-transparent bg-success-bg text-success',
  cancelled: 'border-border text-muted-foreground line-through',
};

/** « À valider », « À payer » (en retard si l'échéance est dépassée), « Payée », « Annulée ». */
export function ExpenseStatusBadge({
  expense,
}: {
  expense: Pick<Expense, 'status' | 'awaiting_validation' | 'is_overdue'>;
}) {
  const { t } = useTranslation();
  const state = expenseState(expense);
  const overdue = state === 'to_pay' && expense.is_overdue;
  return (
    <Badge
      variant="outline"
      className={cn(STATE_CLASS[state], overdue && 'border-transparent bg-danger-bg text-danger')}
    >
      {overdue ? t('expenses.state.overdue') : t(`expenses.state.${state}` as const)}
    </Badge>
  );
}
