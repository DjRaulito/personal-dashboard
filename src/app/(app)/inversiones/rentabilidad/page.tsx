import type { Metadata } from "next";
import { TableScroll, THead, Th, Tr, Td } from "@/components/kit/table";
import { Suspense } from "react";
import { clsx } from "clsx";
import { DailyPnlChart } from "@/components/investments/charts";
import { FundsRisk } from "@/components/investments/funds-risk";
import { MonthlyReturns } from "@/components/investments/monthly-returns";
import { EmptyState, Tile, TileTitle } from "@/components/ui";
import { BENCHMARK, benchmarkCloses } from "@/lib/investments/benchmark";
import { computePositions, PERIOD_LABELS, PERIODS } from "@/lib/investments/engine";
import { benchmarkReturnsFrom } from "@/lib/investments/history";
import { getPortfolio } from "@/lib/investments/server";
import { monthlyReturns, recentDailyPnl, yearlyStats } from "@/lib/investments/view";
import { formatCents } from "@/lib/finance/money";
import { trendClass } from "@/lib/trend";

export const metadata: Metadata = { title: "Rentabilidad · Inversiones" };

const eur = (v: number, signed = false) => formatCents(Math.round(v * 100), "EUR", { signed });
const pct = (v: number | null) =>
  v == null
    ? "—"
    : `${v > 0 ? "+" : ""}${(v * 100).toLocaleString("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}\u00a0%`;

export default async function ReturnsPage() {
  const pf = await getPortfolio();
  if (pf.series.length === 0) {
    return (
      <Tile>
        <EmptyState>La rentabilidad aparece cuando apuntes tu primera compra.</EmptyState>
      </Tile>
    );
  }
  const total = pf.returns.find((r) => r.period === "TOTAL")!;
  const days = (Date.parse(`${pf.today}T00:00:00Z`) - Date.parse(`${pf.series[0].date}T00:00:00Z`)) / 86_400_000 + 1;
  // Anualizada solo con más de un año de historia (antes exagera)
  const annualized = total.returnPct != null && days >= 365 ? (1 + total.returnPct) ** (365 / days) - 1 : null;
  const bench = benchmarkReturnsFrom(await benchmarkCloses(pf.today), PERIODS, pf.today, pf.series[0].date);
  const years = yearlyStats(pf.input, pf.series, (upTo) => computePositions(pf.input, upTo));

  return (
    <>
      <Tile>
        <TileTitle>Por periodos</TileTitle>
        <TableScroll className="mt-4">
          <THead>
            <Th>Periodo</Th>
            <Th align="right">Rentabilidad</Th>
            <Th align="right">Ganancia</Th>
            <Th align="right">{BENCHMARK.name}</Th>
          </THead>
          <tbody>
            {pf.returns.map((r) => (
              <Tr key={r.period}>
                <Td rowHeader>
                  {PERIOD_LABELS[r.period]}
                  {r.sinceInception && r.period !== "TOTAL" && (
                    <span className="text-muted block text-xs font-normal sm:ml-2 sm:inline">desde el inicio</span>
                  )}
                </Td>
                <Td align="right" className={clsx("font-semibold", trendClass(r.returnPct))}>
                  {pct(r.returnPct)}
                </Td>
                <Td align="right" className="text-muted">
                  {eur(r.pnlEur, true)}
                </Td>
                <Td align="right" className={clsx(trendClass(bench.get(r.period)))}>
                  {pct(bench.get(r.period) ?? null)}
                </Td>
              </Tr>
            ))}
            <Tr>
              <Td rowHeader>
                Anualizada
                <span className="text-muted block text-xs font-normal sm:ml-2 sm:inline">
                  {annualized == null ? "con más de un año" : "media por año"}
                </span>
              </Td>
              <Td align="right" className={clsx("font-semibold", trendClass(annualized))}>
                {pct(annualized)}
              </Td>
              <Td />
              <Td />
            </Tr>
          </tbody>
        </TableScroll>
        <p className="text-muted mt-3 text-xs">
          Rentabilidad ponderada por tiempo: no la cambian las aportaciones ni las retiradas. {BENCHMARK.name}: ETF
          iShares Core MSCI World en euros ({BENCHMARK.symbol}), solo variación de precio.
        </p>
      </Tile>

      <Tile>
        <TileTitle>Tus fondos: rentabilidad y riesgo</TileTitle>
        <p className="text-muted mt-1 text-sm">
          Con el histórico de cada fondo, no con tus compras. Rentabilidad media por año, volatilidad anual y la mayor
          caída desde un máximo.
        </p>
        <Suspense fallback={<p className="text-muted mt-4 text-sm">Calculando con el histórico de cada fondo…</p>}>
          <FundsRisk />
        </Suspense>
      </Tile>

      <Tile>
        <TileTitle>Por meses</TileTitle>
        <div className="mt-4">
          <MonthlyReturns months={monthlyReturns(pf.series)} />
        </div>
      </Tile>

      <div className="gap-board grid lg:grid-cols-5">
        <Tile className="lg:col-span-3">
          <TileTitle>Por años</TileTitle>
          <TableScroll minWidth={600} className="mt-4">
            <THead>
              <Th>Año</Th>
              <Th align="right">Rentabilidad</Th>
              <Th align="right">Ganancia</Th>
              <Th align="right">Aportado</Th>
              <Th align="right">Plusvalías realizadas</Th>
              <Th align="right">Dividendos</Th>
            </THead>
            <tbody>
              {years.map((y) => (
                <Tr key={y.year}>
                  <Td rowHeader>{y.year}</Td>
                  <Td align="right" className={clsx("font-semibold", trendClass(y.returnPct))}>
                    {pct(y.returnPct)}
                  </Td>
                  <Td align="right">{eur(y.pnlEur, true)}</Td>
                  <Td align="right" className="text-muted">
                    {eur(y.contributedEur, true)}
                  </Td>
                  <Td align="right" className={clsx(trendClass(y.realizedEur))}>
                    {eur(y.realizedEur, true)}
                  </Td>
                  <Td align="right" className="text-muted">
                    {eur(y.dividendsEur)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableScroll>
          <p className="text-muted mt-3 text-xs">
            Plusvalías realizadas con FIFO (como Hacienda). Los traspasos entre fondos cuentan aquí como venta, aunque
            fiscalmente no tributan.
          </p>
        </Tile>
        <Tile className="lg:col-span-2">
          <TileTitle>Ganancia o pérdida diaria</TileTitle>
          <p className="text-muted mt-1 text-sm">Últimos 30 días con movimiento</p>
          <div className="mt-5">
            <DailyPnlChart points={recentDailyPnl(pf.series)} />
          </div>
        </Tile>
      </div>
    </>
  );
}
