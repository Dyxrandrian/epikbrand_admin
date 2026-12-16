import type { ReactNode } from 'react';
import { Link, type LinkProps } from '@tanstack/react-router';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { formatShare, SERIES } from './chart-utils';

/* ---------- Variation ---------- */

/**
 * Variation signée par rapport à une période nommée. La couleur dit si le sens est bon
 * (`upIsGood`), l'icône et le texte portent le sens : jamais la couleur seule.
 */
export function Delta({
  value,
  upIsGood = true,
  against,
}: {
  value: number | null;
  upIsGood?: boolean;
  against: string;
}) {
  const { t } = useTranslation();
  if (value === null) {
    return (
      <p className="text-xs text-muted-foreground">{t('dashboards.noComparison', { against })}</p>
    );
  }
  const up = value > 0;
  const flat = value === 0;
  const good = flat ? null : up === upIsGood;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <p className="flex items-center gap-1 text-xs">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 font-semibold tabular-nums',
          good === null
            ? 'text-muted-foreground'
            : good
              ? 'text-[var(--delta-up)]'
              : 'text-destructive',
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        {`${up ? '+' : ''}${formatShare(value)}`}
      </span>
      <span className="text-muted-foreground">{t('dashboards.versus', { against })}</span>
    </p>
  );
}

/* ---------- Tuile de chiffre ---------- */

export function StatTile({
  label,
  value,
  exact,
  hint,
  delta,
  trend,
  hero = false,
  tone,
  to,
  search,
}: {
  label: string;
  value: string;
  /** Valeur exacte quand `value` est arrondie (« 59,4 M Ar ») : infobulle, et sous le chiffre en vedette. */
  exact?: string;
  hint?: ReactNode;
  delta?: ReactNode;
  trend?: number[];
  hero?: boolean;
  /** Valeur à surveiller (retards, impayés) : marquée d'une pastille, pas d'une couleur de texte. */
  tone?: 'alert';
  to?: LinkProps['to'];
  search?: LinkProps['search'];
}) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {tone === 'alert' ? (
          <span aria-hidden className="size-1.5 rounded-full bg-[var(--status-critical)]" />
        ) : null}
        {label}
      </p>
      {/* La taille suit la largeur de la tuile (unités cqi) : le chiffre ne déborde jamais. */}
      <p
        title={exact}
        className={cn(
          'truncate leading-tight font-semibold tracking-tight whitespace-nowrap text-foreground tabular-nums',
          hero ? 'text-[clamp(1.5rem,15cqi,3rem)]' : 'text-[clamp(1.125rem,12cqi,1.625rem)]',
        )}
      >
        {value}
        {exact && exact !== value ? <span className="sr-only">{` (${exact})`}</span> : null}
      </p>
      {hero && exact && exact !== value ? (
        <p aria-hidden className="truncate text-xs text-muted-foreground tabular-nums">
          {exact}
        </p>
      ) : null}
      {delta}
      {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
      {trend && trend.length > 1 ? <Sparkline values={trend} /> : null}
    </>
  );
  const className = '@container flex min-w-0 flex-col gap-1 rounded-lg';
  return to ? (
    <Link
      to={to}
      search={search}
      className={cn(
        className,
        '-m-2 p-2 outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring',
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Tendance sur 12 points : gris de retrait, dernier point (période en cours) dans l'accent. */
export function Sparkline({ values }: { values: number[] }) {
  const width = 120;
  const height = 28;
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 0);
  const x = (index: number) => 4 + (index * (width - 8)) / (values.length - 1);
  const y = (value: number) => height - 4 - ((value - min) / (max - min || 1)) * (height - 8);
  const last = values.length - 1;
  return (
    <svg width={width} height={height} aria-hidden className="mt-1 overflow-visible">
      <polyline
        points={values.map((value, index) => `${x(index)},${y(value)}`).join(' ')}
        fill="none"
        stroke="var(--series-muted)"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle
        cx={x(last)}
        cy={y(values[last] ?? 0)}
        r={3.5}
        fill="var(--series-1)"
        stroke="var(--card)"
        strokeWidth={2}
      />
    </svg>
  );
}

/* ---------- Barres classées ---------- */

export interface BarRow {
  key: string;
  label: ReactNode;
  /** Nom en texte brut (libellé accessible du lien). */
  name: string;
  value: number;
  display: string;
  hint?: ReactNode;
  leading?: ReactNode;
  to?: LinkProps['to'];
  params?: LinkProps['params'];
  /** Couleur propre à la ligne (statut) ; sinon la teinte unique de la liste. */
  color?: string;
}

/**
 * Classement en barres horizontales sur une même ligne de base, une seule teinte : les longueurs
 * se comparent mieux qu'en anneau. La valeur est écrite au bout, la barre est un repère.
 */
export function BarList({
  rows,
  max,
  color = SERIES[0],
}: {
  rows: BarRow[];
  /** Échelle commune (100 pour des pourcentages) ; par défaut la plus grande valeur. */
  max?: number;
  color?: string;
}) {
  const top = max ?? Math.max(...rows.map((row) => row.value), 0);
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => {
        const width = top > 0 ? Math.max(0, Math.min(100, (row.value / top) * 100)) : 0;
        const label = row.to ? (
          <Link
            to={row.to}
            params={row.params}
            className="truncate rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {row.label}
          </Link>
        ) : (
          <span className="truncate">{row.label}</span>
        );
        return (
          <li key={row.key} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                {row.leading}
                {label}
              </span>
              <span className="shrink-0 font-medium tabular-nums">{row.display}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted" aria-hidden>
              <div
                className="h-2 rounded-full"
                style={{ width: `${width}%`, background: row.color ?? color }}
              />
            </div>
            {row.hint ? <div className="text-xs text-muted-foreground">{row.hint}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Barre segmentée (fine) ---------- */

/**
 * Un tout découpé en parts, sans texte sur la barre : la liste en dessous porte noms et montants,
 * chaque ligne ayant sa pastille.
 */
export function SegmentedBar({
  parts,
}: {
  parts: { key: string; label: string; value: number; display: string }[];
}) {
  const total = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0);
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-muted">
        {total > 0
          ? parts.map((part, index) =>
              part.value > 0 ? (
                <div
                  key={part.key}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                  style={{ width: `${(part.value / total) * 100}%`, background: SERIES[index] }}
                />
              ) : null,
            )
          : null}
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {parts.map((part, index) => (
          <li key={part.key} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-[3px]"
                style={{ background: SERIES[index] }}
              />
              <span className="truncate text-muted-foreground">{part.label}</span>
            </span>
            <span className="shrink-0 tabular-nums">{part.display}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Jauge ---------- */

export type MeterTone = 'default' | 'good' | 'warning' | 'critical';
const METER_COLORS: Record<MeterTone, string> = {
  default: 'var(--series-1)',
  good: 'var(--status-good)',
  warning: 'var(--status-warning)',
  critical: 'var(--status-critical)',
};

/** Un ratio face à sa limite ; la piste vide est un ton clair de la même rampe. */
export function Meter({ value, tone = 'default' }: { value: number; tone?: MeterTone }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div
      aria-hidden
      className="h-2.5 w-full rounded-full"
      style={{ background: tone === 'default' ? 'var(--chart-track)' : 'var(--muted)' }}
    >
      <div
        className="h-full rounded-full"
        style={{ width: `${width}%`, background: METER_COLORS[tone] }}
      />
    </div>
  );
}

/** Petite étiquette d'état : icône/texte + pastille, jamais la couleur seule. */
export function StatusPill({ tone, children }: { tone: MeterTone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-xs font-medium">
      <span
        aria-hidden
        className="size-1.5 rounded-full"
        style={{ background: METER_COLORS[tone] }}
      />
      {children}
    </span>
  );
}
