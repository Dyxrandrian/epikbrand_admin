import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Logo } from '@/components/brand/logo';
import { ThreeDots } from '@/components/brand/three-dots';
import { StatusBadge } from '@/components/status-badge';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const money = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'MGA',
  maximumFractionDigits: 0,
});

const rows = [
  { client: 'Agence Soleil', amount: 1250000, tone: 'success', label: 'paid' },
  { client: 'Studio Vanille', amount: 11200000, tone: 'warning', label: 'pending' },
  { client: 'Atelier Baobab', amount: 480500, tone: 'danger', label: 'late' },
] as const;

const swatches = [
  'bg-background',
  'bg-card',
  'bg-primary',
  'bg-brand-green',
  'bg-brand-gold',
  'bg-success-dot',
  'bg-warning-dot',
  'bg-danger-dot',
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="mb-3 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Boom(): never {
  throw new Error('Erreur de test (étape F1)');
}

export function DesignPreview() {
  const { t } = useTranslation();
  const [boom, setBoom] = useState(false);
  if (boom) return <Boom />;

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <header className="flex items-center justify-between">
        <Logo className="h-10 w-auto" />
        <ThemeToggle />
      </header>
      <div>
        <h1 className="text-2xl font-semibold">{t('preview.title')}</h1>
        <p className="text-muted-foreground">{t('preview.intro')}</p>
      </div>

      <Section title={t('preview.colors')}>
        <div className="flex flex-wrap gap-2">
          {swatches.map((cls) => (
            <span key={cls} className={`size-10 rounded-md border ${cls}`} />
          ))}
        </div>
      </Section>

      <Section title={t('preview.buttons')}>
        <div className="flex flex-wrap gap-2">
          <Button>{t('actions.save')}</Button>
          <Button variant="secondary">{t('actions.cancel')}</Button>
          <Button variant="destructive">{t('actions.retry')}</Button>
          {import.meta.env.DEV ? (
            <Button variant="outline" onClick={() => setBoom(true)}>
              {t('preview.errorTest')}
            </Button>
          ) : null}
        </div>
      </Section>

      <Section title={t('preview.field')}>
        <Input className="max-w-xs" placeholder={t('preview.fieldPlaceholder')} />
      </Section>

      <Section title={t('preview.numbers')}>
        <p className="num mb-3 text-[1.75rem] font-bold text-heading">{money.format(12450000)}</p>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              <th className="py-2">{t('preview.client')}</th>
              <th className="py-2 text-right">{t('preview.amount')}</th>
              <th className="py-2 pl-6">{t('preview.status')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.client} className="border-b last:border-0">
                <td className="py-2">{row.client}</td>
                <td className="py-2 text-right">{money.format(row.amount)}</td>
                <td className="py-2 pl-6">
                  <StatusBadge tone={row.tone}>{t(`preview.${row.label}`)}</StatusBadge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title={t('preview.loading')}>
        <ThreeDots />
      </Section>
    </div>
  );
}
