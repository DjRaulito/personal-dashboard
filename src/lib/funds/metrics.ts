// Rentabilidad, volatilidad y máxima caída de un fondo (o de una cartera simulada) por periodos.

export interface Point {
  date: string;
  value: number;
}

export const FUND_PERIODS = ["YTD", "12M", "1A", "3A", "5A"] as const;
export type FundPeriod = (typeof FUND_PERIODS)[number];

export const FUND_PERIOD_LABELS: Record<FundPeriod, string> = {
  YTD: "YTD",
  "12M": "12M",
  "1A": "1A",
  "3A": "3A",
  "5A": "5A",
};

export interface PeriodWindow {
  start: string;
  end: string;
  /** Rentabilidad media anual (3A, 5A) o total del periodo (YTD, 12M, 1A). */
  annualize: boolean;
}

const DAY = 86_400_000;
/** Margen para dar por cubierto el inicio (festivos, fondos que publican con retraso). */
const START_SLACK_DAYS = 10;
/** Un fondo cuyo último precio sea más antiguo no se da por actualizado. */
const END_SLACK_DAYS = 15;

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function yearsBack(today: string, years: number): string {
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y - years, m - 1, d)).toISOString().slice(0, 10);
}

/** Fechas de cada periodo. 1A es el último año natural completo (p. ej. 2025 durante 2026). */
export function periodWindow(period: FundPeriod, today: string): PeriodWindow {
  const year = Number(today.slice(0, 4));
  switch (period) {
    case "YTD":
      return { start: `${year - 1}-12-31`, end: today, annualize: false };
    case "12M":
      return { start: yearsBack(today, 1), end: today, annualize: false };
    case "1A":
      return { start: `${year - 2}-12-31`, end: `${year - 1}-12-31`, annualize: false };
    case "3A":
      return { start: yearsBack(today, 3), end: today, annualize: true };
    case "5A":
      return { start: yearsBack(today, 5), end: today, annualize: true };
  }
}

/** Texto que explica el periodo, para el selector. */
export function periodHint(period: FundPeriod, today: string): string {
  const year = Number(today.slice(0, 4));
  switch (period) {
    case "YTD":
      return `Desde el 1 de enero de ${year}`;
    case "12M":
      return "Últimos 12 meses";
    case "1A":
      return `Año ${year - 1} completo`;
    case "3A":
      return "Últimos 3 años (media anual)";
    case "5A":
      return "Últimos 5 años (media anual)";
  }
}

export interface Stats {
  /** Rentabilidad: media anual si el periodo se anualiza, si no la del periodo. */
  ret: number;
  /** Desviación de los rendimientos, anualizada. */
  vol: number;
  /** Mayor caída desde un máximo (negativa o 0). */
  maxDrawdown: number;
  peakDate: string | null;
  troughDate: string | null;
  /** Rentabilidad anual entre volatilidad (null en periodos de menos de ~1 año). */
  ratio: number | null;
  from: string;
  to: string;
}

/** Valor del último punto en o antes de la fecha (null si no hay ninguno antes). */
export function valueOn(points: Point[], date: string): number | null {
  let lo = 0;
  let hi = points.length - 1;
  if (hi < 0 || points[0].date > date) return null;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid].date <= date) lo = mid;
    else hi = mid - 1;
  }
  return points[lo].value;
}

/** Estadísticas de una serie ya recortada al periodo (el primer punto es la base). */
export function statsOf(window: Point[], annualize: boolean): Stats | null {
  if (window.length < 3) return null;
  const first = window[0];
  const last = window.at(-1)!;
  const years = (Date.parse(last.date) - Date.parse(first.date)) / DAY / 365.25;
  if (years <= 0 || first.value <= 0) return null;
  const total = last.value / first.value - 1;
  const ret = annualize ? (1 + total) ** (1 / years) - 1 : total;

  const rets: number[] = [];
  for (let i = 1; i < window.length; i++) rets.push(window[i].value / window[i - 1].value - 1);
  const mean = rets.reduce((s, r) => s + r, 0) / rets.length;
  const variance = rets.reduce((s, r) => s + (r - mean) ** 2, 0) / Math.max(1, rets.length - 1);
  const vol = Math.sqrt(variance * (rets.length / years));

  let peak = first;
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
  const yearlyRet = annualize ? ret : years >= 0.9 ? (1 + total) ** (1 / years) - 1 : null;
  const ratio = yearlyRet != null && vol > 1e-9 ? yearlyRet / vol : null;
  return { ret, vol, maxDrawdown, peakDate, troughDate, ratio, from: first.date, to: last.date };
}

/** Métricas de un periodo; null si el histórico no lo cubre entero. */
export function periodStats(points: Point[], period: FundPeriod, today: string): Stats | null {
  const clean = points.filter((p) => Number.isFinite(p.value) && p.value > 0);
  if (clean.length < 3) return null;
  const { start, end, annualize } = periodWindow(period, today);
  if (Date.parse(clean[0].date) - Date.parse(start) > START_SLACK_DAYS * DAY) return null;
  const inside = clean.filter((p) => p.date > start && p.date <= end);
  if (inside.length < 2) return null;
  if (Date.parse(end) - Date.parse(inside.at(-1)!.date) > END_SLACK_DAYS * DAY) return null;
  const base = valueOn(clean, start) ?? clean[0].value;
  return statsOf([{ date: start, value: base }, ...inside], annualize);
}

export type MetricsByPeriod = Partial<Record<FundPeriod, Stats | null>>;

export function allPeriodStats(points: Point[], today: string): MetricsByPeriod {
  return Object.fromEntries(FUND_PERIODS.map((p) => [p, periodStats(points, p, today)])) as MetricsByPeriod;
}

// ---------------------------------------------------------------------------
// Histórico compacto para guardar en la BD: { s: inicio, o: [días desde s], v: [valores] }
// ---------------------------------------------------------------------------

export interface PackedHistory {
  s: string;
  o: number[];
  v: number[];
}

export function packHistory(points: Point[]): PackedHistory | null {
  if (points.length === 0) return null;
  const s = points[0].date;
  const base = Date.parse(`${s}T00:00:00Z`);
  return {
    s,
    o: points.map((p) => Math.round((Date.parse(`${p.date}T00:00:00Z`) - base) / DAY)),
    // 6 cifras significativas bastan para rentabilidades y ocupan la mitad
    v: points.map((p) => Number(p.value.toPrecision(6))),
  };
}

export function unpackHistory(packed: unknown): Point[] {
  if (!packed || typeof packed !== "object") return [];
  const { s, o, v } = packed as Partial<PackedHistory>;
  if (typeof s !== "string" || !Array.isArray(o) || !Array.isArray(v) || o.length !== v.length) return [];
  return o.map((days, i) => ({ date: addDays(s, days), value: v[i] }));
}
