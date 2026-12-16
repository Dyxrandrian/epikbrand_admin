import { useId, useState, type PointerEvent } from 'react';
import { Legend } from './chart-card';
import { formatTick, niceTicks, useElementWidth } from './chart-utils';

export interface LineSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
  /** Série principale : voile sous la courbe et valeur à son extrémité. */
  primary?: boolean;
}

const PAD = { top: 12, right: 16, bottom: 26, left: 48 };

/**
 * Courbes sur une seule échelle. Le réticule suit le pointeur et s'aligne sur le point le plus
 * proche ; l'infobulle donne toutes les séries à cet endroit. Flèches gauche/droite au clavier.
 */
export function LineChart({
  labels,
  tooltipLabels,
  series,
  format,
  height = 220,
  ariaLabel,
}: {
  labels: string[];
  tooltipLabels?: string[];
  series: LineSeries[];
  format: (value: number) => string;
  height?: number;
  ariaLabel: string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const gradientId = useId();
  const count = labels.length;

  const values = series.flatMap((s) => s.values);
  const ticks = niceTicks(Math.min(...values, 0), Math.max(...values, 0));
  const minY = ticks[0] ?? 0;
  const maxY = ticks[ticks.length - 1] ?? 1;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const x = (index: number) => PAD.left + (count <= 1 ? plotW / 2 : (index * plotW) / (count - 1));
  const y = (value: number) => PAD.top + plotH - ((value - minY) / (maxY - minY || 1)) * plotH;
  const path = (points: number[]) =>
    points.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index)},${y(value)}`).join(' ');

  // Étiquettes d'axe espacées pour ne jamais se chevaucher
  const every = Math.max(1, Math.ceil((count * 44) / Math.max(plotW, 1)));

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const position = event.clientX - box.left - PAD.left;
    const index = count <= 1 ? 0 : Math.round((position / (plotW || 1)) * (count - 1));
    setActive(Math.min(count - 1, Math.max(0, index)));
  };

  const primary = series.find((s) => s.primary) ?? series[0];
  const readout = (index: number) =>
    [
      (tooltipLabels ?? labels)[index],
      ...series.map((s) => `${s.label} : ${format(s.values[index] ?? 0)}`),
    ].join(', ');
  const tipLeft = active === null ? 0 : x(active);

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
            onPointerMove={pick}
            onPointerLeave={() => setActive(null)}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={primary?.color} stopOpacity={0.14} />
                <stop offset="100%" stopColor={primary?.color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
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
            {labels.map((label, index) =>
              index % every === 0 || index === count - 1 ? (
                <text
                  key={label + String(index)}
                  x={x(index)}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[11px]"
                >
                  {label}
                </text>
              ) : null,
            )}
            {primary && count > 1 ? (
              <path
                d={`${path(primary.values)} L${x(count - 1)},${y(Math.max(minY, 0))} L${x(0)},${y(Math.max(minY, 0))} Z`}
                fill={`url(#${gradientId})`}
              />
            ) : null}
            {/* Les séries de contexte d'abord, la principale par-dessus */}
            {[...series].reverse().map((s) => (
              <path
                key={s.key}
                d={path(s.values)}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {primary ? (
              <circle
                cx={x(count - 1)}
                cy={y(primary.values[count - 1] ?? 0)}
                r={4}
                fill={primary.color}
                stroke="var(--card)"
                strokeWidth={2}
              />
            ) : null}
            {active !== null ? (
              <g aria-hidden>
                <line
                  x1={x(active)}
                  x2={x(active)}
                  y1={PAD.top}
                  y2={PAD.top + plotH}
                  stroke="var(--chart-axis)"
                  strokeWidth={1}
                />
                {series.map((s) => (
                  <circle
                    key={s.key}
                    cx={x(active)}
                    cy={y(s.values[active] ?? 0)}
                    r={4}
                    fill={s.color}
                    stroke="var(--card)"
                    strokeWidth={2}
                  />
                ))}
              </g>
            ) : null}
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
      <Legend items={series.map((s) => ({ label: s.label, color: s.color, shape: 'line' }))} />
    </div>
  );
}
