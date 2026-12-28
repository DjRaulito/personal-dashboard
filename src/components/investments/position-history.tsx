"use client";

import { axisDecimals, axisLabels, axisMarks, axisNumber, niceScale, toPercent } from "@/lib/finance/chart-scale";
import { ChartFrame } from "@/components/kit/chart-frame";
import { useEffect, useState, type CSSProperties } from "react";
import { clsx } from "clsx";
import { HISTORY_RANGES, type HistoryRange, type HistoryResult } from "@/lib/investments/history";
import { Tile, TileTitle } from "@/components/ui";
import { Segmented } from "@/components/kit/segmented";
import { useChartScrub } from "@/components/kit/chart-scrub";

const LABELS: Record<HistoryRange, string> = {
  "1D": "1D",
  "1S": "1S",
  "1M": "1M",
  YTD: "YTD",
  "1A": "1A",
  "3A": "3A",
  "5A": "5A",
  TODO: "Todo",
};
const PERIOD_TEXT: Record<HistoryRange, string> = {
  "1D": "en el último día",
  "1S": "en una semana",
  "1M": "en un mes",
  YTD: "este año",
  "1A": "en un año",
  "3A": "en 3 años",
  "5A": "en 5 años",
  TODO: "desde tu primera compra",
};

const fmtPct = (v: number) =>
  `${v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""}${Math.abs(v * 100).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\u00a0%`;
const fmtDate = (d: string) =>
  new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${d}T00:00:00Z`),
  );

/** Compras y ventas que se marcan sobre la línea. */
export interface TradeMark {
  date: string;
  type: "buy" | "sell";
}

/**
 * Evolución del precio de la posición (1D a 5A y «Todo», desde la primera compra), con tus compras y
 * ventas marcadas y tu precio medio. `version` cambia al operar, para volver a pedir los datos.
 */
export function PositionHistory({
  assetId,
  currency,
  trades,
  average,
  version,
}: {
  assetId: string;
  currency: string;
  trades: TradeMark[];
  /** Precio medio en la moneda del gráfico; null si no se puede comparar. */
  average: number | null;
  version: string;
}) {
  const [range, setRange] = useState<HistoryRange>("TODO");
  const [state, setState] = useState<{ key: string; data: HistoryResult | null; error: boolean } | null>(null);
  const key = `${assetId}:${range}:${version}`;

  useEffect(() => {
    let alive = true;
    fetch(`/api/investments/history?activo=${assetId}&rango=${range}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: HistoryResult) => alive && setState({ key, data, error: false }))
      .catch(() => alive && setState({ key, data: null, error: true }));
    return () => {
      alive = false;
    };
  }, [assetId, range, key]);

  const current = state?.key === key ? state : null;
  const data = current?.data;
  const change = data?.changePct ?? null;
  // Punto que se está tocando en el gráfico (null = ninguno)
  const [scrub, setScrub] = useState<{ key: string; index: number } | null>(null);
  const points = data?.points ?? [];
  const picked = scrub?.key === key ? points[scrub.index] : undefined;
  const pickedChange = picked && points[0]?.value > 0 ? picked.value / points[0].value - 1 : null;

  return (
    <Tile className="flex flex-col gap-3">
      <TileTitle>Precio</TileTitle>
      <p className="min-h-5 text-sm" aria-live="polite">
        {!current ? (
          <span className="text-muted">Cargando…</span>
        ) : current.error ? (
          <span className="text-attention">! No se pudo cargar el histórico.</span>
        ) : picked ? (
          <>
            <span className="font-semibold tabular-nums">
              {fmtDate(picked.date)} · {num(picked.value)} {currency}
            </span>
            {pickedChange != null && (
              <>
                {" "}
                <span className={clsx("tabular-nums", pickedChange >= 0 ? "text-finance" : "text-expense")}>
                  {fmtPct(pickedChange)}
                </span>{" "}
                <span className="text-muted">desde el inicio</span>
              </>
            )}
          </>
        ) : change == null ? (
          <span className="text-muted">Sin precios en este periodo.</span>
        ) : (
          <>
            <span className={clsx("font-semibold tabular-nums", change >= 0 ? "text-finance" : "text-expense")}>
              {fmtPct(change)}
            </span>{" "}
            <span className="text-muted">{PERIOD_TEXT[range]}</span>
          </>
        )}
      </p>
      <Line
        points={points}
        currency={currency}
        trades={trades}
        average={average}
        active={picked ? scrub!.index : null}
        onScrub={(index) => setScrub(index == null ? null : { key, index })}
      />
      <Segmented
        label="Periodo"
        size="sm"
        className="grid w-full grid-cols-8 sm:flex sm:w-max [&>button]:px-0 sm:[&>button]:px-3"
        value={range}
        onChange={setRange}
        options={HISTORY_RANGES.map((r) => ({ value: r, label: LABELS[r] }))}
      />
    </Tile>
  );
}

const num = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 4 });

/** Compra: círculo hueco. Venta: cuadrado lleno (se distinguen por la forma, no por el color). */
function Mark({ type, className, style }: { type: TradeMark["type"]; className?: string; style?: CSSProperties }) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "pointer-events-none",
        type === "buy" ? "border-text bg-bg h-3 w-3 rounded-full border-[2.5px]" : "bg-text h-2.5 w-2.5",
        className,
      )}
      style={style}
    />
  );
}

/**
 * Línea del precio. Al tocarla o pasar el ratón muestra el precio de ese día (arriba, en la cabecera);
 * con el dedo se queda marcado al soltar. Con el teclado, las flechas recorren los días.
 */
function Line({
  points,
  currency,
  trades,
  average,
  active,
  onScrub,
}: {
  points: { date: string; value: number }[];
  currency: string;
  trades: TradeMark[];
  average: number | null;
  active: number | null;
  onScrub: (index: number | null) => void;
}) {
  const { bind } = useChartScrub({ count: points.length, onChange: onScrub });
  if (points.length < 2) return <div className="h-56" aria-hidden="true" />;
  // Se dibujan como mucho ~250 puntos, pero al tocar se elige entre todos los días
  const step = Math.ceil(points.length / 250);
  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // El precio medio entra en la escala si queda cerca; si no, aplastaría la línea
  const room = (high - low) * 0.6;
  const mean = average != null && average >= low - room && average <= high + room ? average : null;
  const min = Math.min(low, mean ?? low);
  const max = Math.max(high, mean ?? high);
  const scale = niceScale(min, max);
  const n = points.length - 1;
  const x = (i: number) => (i / n) * 100;
  const y = (v: number) => 100 - toPercent(v, scale.min, scale.max);
  const d = points
    .map((p, i) => ({ p, i }))
    .filter(({ i }) => i % step === 0 || i === n)
    .map(({ p, i }, k) => `${k ? "L" : "M"}${x(i).toFixed(2)},${y(p.value).toFixed(2)}`)
    .join(" ");
  const first = points[0];
  const last = points[n];
  const color = "var(--selected)";
  // Cada operación, en el último día con precio hasta su fecha
  const marks = trades.flatMap((t) => {
    if (t.date < first.date || t.date > last.date) return [];
    const after = points.findIndex((p) => p.date > t.date);
    return [{ type: t.type, index: after === -1 ? n : Math.max(0, after - 1) }];
  });
  const has = (type: TradeMark["type"]) => marks.some((m) => m.type === type);

  return (
    <figure>
      <ChartFrame
        marks={axisMarks(scale, axisLabels(scale.ticks, { min: 2 }))}
        last={{ at: y(last.value), label: axisNumber(last.value, axisDecimals(scale.ticks, last.value < 1 ? 4 : 2)) }}
        height={192}
        footer={
          <>
            <span>{fmtDate(first.date)}</span>
            <span>{fmtDate(last.date)}</span>
          </>
        }
      >
        <div
          {...bind}
          aria-label="Precio por día"
          aria-valuenow={active ?? n}
          aria-valuetext={`${fmtDate(points[active ?? n].date)}: ${num(points[active ?? n].value)} ${currency}`}
          className="focus-visible:outline-finance relative h-full w-full cursor-crosshair touch-pan-y rounded outline-offset-4 select-none"
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <path
              d={d}
              fill="none"
              stroke={color}
              strokeWidth="3"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {mean != null && (
              <line
                x1="0"
                x2="100"
                y1={y(mean)}
                y2={y(mean)}
                stroke="var(--text-muted)"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          {marks.map((m, i) => (
            <Mark
              key={i}
              type={m.type}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${x(m.index)}%`, top: `${y(points[m.index].value)}%` }}
            />
          ))}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ left: "100%", top: `${y(last.value)}%`, background: color }}
          />
          {active != null && (
            <>
              <span
                aria-hidden="true"
                className="bg-border-strong pointer-events-none absolute inset-y-0 w-px"
                style={{ left: `${x(active)}%` }}
              />
              <span
                aria-hidden="true"
                className="border-surface pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                style={{ left: `${x(active)}%`, top: `${y(points[active].value)}%`, background: color }}
              />
            </>
          )}
        </div>
      </ChartFrame>
      {(marks.length > 0 || mean != null) && (
        <p className="text-muted mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {mean != null && (
            <span className="inline-flex items-center gap-2 tabular-nums">
              <span aria-hidden="true" className="border-muted w-4 border-t-[1.5px]" /> Precio medio {num(mean)}
              {"\u00a0"}
              {currency}
            </span>
          )}
          {has("buy") && (
            <span className="inline-flex items-center gap-2">
              <Mark type="buy" /> Compra
            </span>
          )}
          {has("sell") && (
            <span className="inline-flex items-center gap-2">
              <Mark type="sell" /> Venta
            </span>
          )}
        </p>
      )}
    </figure>
  );
}
