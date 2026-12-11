// Datos que la lista de posiciones y su panel reciben del servidor (serializables).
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
  /** Ganancia o pérdida del último día con precio, en euros. */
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
  /** Resultado de las posiciones cerradas; pct sobre lo que se compró. */
  closed: { eur: number; pct: number | null };
  /** Abiertas + cerradas. */
  total: { eur: number; pct: number | null };
}

const ratio = (a: number, b: number) => (Math.abs(b) > 1e-9 ? a / b : null);

/** Cifras de la cabecera de Posiciones: valor de mercado y B/P diario, abierto, cerrado y total. */
export function boardSummary(assets: BoardAsset[]): BoardSummary {
  let valueEur = 0;
  let dayEur = 0;
  let dayBase = 0;
  let costEur = 0;
  let closedEur = 0;
  let closedBought = 0;
  for (const a of assets) {
    if (a.open) {
      valueEur += a.valueEur;
      costEur += a.costEur;
      if (a.dayChangePct != null) {
        dayEur += a.dayChangeEur;
        dayBase += a.valueEur - a.dayChangeEur;
      }
    } else if (a.operations.length > 0) {
      closedEur += a.resultEur;
      for (const op of a.operations) if (op.type === "buy" && !op.isSplit) closedBought += op.cashEur;
    }
  }
  const openEur = valueEur - costEur;
  return {
    valueEur,
    day: { eur: dayEur, pct: ratio(dayEur, dayBase) },
    open: { eur: openEur, pct: ratio(openEur, costEur) },
    closed: { eur: closedEur, pct: ratio(closedEur, closedBought) },
    total: { eur: openEur + closedEur, pct: ratio(openEur + closedEur, costEur + closedBought) },
  };
}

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
