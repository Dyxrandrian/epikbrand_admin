import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import type { SalaryStatus } from './payroll-api';

const STATUS_CLASS: Record<SalaryStatus, string> = {
  pending: 'border-transparent bg-warning-bg text-warning',
  paid: 'border-transparent bg-success-bg text-success',
  cancelled: 'border-border text-muted-foreground line-through',
};

export function SalaryStatusBadge({ status }: { status: SalaryStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant="outline" className={STATUS_CLASS[status]}>
      {t(`payroll.status.${status}` as const)}
    </Badge>
  );
}
