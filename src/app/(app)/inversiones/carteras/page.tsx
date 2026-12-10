import type { Metadata } from "next";
import { FundBuilder } from "@/components/funds/builder";
import { pct } from "@/components/funds/format";
import { BENCHMARK, benchmarkCloses } from "@/lib/investments/benchmark";
import { getPortfolio } from "@/lib/investments/server";
import { addDays } from "@/lib/funds/metrics";
import { fundsToday, loadCatalog, loadPortfolios, loadTypes, pendingFundsCount } from "@/lib/funds/server";
import { typeTree } from "@/lib/funds/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Creador de carteras · Inversiones" };
// Las acciones de esta página descargan precios por tandas
export const maxDuration = 60;

/** Caída del MSCI World desde su máximo a partir de la cual se avisa (tu regla de recomprar). */
const CRASH_ALERT = -0.1;

export default async function PortfolioBuilderPage({ searchParams }: { searchParams: Promise<{ cartera?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const today = fundsToday();
  const [types, funds, portfolios, pending, benchAll, pf] = await Promise.all([
    loadTypes(supabase),
    loadCatalog(supabase),
    loadPortfolios(supabase),
    pendingFundsCount(supabase),
    benchmarkCloses(today),
    getPortfolio().catch(() => null),
  ]);
  const benchmark = benchAll.filter((p) => p.date >= addDays(today, -5 * 366 - 30));

  // Caída actual del MSCI World desde su máximo de los últimos 5 años
  const peak = benchmark.reduce((m, p) => (p.value > m.value ? p : m), benchmark[0] ?? { date: "", value: 0 });
  const last = benchmark.at(-1);
  const drawdown = last && peak.value > 0 ? last.value / peak.value - 1 : 0;

  const holdings =
    pf?.assets
      .map((a) => ({ isin: a.isin, name: a.name, valueEur: pf.positions.get(a.id)?.valueEur ?? 0 }))
      .filter((h) => h.valueEur > 0.5) ?? [];

  return (
    <>
      {drawdown <= CRASH_ALERT && (
        <p
          role="status"
          className="bg-surface rounded-tile border-attention/50 text-attention border px-5 py-4 text-sm"
        >
          ! El {BENCHMARK.name} está un {pct(-drawdown, false)} por debajo de su máximo. Según tu regla, es momento de
          usar parte de los monetarios para comprar renta variable.
        </p>
      )}
      <FundBuilder
        today={today}
        tree={typeTree(types)}
        funds={funds}
        portfolios={portfolios}
        initialPortfolioId={sp.cartera ?? portfolios[0]?.id ?? null}
        pending={pending}
        benchmark={benchmark}
        holdings={holdings}
      />
    </>
  );
}
