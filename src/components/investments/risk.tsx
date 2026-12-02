"use client";

import { useEffect, useState } from "react";
import { clsx } from "clsx";
import { RISK_LABELS, RISK_PERIODS, type RiskByPeriod, type RiskPeriod } from "@/lib/investments/risk";
import { trendClass } from "@/lib/trend";

const pct = (v: number | null | undefined, signed = true) =>
  v == null
    ? "—"
    : `${signed && v > 0 ? "+" : ""}${(v * 100).toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const monthFmt = new Intl.DateTimeFormat("es-ES", { month: "short", year: "2-digit", timeZone: "UTC" });
const month = (d: string | null) => (d ? monthFmt.format(new Date(`${d}T00:00:00Z`)) : "");

function PeriodTabs({ value, onChange }: { value: RiskPeriod; onChange: (p: RiskPeriod) => void }) {
  return (
    <div role="tablist" aria-label="Periodo" className="flex gap-1">
      {RISK_PERIODS.map((p) => (
        <button
          key={p}
          type="button"
          role="tab"
          aria-selected={p === value}
          onClick={() => onChange(p)}
          className={clsx(
            "rounded-full px-3 py-1 text-xs font-medium transition-colors",
            p === value ? "bg-selected text-on-selected" : "text-muted hover:text-text",
          )}
        >
          {RISK_LABELS[p]}
        </button>
      ))}
    </div>
  );
}

export interface RiskRow {
  id: string;
  name: string;
  metrics: RiskByPeriod;
  reference?: boolean;
}

/** Tabla de fondos: rentabilidad anual, volatilidad y máxima caída, con su propio histórico. */
export function FundsRiskTable({ rows }: { rows: RiskRow[] }) {
  const [period, setPeriod] = useState<RiskPeriod>("3A");
  const sorted = [...rows].sort((a, b) => {
    if (a.reference !== b.reference) return a.reference ? -1 : 1;
    const x = a.metrics[period]?.annualReturn ?? -Infinity;
    const y = b.metrics[period]?.annualReturn ?? -Infinity;
    return y - x;
  });
  return (
    <div className="mt-4 flex flex-col gap-3">
      <PeriodTabs value={period} onChange={setPeriod} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm tabular-nums">
          <thead>
            <tr className="text-muted text-xs">
              <th scope="col" className="py-2 text-left font-medium">
                Fondo
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Rentabilidad anual
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Volatilidad
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Máxima caída
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const m = r.metrics[period];
              return (
                <tr key={r.id} className="border-border border-t">
                  <th
                    scope="row"
                    className={clsx("max-w-[280px] truncate py-2.5 text-left font-medium", r.reference && "text-muted")}
                    title={r.name}
                  >
                    {r.name}
                  </th>
                  <td className={clsx("py-2.5 text-right font-semibold", trendClass(m?.annualReturn))}>
                    {pct(m?.annualReturn)}
                  </td>
                  <td className="py-2.5 text-right">{pct(m?.volatility, false)}</td>
                  <td className="py-2.5 text-right">
                    <span className={trendClass(m?.maxDrawdown)}>{pct(m?.maxDrawdown)}</span>
                    {m?.peakDate && (
                      <span className="text-muted block text-[11px]">
                        {month(m.peakDate)} → {month(m.troughDate)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Las tres métricas de un activo en su ficha. */
export function AssetRisk({ assetId }: { assetId: string }) {
  const [period, setPeriod] = useState<RiskPeriod>("3A");
  const [state, setState] = useState<{ id: string; data: RiskByPeriod | null } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/investments/risk?activo=${assetId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: RiskByPeriod) => alive && setState({ id: assetId, data }))
      .catch(() => alive && setState({ id: assetId, data: null }));
    return () => {
      alive = false;
    };
  }, [assetId]);

  const current = state?.id === assetId ? state : null;
  const m = current?.data?.[period] ?? null;
  const stats: [string, string, string?, string?][] = [
    ["Rentabilidad anual", pct(m?.annualReturn), trendClass(m?.annualReturn)],
    ["Volatilidad", pct(m?.volatility, false)],
    [
      "Máxima caída",
      pct(m?.maxDrawdown),
      trendClass(m?.maxDrawdown),
      m?.peakDate ? `${month(m.peakDate)} → ${month(m.troughDate)}` : undefined,
    ],
  ];

  return (
    <section aria-label="Rentabilidad y riesgo" className="bg-surface-2 rounded-inner flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Rentabilidad y riesgo</h3>
        <PeriodTabs value={period} onChange={setPeriod} />
      </div>
      {!current ? (
        <p className="text-muted text-sm">Calculando…</p>
      ) : !m ? (
        <p className="text-muted text-sm">
          {current.data ? `No hay histórico de ${RISK_LABELS[period]}.` : "No se pudo calcular."}
        </p>
      ) : (
        <dl className="grid grid-cols-3 gap-2">
          {stats.map(([label, value, tone, sub]) => (
            <div key={label}>
              <dt className="text-muted text-xs">{label}</dt>
              <dd className={clsx("mt-0.5 font-semibold tabular-nums", tone)}>{value}</dd>
              {sub && <dd className="text-muted text-[11px] tabular-nums">{sub}</dd>}
            </div>
          ))}
        </dl>
      )}
      <p className="text-muted text-[11px]">Con el histórico de precios del activo, no con tus compras.</p>
    </section>
  );
}
