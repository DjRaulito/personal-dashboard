// Correlación entre los fondos de una cartera, con rentabilidades mensuales en euros (el mismo
// método que los informes de cartera habituales: 36 meses completos).

import type { Point } from "./metrics";

export const CORR_WINDOWS = [12, 36, 60] as const;
export type CorrWindow = (typeof CORR_WINDOWS)[number];

/**
 * Meses que hacen falta para dar el dato: casi todo el plazo (el 10 % de margen es por fuentes de
 * precios que empiezan algo más tarde). Un fondo más nuevo se queda vacío, como en los informes.
 */
export const minMonths = (window: CorrWindow) => Math.ceil(window * 0.9);

export const windowLabel = (window: CorrWindow) => (window === 12 ? "12 meses" : `${window / 12} años`);

const monthIndex = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;

/** Rentabilidad de cada mes completo (índice de mes → rentabilidad). El mes en curso no cuenta. */
export function monthlyReturns(points: Point[], today: string): Map<number, number> {
  const current = monthIndex(today);
  const closes = new Map<number, number>();
  for (const p of points) {
    const m = monthIndex(p.date);
    if (m < current && Number.isFinite(p.value) && p.value > 0) closes.set(m, p.value);
  }
  const out = new Map<number, number>();
  for (const [m, v] of closes) {
    const prev = closes.get(m - 1);
    if (prev) out.set(m, v / prev - 1);
  }
  return out;
}

function pearson(x: number[], y: number[]): number | null {
  const n = x.length;
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let xy = 0;
  let xx = 0;
  let yy = 0;
  for (let i = 0; i < n; i++) {
    xy += (x[i] - mx) * (y[i] - my);
    xx += (x[i] - mx) ** 2;
    yy += (y[i] - my) ** 2;
  }
  const den = Math.sqrt(xx * yy);
  return den > 1e-12 ? Math.max(-1, Math.min(1, xy / den)) : null;
}

export interface CorrCell {
  /** De −1 a 1; null si uno de los dos fondos no cubre el plazo. */
  value: number | null;
  /** Meses en común usados. */
  months: number;
}

export interface CorrelationResult {
  /** Triángulo inferior: cells[i][j] con j ≤ i. */
  cells: CorrCell[][];
  window: CorrWindow;
  /** Media de los pares ponderada por el peso de los dos fondos (null si no hay ninguno). */
  average: number | null;
  highest: { i: number; j: number; value: number } | null;
  lowest: { i: number; j: number; value: number } | null;
  /** Fondos (por posición) que no cubren el plazo: su fila y su columna van vacías. */
  uncovered: number[];
}

export function correlationMatrix(
  series: Point[][],
  weights: number[],
  today: string,
  window: CorrWindow,
): CorrelationResult {
  const last = monthIndex(today) - 1;
  const rets = series.map((s) => monthlyReturns(s, today));
  let sum = 0;
  let total = 0;
  let highest: CorrelationResult["highest"] = null;
  let lowest: CorrelationResult["lowest"] = null;
  const cells = rets.map((a, i) =>
    rets.slice(0, i + 1).map((b, j): CorrCell => {
      const x: number[] = [];
      const y: number[] = [];
      for (let m = last - window + 1; m <= last; m++) {
        const p = a.get(m);
        const q = b.get(m);
        if (p != null && q != null) {
          x.push(p);
          y.push(q);
        }
      }
      const value = x.length >= minMonths(window) ? (i === j ? 1 : pearson(x, y)) : null;
      const cell = { value, months: x.length };
      if (value != null && i !== j) {
        const w = (weights[i] ?? 0) * (weights[j] ?? 0);
        sum += value * w;
        total += w;
        if (!highest || value > highest.value) highest = { i, j, value };
        if (!lowest || value < lowest.value) lowest = { i, j, value };
      }
      return cell;
    }),
  );
  const uncovered = cells.flatMap((row, i) => (row[i].value == null ? [i] : []));
  return { cells, window, average: total > 0 ? sum / total : null, highest, lowest, uncovered };
}

/** Tramos de color, de más a menos correlación. */
export const CORR_BUCKETS = [
  { min: 0.6, label: "De 1 a 0,6" },
  { min: 0.2, label: "De 0,6 a 0,2" },
  { min: -0.2, label: "De 0,2 a -0,2" },
  { min: -0.6, label: "De -0,2 a -0,6" },
  { min: -1, label: "De -0,6 a -1" },
] as const;

export const corrBucket = (v: number) => {
  const i = CORR_BUCKETS.findIndex((b) => v >= b.min);
  return i === -1 ? CORR_BUCKETS.length - 1 : i;
};

/** Pesos en puntos básicos que suman justo 10.000 (el redondeo va al mayor). */
export function toBasisPoints(values: number[]): number[] {
  const total = values.reduce((s, v) => s + v, 0);
  if (total <= 0) return values.map(() => 0);
  const bps = values.map((v) => Math.round((v / total) * 10_000));
  const diff = 10_000 - bps.reduce((s, v) => s + v, 0);
  if (bps.length) bps[bps.indexOf(Math.max(...bps))] += diff;
  return bps;
}
