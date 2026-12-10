// Simulación de una cartera con los precios reales de sus fondos:
// - "unica": todo el dinero entra el primer día según los pesos y no se toca (los pesos derivan).
// - "dca": una aportación fija cada mes, repartida según los pesos, sin vender nunca.

import { periodWindow, statsOf, valueOn, type FundPeriod, type Point, type Stats } from "./metrics";

export type SimMode = "unica" | "dca";

export interface SimInput {
  series: Point[][];
  /** Pesos en fracción; se normalizan para que sumen 1. */
  weights: number[];
  period: FundPeriod;
  today: string;
  mode: SimMode;
  /** Importe inicial (modo única), en euros. */
  amount: number;
  /** Aportación mensual (modo DCA), en euros. */
  monthly: number;
}

export interface SimResult {
  stats: Stats;
  /** El periodo pedido no se cubre entero: empieza más tarde por el fondo más joven. */
  partial: boolean;
  /** Dinero aportado, valor final y ganancia, en euros. */
  invested: number;
  finalValue: number;
  gain: number;
  /** Rentabilidad anual del dinero aportado (TIR); solo tiene sentido en DCA. */
  irr: number | null;
  /** Evolución (semanal) del valor y de lo aportado. */
  curve: { date: string; value: number; invested: number }[];
}

const DAY = 86_400_000;
const START_SLACK_DAYS = 10;

/** Fechas de cotización de todos los fondos dentro del periodo, con la fecha de inicio delante. */
function timeline(series: Point[][], start: string, end: string): string[] {
  const set = new Set<string>();
  for (const s of series) for (const p of s) if (p.date > start && p.date <= end) set.add(p.date);
  return [start, ...[...set].sort()];
}

export function simulate(input: SimInput): SimResult | null {
  const { series, mode, today } = input;
  if (series.length === 0 || series.some((s) => s.length < 3)) return null;
  const total = input.weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (total <= 0) return null;
  const weights = input.weights.map((w) => Math.max(0, w) / total);

  const { start, end, annualize } = periodWindow(input.period, today);
  // El tramo común empieza cuando todos los fondos tienen precio
  const latestFirst = series.reduce((m, s) => (s[0].date > m ? s[0].date : m), series[0][0].date);
  const partial = Date.parse(latestFirst) - Date.parse(start) > START_SLACK_DAYS * DAY;
  const from = partial ? latestFirst : start;
  if (Date.parse(end) - Date.parse(from) < 30 * DAY) return null;

  const dates = timeline(series, from, end);
  if (dates.length < 3) return null;
  const priceAt = (i: number, date: string) => valueOn(series[i], date) ?? series[i][0].value;

  const units = series.map(() => 0);
  let invested = 0;
  const flows: { date: string; amount: number }[] = [];
  const buy = (date: string, money: number) => {
    weights.forEach((w, i) => (units[i] += (money * w) / priceAt(i, date)));
    invested += money;
    flows.push({ date, amount: money });
  };

  const index: Point[] = [];
  const curve: SimResult["curve"] = [];
  let prevValue = 0;
  let level = 1;
  let lastMonth = "";
  let lastWeekPoint = "";
  dates.forEach((date, k) => {
    let contribution = 0;
    if (k === 0) {
      contribution = mode === "unica" ? input.amount : input.monthly;
      lastMonth = date.slice(0, 7);
    } else if (mode === "dca" && date.slice(0, 7) !== lastMonth) {
      contribution = input.monthly;
      lastMonth = date.slice(0, 7);
    }
    if (contribution > 0) buy(date, contribution);
    const value = units.reduce((s, u, i) => s + u * priceAt(i, date), 0);
    // Índice por rentabilidad (sin el efecto de las aportaciones)
    if (k > 0 && prevValue > 0) level *= (value - contribution) / prevValue;
    index.push({ date, value: level });
    prevValue = value;
    if (k === 0 || k === dates.length - 1 || Date.parse(date) - Date.parse(lastWeekPoint) >= 7 * DAY) {
      curve.push({ date, value, invested });
      lastWeekPoint = date;
    }
  });

  if (invested <= 0) return null;
  const stats = statsOf(index, annualize);
  if (!stats) return null;
  const finalValue = prevValue;
  const last = dates.at(-1)!;
  const irr =
    mode === "dca"
      ? xirr([...flows.map((f) => ({ ...f, amount: -f.amount })), { date: last, amount: finalValue }])
      : null;
  return { stats, partial, invested, finalValue, gain: finalValue - invested, irr, curve };
}

/** Tasa anual que hace cero el valor actual de los flujos (bisección, robusta). */
export function xirr(flows: { date: string; amount: number }[]): number | null {
  if (flows.length < 2) return null;
  const t0 = Date.parse(flows[0].date);
  const npv = (rate: number) =>
    flows.reduce((s, f) => s + f.amount / (1 + rate) ** ((Date.parse(f.date) - t0) / DAY / 365.25), 0);
  let lo = -0.99;
  let hi = 10;
  let fLo = npv(lo);
  if (!Number.isFinite(fLo) || fLo * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-7) return mid;
    if (fMid * fLo > 0) {
      lo = mid;
      fLo = fMid;
    } else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Media ponderada de una cifra por fondo (null si falta en alguno con peso). */
export function weightedAverage(values: (number | null | undefined)[], weights: number[]): number | null {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    const w = weights[i] ?? 0;
    if (w <= 0) continue;
    const v = values[i];
    if (v == null) return null;
    sum += v * w;
    total += w;
  }
  return total > 0 ? sum / total : null;
}
