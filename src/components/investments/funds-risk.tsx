import { BENCHMARK, benchmarkCloses } from "@/lib/investments/benchmark";
import { longCloses } from "@/lib/investments/long-history";
import { riskByPeriod } from "@/lib/investments/risk";
import { getPortfolio } from "@/lib/investments/server";
import { FundsRiskTable, type RiskRow } from "./risk";

/** Fondos que tienes ahora, con su propio histórico (no el de tus compras). */
export async function FundsRisk() {
  const pf = await getPortfolio();
  const funds = pf.assets.filter(
    (a) => a.kind === "fund" && (pf.positions.get(a.id)?.quantity ?? 0) > 1e-6 && a.price_symbol,
  );
  if (funds.length === 0) return <p className="text-muted mt-4 text-sm">No tienes fondos con precio automático.</p>;
  const [bench, ...series] = await Promise.all([
    benchmarkCloses(pf.today),
    ...funds.map((f) => longCloses(f.price_symbol!, pf.today)),
  ]);
  const rows: RiskRow[] = [
    {
      id: "benchmark",
      name: `${BENCHMARK.name} (referencia)`,
      metrics: riskByPeriod(bench, pf.today),
      reference: true,
    },
    ...funds.map((f, i) => ({ id: f.id, name: f.name, metrics: riskByPeriod(series[i], pf.today) })),
  ];
  return <FundsRiskTable rows={rows} />;
}
