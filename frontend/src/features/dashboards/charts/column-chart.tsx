import { useState } from 'react';
import { Legend } from './chart-card';
import { formatTick, niceTicks, useElementWidth } from './chart-utils';

export interface ColumnSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
}

const PAD = { top: 12, right: 8, bottom: 26, left: 48 };
const MAX_BAR = 24;
const GAP = 2;
const RADIUS = 4;

/** Colonne à bout arrondi côté donnée, carrée sur la ligne de base (vers le haut ou le bas). */
function columnPath(x: number, base: number, top: number, width: number): string {
  const height = Math.abs(base - top);
  if (height < 0.5) return '';
  const r = Math.min(RADIUS, width / 2, height);
  if (top <= base) {
    return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + width - r} Q${x + width},${top} ${x + width},${top + r} V${base} Z`;
  }
  return `M${x},${base} V${top - r} Q${x},${top} ${x + r},${top} H${x + width - r} Q${x + width},${top} ${x + width},${top - r} V${base} Z`;
}

/**
 * Colonnes groupées sur une seule échelle (valeurs négatives sous la ligne de zéro). Chaque groupe
 * est une cible de survol et de focus ; l'infobulle donne toutes les séries du groupe.
 */
export function ColumnChart({
  labels,
  tooltipLabels,
  series,
  format,
  height = 220,
  ariaLabel,
}: {
  labels: string[];
  tooltipLabels?: string[];
  series: ColumnSeries[];
  format: (value: number) => string;
  height?: number;
  ariaLabel: string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const count = labels.length;

  const values = series.flatMap((s) => s.values);
  const ticks = niceTicks(Math.min(...values, 0), Math.max(...values, 0));
  const minY = ticks[0] ?? 0;
  const maxY = ticks[ticks.length - 1] ?? 1;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const band = count > 0 ? plotW / count : 0;
  const barW = Math.max(
    2,
    Math.min(MAX_BAR, (band * 0.7 - GAP * (series.length - 1)) / Math.max(series.length, 1)),
  );
  const groupW = barW * series.length + GAP * (series.length - 1);
  const y = (value: number) => PAD.top + plotH - ((value - minY) / (maxY - minY || 1)) * plotH;
  const base = y(0);
  const every = Math.max(1, Math.ceil((count * 44) / Math.max(plotW, 1)));

  const readout = (index: number) =>
    [
      (tooltipLabels ?? labels)[index],
      ...series.map((s) => `${s.label} : ${format(s.values[index] ?? 0)}`),
    ].join(', ');
  const tipLeft = active === null ? 0 : PAD.left + band * active + band / 2;

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={ref}
        className="relative w-full rounded-md has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring"
        style={{ height }}
      >
        {width > 0 && count > 0 ? (
          <svg
            width={width}
            height={height}
            aria-hidden
            className="overflow-visible"
            onPointerLeave={() => setActive(null)}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  x2={PAD.left + plotW}
                  y1={y(tick)}
                  y2={y(tick)}
                  stroke={tick === 0 ? 'var(--chart-axis)' : 'var(--chart-grid)'}
                  strokeWidth={1}
                />
                <text
                  x={PAD.left - 8}
                  y={y(tick)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-muted-foreground text-[11px] tabular-nums"
                >
                  {formatTick(tick)}
                </text>
              </g>
            ))}
            {labels.map((label, index) => {
              const left = PAD.left + band * index;
              const start = left + (band - groupW) / 2;
              return (
                <g key={label + String(index)} onPointerEnter={() => setActive(index)}>
                  {/* Cible de survol : toute la bande, pas seulement les pixels peints */}
                  <rect
                    x={left}
                    y={PAD.top}
                    width={band}
                    height={plotH}
                    fill={active === index ? 'var(--muted)' : 'transparent'}
                    opacity={0.6}
                  />
                  {series.map((s, si) => (
                    <path
                      key={s.key}
                      d={columnPath(start + si * (barW + GAP), base, y(s.values[index] ?? 0), barW)}
                      fill={s.color}
                    />
                  ))}
                  {index % every === 0 || index === count - 1 ? (
                    <text
                      x={left + band / 2}
                      y={height - 6}
                      textAnchor="middle"
                      className="fill-muted-foreground text-[11px]"
                    >
                      {label}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        ) : null}
        {count > 0 ? (
          <input
            type="range"
            min={0}
            max={Math.max(0, count - 1)}
            value={active ?? count - 1}
            aria-label={ariaLabel}
            aria-valuetext={readout(active ?? count - 1)}
            className="sr-only"
            onFocus={() => setActive(count - 1)}
            onBlur={() => setActive(null)}
            onChange={(event) => setActive(Number(event.target.value))}
          />
        ) : null}
        {active !== null ? (
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md"
            style={tipLeft > width / 2 ? { right: width - tipLeft + 12 } : { left: tipLeft + 12 }}
          >
            <p className="mb-1 text-muted-foreground">{(tooltipLabels ?? labels)[active]}</p>
            <ul className="space-y-0.5">
              {series.map((s) => (
                <li key={s.key} className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="h-0.5 w-3 rounded-full"
                    style={{ background: s.color }}
                  />
                  <span className="font-semibold text-foreground tabular-nums">
                    {format(s.values[active] ?? 0)}
                  </span>
                  <span className="text-muted-foreground">{s.label}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <Legend items={series.map((s) => ({ label: s.label, color: s.color }))} />
    </div>
  );
}
