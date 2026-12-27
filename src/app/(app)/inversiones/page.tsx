import type { Metadata } from "next";
import Link from "next/link";
import { clsx } from "clsx";
import { ValueChart } from "@/components/investments/charts";
import { Board, Row, Rows, Scoreboard } from "@/components/scoreboard";
import { PriceRefresher } from "@/components/investments/price-refresher";
import { WeightsList } from "@/components/investments/weights";
import { buttonClass, EmptyState, Tile, TileTitle } from "@/components/ui";
import { BENCHMARK, benchmarkCloses } from "@/lib/investments/benchmark";
import { benchmarkReturnsFrom } from "@/lib/investments/history";
import { getPortfolio } from "@/lib/investments/server";
import { CHART_RANGES, chartPoints, parseRange, positionRows, RANGE_LABELS } from "@/lib/investments/view";
import { formatCents } from "@/lib/finance/money";
import { trendClass } from "@/lib/trend";

export const metadata: Metadata = { title: "Inversiones" };

const eur = (v: number, signed = false) => formatCents(Math.round(v * 100), "EUR", { signed });
const pct = (v: number | null) =>
  v == null
    ? "—"
    : `${v > 0 ? "+" : ""}${(v * 100).toLocaleString("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}\u00a0%`;

/** Resumen: valor y su evolución, plusvalía, ganancia total, rentabilidad del año y pesos de toda la cartera. */
export default async function InvestmentsSummaryPage({ searchParams }: { searchParams: Promise<{ rango?: string }> }) {
  const range = parseRange((await searchParams).rango);
  const pf = await getPortfolio();

  if (pf.operations.length === 0) {
    return (
      <Tile>
        <EmptyState>Aún no hay inversiones. Apunta tu primera compra o importa tu cartera.</EmptyState>
        <div className="flex justify-center gap-2">
          <Link href="/inversiones/posiciones" className={buttonClass.primary}>
            Nueva compra
          </Link>
          <Link href="/inversiones/importar" className={buttonClass.secondary}>
            Importar cartera
          </Link>
        </div>
      </Tile>
    );
  }

  const rows = positionRows(pf.input, pf.positions, pf.assets);
  const value = rows.reduce((s, r) => s + r.valueEur, 0);
  const cost = rows.reduce((s, r) => s + r.costEur, 0);
  const all = [...pf.positions.values()];
  const realized = all.reduce((s, p) => s + p.realizedEur, 0);
  const dividends = all.reduce((s, p) => s + p.dividendsEur - p.feesEur, 0);
  const ret = (p: string) => pf.returns.find((r) => r.period === p)!;
  const today = ret("1D");
  const total = ret("TOTAL");
  const ytd = ret("YTD");
  const open = value - cost;
  const benchYtd = benchmarkReturnsFrom(await benchmarkCloses(pf.today), ["YTD"], pf.today, null).get("YTD") ?? null;

  return (
    <>
      <Board
        aside={
          <Scoreboard
            label="Valor de la cartera"
            value={eur(value)}
            note={
              <span className={clsx("font-semibold", trendClass(today.pnlEur))}>
                {eur(today.pnlEur, true)} ({pct(today.returnPct)}) hoy
              </span>
            }
          >
            <Rows className="border-border mt-3 border-t" label="Resultados">
              <Row
                href="/inversiones/posiciones"
                label="Plusvalía abierta"
                hint={cost > 0 ? `Sobre ${eur(cost)} invertidos` : undefined}
                value={eur(open, true)}
                tone={trendClass(open)}
                note={cost > 0 ? pct(open / cost) : undefined}
              />
              <Row
                label="Ganancia total"
                hint={`Vendidas ${eur(realized, true)} · Dividendos ${eur(dividends)}`}
                value={eur(total.pnlEur, true)}
                tone={trendClass(total.pnlEur)}
              />
              <Row
                href="/inversiones/rentabilidad"
                label="Este año"
                hint={benchYtd != null ? `${BENCHMARK.name} ${pct(benchYtd)}` : undefined}
                value={pct(ytd.returnPct)}
                tone={trendClass(ytd.returnPct)}
                note={eur(ytd.pnlEur, true)}
              />
            </Rows>
            <div className="mt-3">
              <PriceRefresher stale={!pf.lastPriceDate || pf.lastPriceDate < pf.today} />
            </div>
          </Scoreboard>
        }
      >
        <Tile>
          <div className="mb-4">
            <TileTitle>Evolución</TileTitle>
          </div>
          <div>
            <ValueChart points={chartPoints(pf.series, range, pf.today)} />
          </div>
          <nav aria-label="Rango del gráfico" className="mt-3 flex flex-wrap gap-1">
            {CHART_RANGES.map((r) => (
              <Link
                key={r}
                href={r === "YTD" ? "/inversiones" : `/inversiones?rango=${r}`}
                aria-current={r === range ? "page" : undefined}
                scroll={false}
                className={clsx(
                  "inline-flex items-center rounded-full px-3 py-1 text-xs font-medium transition-[background-color,transform] duration-150 active:scale-95 pointer-coarse:min-h-10",
                  r === range ? "bg-selected text-on-selected" : "text-muted hover:text-text",
                )}
              >
                {RANGE_LABELS[r]}
              </Link>
            ))}
          </nav>
        </Tile>

        <Tile>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <TileTitle>Pesos de toda la cartera</TileTitle>
            <span className="text-muted text-sm">{rows.length} posiciones abiertas</span>
          </div>
          <div className="mt-5">
            <WeightsList rows={rows} />
          </div>
        </Tile>
      </Board>
    </>
  );
}
