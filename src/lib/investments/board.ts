// Datos que la lista de posiciones y la página de cada una reciben del servidor (serializables).
import type { AssetKind } from "./types";

export interface BoardOperation {
  id: string;
  type: "buy" | "sell" | "dividend" | "fee";
  date: string;
  quantity: number;
  price: number | null;
  /** Efectivo en euros con signo: + sale dinero (compra, comisión), − entra (venta, dividendo). */
  cashEur: number;
  isSplit: boolean;
  source: string;
  notes: string | null;
}

export interface BoardAsset {
  id: string;
  name: string;
  isin: string | null;
  kind: AssetKind;
  currency: string;
  priceSource: string;
  priceSymbol: string | null;
  /** «Yahoo Finance · VWCE.DE · EUR · precio del 17 nov». */
  priceOrigin: string;
  lastPrice: number | null;
  lastPriceDate: string | null;
  quantity: number;
  costEur: number;
  valueEur: number;
  avgCostEur: number | null;
  dayChangePct: number | null;
  /** B/P del último día con precio, en euros. */
  dayChangeEur: number;
  realizedEur: number;
  dividendsEur: number;
  feesEur: number;
  weight: number;
  open: boolean;
  /** Resultado final (cerradas): realizada + dividendos − comisiones. */
  resultEur: number;
  closedOn: string | null;
  operations: BoardOperation[];
}

export const OPERATION_LABELS: Record<BoardOperation["type"], string> = {
  buy: "Compra",
  sell: "Venta",
  dividend: "Dividendo",
  fee: "Comisión",
};

/** Busca activos por nombre, ISIN o símbolo, sin tildes ni mayúsculas. */
export function matchAsset(asset: Pick<BoardAsset, "name" | "isin" | "priceSymbol">, query: string): boolean {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase();
  const q = norm(query.trim());
  if (!q) return false;
  return [asset.name, asset.isin ?? "", asset.priceSymbol ?? ""].some((v) => norm(v).includes(q));
}

export interface BoardSummary {
  valueEur: number;
  /** B/P del último día con precio; pct sobre el valor del día anterior. */
  day: { eur: number; pct: number | null };
  /** B/P de las posiciones abiertas; pct sobre su coste. */
  open: { eur: number; pct: number | null };
  /** Lo ya vendido (también ventas parciales) más dividendos menos comisiones; pct sobre lo que costó. */
  closed: { eur: number; pct: number | null };
  /** Abiertas + cerradas. */
  total: { eur: number; pct: number | null };
}

const ratio = (a: number, b: number) => (Math.abs(b) > 1e-9 ? a / b : null);

export interface PositionPnl {
  open: { eur: number; pct: number | null };
  closed: { eur: number; pct: number | null };
  total: { eur: number; pct: number | null };
}

/** Lo que se ha comprado en total (sin ajustes de títulos). */
const boughtEur = (a: BoardAsset) =>
  a.operations.reduce((sum, op) => (op.type === "buy" && !op.isSplit ? sum + op.cashEur : sum), 0);

/**
 * B/P de una posición. Abiertas: lo que gana lo que queda. Cerradas: lo vendido más dividendos
 * menos comisiones. Totales: la suma.
 */
export function positionPnl(a: BoardAsset): PositionPnl {
  const bought = boughtEur(a);
  const openEur = a.valueEur - a.costEur;
  const closedEur = a.realizedEur + a.dividendsEur - a.feesEur;
  // Lo que costó lo ya vendido; sin ventas (solo dividendos) no hay porcentaje
  const soldCost = bought - a.costEur;
  return {
    open: { eur: openEur, pct: ratio(openEur, a.costEur) },
    closed: { eur: closedEur, pct: soldCost > 0.005 ? closedEur / soldCost : null },
    total: { eur: openEur + closedEur, pct: ratio(openEur + closedEur, bought) },
  };
}

/** Cifras de la cabecera de Posiciones: valor de mercado y B/P diario, abiertas, cerradas y totales. */
export function boardSummary(assets: BoardAsset[]): BoardSummary {
  let valueEur = 0;
  let dayEur = 0;
  let dayBase = 0;
  let costEur = 0;
  let closedEur = 0;
  let bought = 0;
  for (const a of assets) {
    if (a.open) {
      valueEur += a.valueEur;
      costEur += a.costEur;
      if (a.dayChangePct != null) {
        dayEur += a.dayChangeEur;
        dayBase += a.valueEur - a.dayChangeEur;
      }
    }
    closedEur += positionPnl(a).closed.eur;
    bought += boughtEur(a);
  }
  const openEur = valueEur - costEur;
  const soldCost = bought - costEur;
  return {
    valueEur,
    day: { eur: dayEur, pct: ratio(dayEur, dayBase) },
    open: { eur: openEur, pct: ratio(openEur, costEur) },
    closed: { eur: closedEur, pct: soldCost > 0.005 ? closedEur / soldCost : null },
    total: { eur: openEur + closedEur, pct: ratio(openEur + closedEur, bought) },
  };
}

/** Cuánto ha cambiado el precio en la última sesión, en la moneda del activo. */
export const dayPriceChange = (a: Pick<BoardAsset, "lastPrice" | "dayChangePct">): number | null =>
  a.lastPrice == null || a.dayChangePct == null ? null : a.lastPrice - a.lastPrice / (1 + a.dayChangePct);

/** Por qué se ordena la lista de posiciones. «pnl» sigue el interruptor Diario/Abiertas. */
export type BoardSortKey = "pnl" | "pnlPct" | "value" | "name" | "closedOn";

/** B/P de una posición: del día o desde la compra (abiertas) y resultado final (cerradas). */
export function assetPnl(a: BoardAsset, mode: "day" | "open"): { eur: number | null; pct: number | null } {
  if (!a.open) return { eur: a.resultEur, pct: null };
  if (mode === "day")
    return a.dayChangePct == null ? { eur: null, pct: null } : { eur: a.dayChangeEur, pct: a.dayChangePct };
  const gain = a.valueEur - a.costEur;
  return { eur: gain, pct: a.costEur ? gain / a.costEur : null };
}

/** Ordena posiciones; las que no tienen el dato (p. ej. sin precio de ayer) van siempre al final. */
export function sortBoard(
  assets: BoardAsset[],
  key: BoardSortKey,
  dir: "asc" | "desc",
  mode: "day" | "open",
): BoardAsset[] {
  const pick = (a: BoardAsset): number | string | null => {
    switch (key) {
      case "pnl":
        return assetPnl(a, mode).eur;
      case "pnlPct":
        return assetPnl(a, mode).pct;
      case "value":
        return a.valueEur;
      case "name":
        return a.name.toLocaleLowerCase("es");
      case "closedOn":
        return a.closedOn;
    }
  };
  const sign = dir === "asc" ? 1 : -1;
  return assets
    .map((a) => ({ a, v: pick(a) }))
    .sort((x, y) => {
      if (x.v == null || y.v == null) return x.v == null ? (y.v == null ? 0 : 1) : -1;
      const c = typeof x.v === "string" ? x.v.localeCompare(String(y.v), "es") : x.v - (y.v as number);
      return c * sign;
    })
    .map((x) => x.a);
}
