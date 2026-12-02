import { periodStart, valueAt } from "./engine";

// ---------------------------------------------------------------------------
// Rentabilidad y riesgo de un activo a partir de su histórico de precios
// (no de la cartera): rentabilidad anualizada, volatilidad y máxima caída.
// ---------------------------------------------------------------------------

export const RISK_PERIODS = ["1A", "3A", "5A"] as const;
export type RiskPeriod = (typeof RISK_PERIODS)[number];

export const RISK_LABELS: Record<RiskPeriod, string> = { "1A": "1 año", "3A": "3 años", "5A": "5 años" };

export interface RiskMetrics {
  /** Rentabilidad media por año (anualizada). */
  annualReturn: number;
  /** Desviación de los rendimientos, anualizada. */
  volatility: number;
  /** Mayor caída desde un máximo (negativa o 0). */
  maxDrawdown: number;
  peakDate: string | null;
  troughDate: string | null;
}

const DAY = 86_400_000;
/** Margen para dar por cubierto el periodo (festivos, fondos que publican con retraso). */
const START_SLACK_DAYS = 10;

/** Métricas del periodo; null si el histórico no cubre el periodo entero. */
export function riskMetrics(
  points: { date: string; value: number }[],
  period: RiskPeriod,
  today: string,
): RiskMetrics | null {
  const clean = points.filter((p) => Number.isFinite(p.value) && p.value > 0);
  if (clean.length < 3) return null;
  const start = periodStart(period, today)!;
  if (Date.parse(clean[0].date) - Date.parse(start) > START_SLACK_DAYS * DAY) return null;

  // Punto de partida: el último cierre en o antes del inicio
  const base = valueAt(clean, start)!;
  const window = [{ date: start, value: base }, ...clean.filter((p) => p.date > start)];
  if (window.length < 3) return null;
  const last = window.at(-1)!;
  const years = (Date.parse(last.date) - Date.parse(start)) / DAY / 365.25;
  if (years <= 0) return null;

  const annualReturn = (last.value / base) ** (1 / years) - 1;

  // Volatilidad: rendimientos entre cierres seguidos, escalada a un año según la frecuencia real
  const rets: number[] = [];
  for (let i = 1; i < window.length; i++) rets.push(window[i].value / window[i - 1].value - 1);
  const mean = rets.reduce((s, r) => s + r, 0) / rets.length;
  const variance = rets.reduce((s, r) => s + (r - mean) ** 2, 0) / Math.max(1, rets.length - 1);
  const perYear = rets.length / years;
  const volatility = Math.sqrt(variance * perYear);

  // Máxima caída: peor bajada desde el máximo anterior
  let peak = window[0];
  let maxDrawdown = 0;
  let peakDate: string | null = null;
  let troughDate: string | null = null;
  for (const p of window) {
    if (p.value > peak.value) peak = p;
    const dd = p.value / peak.value - 1;
    if (dd < maxDrawdown) {
      maxDrawdown = dd;
      peakDate = peak.date;
      troughDate = p.date;
    }
  }

  return { annualReturn, volatility, maxDrawdown, peakDate, troughDate };
}

export type RiskByPeriod = Record<RiskPeriod, RiskMetrics | null>;

export function riskByPeriod(points: { date: string; value: number }[], today: string): RiskByPeriod {
  return {
    "1A": riskMetrics(points, "1A", today),
    "3A": riskMetrics(points, "3A", today),
    "5A": riskMetrics(points, "5A", today),
  };
}
