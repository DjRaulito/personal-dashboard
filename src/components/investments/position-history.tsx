"use client";

import { useEffect, useState } from "react";
import { clsx } from "clsx";
import { HISTORY_RANGES, type HistoryRange, type HistoryResult } from "@/lib/investments/history";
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
};
const PERIOD_TEXT: Record<HistoryRange, string> = {
  "1D": "en el último día",
  "1S": "en una semana",
  "1M": "en un mes",
  YTD: "este año",
  "1A": "en un año",
  "3A": "en 3 años",
  "5A": "en 5 años",
};

const fmtPct = (v: number) =>
  `${v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""}${Math.abs(v * 100).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\u00a0%`;
const fmtDate = (d: string) =>
  new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${d}T00:00:00Z`),
  );

/** Evolución del precio de la posición con los periodos 1D, 1S, 1M, YTD, 1A, 3A y 5A. */
export function PositionHistory({ assetId, currency }: { assetId: string; currency: string }) {
  const [range, setRange] = useState<HistoryRange>("1A");
  const [state, setState] = useState<{ key: string; data: HistoryResult | null; error: boolean } | null>(null);
  const key = `${assetId}:${range}`;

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
    <section aria-label="Evolución del precio" className="bg-surface-2 rounded-inner flex flex-col gap-3 p-4">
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
        up={(change ?? 0) >= 0}
        active={picked ? scrub!.index : null}
        onScrub={(index) => setScrub(index == null ? null : { key, index })}
      />
      <Segmented
        label="Periodo"
        size="sm"
        variant="pills"
        value={range}
        onChange={setRange}
        options={HISTORY_RANGES.map((r) => ({ value: r, label: LABELS[r] }))}
      />
    </section>
  );
}

const num = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 4 });

/**
 * Línea del precio. Al tocarla o pasar el ratón muestra el precio de ese día (arriba, en la cabecera);
 * con el dedo se queda marcado al soltar. Con el teclado, las flechas recorren los días.
 */
function Line({
  points,
  currency,
  up,
  active,
  onScrub,
}: {
  points: { date: string; value: number }[];
  currency: string;
  up: boolean;
  active: number | null;
  onScrub: (index: number | null) => void;
}) {
  const { bind } = useChartScrub({ count: points.length, onChange: onScrub });
  if (points.length < 2) return <div className="h-32" aria-hidden="true" />;
  // Se dibujan como mucho ~250 puntos, pero al tocar se elige entre todos los días
  const step = Math.ceil(points.length / 250);
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const n = points.length - 1;
  const x = (i: number) => (i / n) * 100;
  const y = (v: number) => 92 - ((v - min) / span) * 84;
  const d = points
    .map((p, i) => ({ p, i }))
    .filter(({ i }) => i % step === 0 || i === n)
    .map(({ p, i }, k) => `${k ? "L" : "M"}${x(i).toFixed(2)},${y(p.value).toFixed(2)}`)
    .join(" ");
  const first = points[0];
  const last = points[n];
  const color = up ? "var(--finance)" : "var(--expense)";

  return (
    <figure>
      <div
        {...bind}
        aria-label="Precio por día"
        aria-valuenow={active ?? n}
        aria-valuetext={`${fmtDate(points[active ?? n].date)}: ${num(points[active ?? n].value)} ${currency}`}
        className="focus-visible:outline-finance relative h-32 w-full cursor-crosshair touch-pan-y rounded outline-offset-4 select-none"
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <path d={`${d} L100,100 L0,100 Z`} fill={color} opacity="0.12" />
          <path
            d={d}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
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
      <figcaption aria-hidden="true" className="text-muted mt-1 flex justify-between text-[11px] tabular-nums">
        <span>
          {fmtDate(first.date)} · {num(first.value)}
        </span>
        <span>
          {fmtDate(last.date)} · {num(last.value)} {currency}
        </span>
      </figcaption>
    </figure>
  );
}
