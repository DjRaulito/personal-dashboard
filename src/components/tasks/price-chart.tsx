import { ChartFrame } from "@/components/kit/chart-frame";
import { clsx } from "clsx";
import { axisDecimals, axisLabels, axisMarks, axisNumber, niceScale, toPercent } from "@/lib/finance/chart-scale";
import { formatPrice } from "@/lib/tasks/fund";
import { ChartScrub } from "@/components/kit/chart-scrub";

export interface PriceLevel {
  label: string;
  value: number;
  /** Clase de color de la línea y su etiqueta (text-*). */
  tone: string;
}

const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", ...opts }).format(new Date(`${iso}T00:00:00Z`));

/** Precio diario (línea) con los niveles de la tesis: compra, entrada, salida, bajista. */
export function PriceChart({
  points,
  levels,
  currency,
}: {
  points: { date: string; value: number }[];
  levels: PriceLevel[];
  currency: string;
}) {
  if (points.length < 2) return null;
  const step = Math.ceil(points.length / 200);
  const data = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  const values = data.map((p) => p.value).concat(levels.map((l) => l.value));
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo) * 0.05 || hi * 0.05;
  const scale = niceScale(lo - pad, hi + pad);
  const x = (i: number) => (i / (data.length - 1)) * 100;
  const y = (v: number) => 100 - toPercent(v, scale.min, scale.max);
  const line = data.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(2)},${y(p.value).toFixed(2)}`).join(" ");
  const area = `${line} L100,100 L0,100 Z`;
  const last = data[data.length - 1];
  const hoverStep = Math.max(1, Math.floor(data.length / 60));
  const hover = data.filter((_, i) => i % hoverStep === 0 || i === data.length - 1);
  const fmt = (v: number) => formatPrice(v, currency);

  return (
    <figure>
      <figcaption className="text-muted mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="bg-finance inline-block h-0.5 w-3 rounded" /> Precio
        </span>
        {levels.map((l) => (
          <span key={l.label} className="flex items-center gap-2">
            <span aria-hidden="true" className={clsx("inline-block w-3 border-t-2 border-dashed", l.tone)} />
            {l.label} <span className="text-text tabular-nums">{fmt(l.value)}</span>
          </span>
        ))}
      </figcaption>
      <ChartFrame
        marks={axisMarks(scale, axisLabels(scale.ticks, { min: 2 }))}
        last={{ at: y(last.value), label: axisNumber(last.value, axisDecimals(scale.ticks, 2)) }}
        guide={false}
        height={224}
        footer={
          <>
            <span>{fmtDate(data[0].date, { month: "short", year: "numeric" })}</span>
            <span>{fmtDate(last.date, { day: "numeric", month: "short" })}</span>
          </>
        }
      >
        {levels.map((l) => (
          <span
            key={l.label}
            aria-hidden="true"
            className={clsx("absolute inset-x-0 border-t-2 border-dashed opacity-80", l.tone)}
            style={{ top: `${y(l.value)}%` }}
          />
        ))}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          <defs>
            <linearGradient id="task-price" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--finance)" stopOpacity="0.25" />
              <stop offset="1" stopColor="var(--finance)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#task-price)" />
          <path
            d={line}
            fill="none"
            stroke="var(--finance)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span
          aria-hidden="true"
          className="bg-finance border-surface absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
          style={{ left: "100%", top: `${y(last.value)}%` }}
        />
        <ChartScrub
          label="Precio por día"
          texts={hover.map((p) => `${fmtDate(p.date, { dateStyle: "long" })}: ${fmt(p.value)}`)}
          tips={hover.map((p) => (
            <>
              <p className="font-semibold">{fmtDate(p.date, { dateStyle: "long" })}</p>
              <p className="mt-1 tabular-nums">{fmt(p.value)}</p>
            </>
          ))}
        />
      </ChartFrame>
    </figure>
  );
}
