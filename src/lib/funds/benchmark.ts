import { normalizeTypeText } from "./types";

/**
 * ETF indexados que hacen de índice de referencia para cada tipo de activo. Se dan de alta en tu
 * base la primera vez que se usan (con la nota «Índice de referencia»).
 */
export const BENCHMARK_PROXIES = {
  cash: {
    isin: "LU0290358497",
    name: "Xtrackers II EUR Overnight Rate Swap UCITS ETF 1C",
    category: "Monetarios EUR",
    label: "€STR (liquidez)",
  },
  govShort: {
    isin: "IE00B14X4Q57",
    name: "iShares € Govt Bond 1-3yr UCITS ETF",
    category: "RF Deuda Pública EUR Corto Plazo",
    label: "Deuda pública euro 1-3 años",
  },
  agg: {
    isin: "IE00B3DKXQ41",
    name: "iShares Core € Aggregate Bond UCITS ETF",
    category: "RF Diversificada EUR",
    label: "Renta fija euro agregada",
  },
  govLong: {
    isin: "IE00B1FZS913",
    name: "iShares € Govt Bond 15-30yr UCITS ETF",
    category: "RF Deuda Pública EUR Largo Plazo",
    label: "Deuda pública euro 15-30 años",
  },
  world: {
    isin: "IE00B4L5Y983",
    name: "iShares Core MSCI World UCITS ETF",
    category: "RV Global Cap. Grande Blend",
    label: "MSCI World",
  },
  small: {
    isin: "IE00BF4RFH31",
    name: "iShares MSCI World Small Cap UCITS ETF",
    category: "RV Global Small/Mid Cap",
    label: "MSCI World Small Cap",
  },
  em: {
    isin: "IE00BKM4GZ66",
    name: "iShares Core MSCI EM IMI UCITS ETF",
    category: "RV Global Emergentes",
    label: "MSCI Emerging Markets IMI",
  },
  gold: {
    isin: "IE00B579F325",
    name: "Invesco Physical Gold ETC",
    category: "Materias Primas - Metales Preciosos",
    label: "Oro",
  },
} as const;

export type ProxyKey = keyof typeof BENCHMARK_PROXIES;

export interface BenchmarkInput {
  weightBp: number;
  name: string;
  category: string | null;
  typeName: string;
  subtypeName: string | null;
}

/** Índice (o mezcla de índices, para los mixtos) que corresponde a un fondo. */
export function proxyFor(f: Omit<BenchmarkInput, "weightBp">): [ProxyKey, number][] {
  const type = normalizeTypeText(`${f.typeName} ${f.subtypeName ?? ""}`);
  const text = normalizeTypeText(`${f.name} ${f.category ?? ""}`);
  const all = `${type} ${text}`;
  if (/materia prima|commodit|metal|\boro\b|gold/.test(all)) return [["gold", 1]];
  if (/monetari|money market|liquidez/.test(all)) return [["cash", 1]];
  if (/mixto|allocation|mixed/.test(type) || /mixto|allocation/.test(text)) {
    const rv = /conservador|defensiv|cautious/.test(all)
      ? 0.25
      : /flexible|agresiv|aggressive|dinamic/.test(all)
        ? 0.75
        : 0.5;
    return [
      ["world", rv],
      ["agg", 1 - rv],
    ];
  }
  if (/alternativ/.test(type)) return [["cash", 1]];
  if (/renta fija|bono|bond|deuda/.test(type) || /^ ?renta fija|bond/.test(text)) {
    if (/ultra corto|corto|short|1 3/.test(all)) return [["govShort", 1]];
    if (/largo|long duration|long term|15 30|10 15|20 \+?y/.test(all)) return [["govLong", 1]];
    return [["agg", 1]];
  }
  if (/emergente|emerging/.test(all)) return [["em", 1]];
  if (/small|smaller|pequena|mid cap|micro/.test(all)) return [["small", 1]];
  return [["world", 1]];
}

/**
 * Benchmark propuesto para una cartera: el índice de cada fondo con su mismo peso, sumando los
 * que coinciden. P. ej. 75 % RV indexada + 25 % RF corto → 75 % MSCI World + 25 % deuda 1-3 años.
 */
export function proposeBenchmark(items: BenchmarkInput[]): { key: ProxyKey; weightBp: number }[] {
  const total = items.reduce((s, i) => s + Math.max(0, i.weightBp), 0);
  if (total <= 0) return [];
  const acc = new Map<ProxyKey, number>();
  for (const it of items) {
    if (it.weightBp <= 0) continue;
    for (const [key, share] of proxyFor(it)) acc.set(key, (acc.get(key) ?? 0) + (it.weightBp / total) * share);
  }
  // A puntos básicos que sumen exactamente 10 000
  const list = [...acc.entries()]
    .map(([key, w]) => ({ key, weightBp: Math.round(w * 10_000) }))
    .filter((x) => x.weightBp > 0)
    .sort((a, b) => b.weightBp - a.weightBp);
  const diff = 10_000 - list.reduce((s, x) => s + x.weightBp, 0);
  if (list.length && diff) list[0].weightBp += diff;
  return list;
}
