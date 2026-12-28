import "server-only";
import { dayKey } from "@/lib/datetime";
import { fetchFxSeries } from "@/lib/investments/fx";
import {
  morningstarDailyCloses,
  morningstarDetails,
  morningstarSearch,
  MS_PREFIX,
} from "@/lib/investments/morningstar";
import { yahooDailyCloses, yahooSearch } from "@/lib/investments/yahoo";
import type { Json } from "@/lib/supabase/database.types";
import type { createClient } from "@/lib/supabase/server";
import {
  addDays,
  allPeriodStats,
  packHistory,
  unpackHistory,
  valueOn,
  type FundPeriod,
  type MetricsByPeriod,
  type Point,
} from "./metrics";
import type { SimMode } from "./simulate";
import { DEFAULT_TYPES, looksDistributing, TYPE_COLORS, type FundType, type TypeColor } from "./types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export interface CatalogFund {
  id: string;
  isin: string;
  name: string;
  typeId: string;
  subtypeId: string | null;
  currency: string | null;
  category: string | null;
  ter: number | null;
  distributing: boolean;
  favorite: boolean;
  note: string;
  status: "pendiente" | "ok" | "no_encontrado" | "error";
  statusDetail: string;
  historyStart: string | null;
  historyEnd: string | null;
  metrics: MetricsByPeriod;
  refreshedAt: string | null;
  source: "morningstar" | "yahoo" | null;
}

export interface SavedPortfolio {
  id: string;
  name: string;
  mode: SimMode;
  amountCents: number;
  monthlyCents: number;
  period: FundPeriod;
  items: { fundId: string; weightBp: number }[];
  /** Benchmark propio (vacío = MSCI World). */
  benchmark: { fundId: string; weightBp: number }[];
  updatedAt: string;
}

/** Los fondos se vuelven a descargar si su último refresco tiene más de estas horas. */
export const STALE_HOURS = 18;

export function fundsToday() {
  return dayKey(new Date());
}

/** Crea los tipos de partida la primera vez. */
async function ensureDefaultTypes(supabase: Supabase) {
  const { count } = await supabase.from("fund_types").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) return;
  for (const [i, t] of DEFAULT_TYPES.entries()) {
    const { data, error } = await supabase
      .from("fund_types")
      .insert({ name: t.name, position: i, expected_return: t.expectedReturn, color: t.color })
      .select("id")
      .single();
    if (error || !data) continue; // otra pestaña los acaba de crear
    if (t.children?.length) {
      await supabase
        .from("fund_types")
        .insert(t.children.map((name, j) => ({ name, parent_id: data.id, position: j })));
    }
  }
}

const asColor = (c: string | null): TypeColor | null =>
  c && (TYPE_COLORS as readonly string[]).includes(c) ? (c as TypeColor) : null;

export async function loadTypes(supabase: Supabase): Promise<FundType[]> {
  await ensureDefaultTypes(supabase);
  const { data } = await supabase
    .from("fund_types")
    .select("id, parent_id, name, position, expected_return, color")
    .order("position");
  return (data ?? []).map((t) => ({
    id: t.id,
    parentId: t.parent_id,
    name: t.name,
    position: t.position,
    expectedReturn: t.expected_return == null ? null : Number(t.expected_return),
    color: asColor(t.color),
  }));
}

export async function loadCatalog(supabase: Supabase, ids?: string[]): Promise<CatalogFund[]> {
  let query = supabase
    .from("funds")
    .select(
      "id, isin, name, type_id, subtype_id, currency, category, ter, distributing, favorite, note, status, status_detail, history_start, history_end, metrics, refreshed_at, price_symbol",
    );
  if (ids) query = query.in("id", ids);
  const { data } = await query.order("name");
  return (data ?? []).map((f) => ({
    id: f.id,
    isin: f.isin,
    name: f.name || f.isin,
    typeId: f.type_id,
    subtypeId: f.subtype_id,
    currency: f.currency,
    category: f.category,
    ter: f.ter == null ? null : Number(f.ter),
    distributing: f.distributing,
    favorite: f.favorite,
    note: f.note,
    status: f.status as CatalogFund["status"],
    statusDetail: f.status_detail,
    historyStart: f.history_start,
    historyEnd: f.history_end,
    metrics: ((f.metrics as { periods?: MetricsByPeriod } | null)?.periods ?? {}) as MetricsByPeriod,
    refreshedAt: f.refreshed_at,
    source: f.price_symbol ? (f.price_symbol.startsWith(MS_PREFIX) ? "morningstar" : "yahoo") : null,
  }));
}

export async function loadPortfolios(supabase: Supabase): Promise<SavedPortfolio[]> {
  const [{ data: list }, { data: items }] = await Promise.all([
    supabase
      .from("fund_portfolios")
      .select("id, name, mode, amount_cents, monthly_cents, period, benchmark, updated_at")
      .order("updated_at", { ascending: false }),
    supabase.from("fund_portfolio_items").select("portfolio_id, fund_id, weight_bp, position").order("position"),
  ]);
  return (list ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    mode: p.mode as SimMode,
    amountCents: Number(p.amount_cents),
    monthlyCents: Number(p.monthly_cents),
    period: p.period as FundPeriod,
    updatedAt: p.updated_at,
    benchmark: parseBenchmark(p.benchmark),
    items: (items ?? [])
      .filter((i) => i.portfolio_id === p.id)
      .map((i) => ({ fundId: i.fund_id, weightBp: i.weight_bp })),
  }));
}

function parseBenchmark(json: unknown): { fundId: string; weightBp: number }[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((x) =>
    x && typeof x === "object" && typeof x.fundId === "string" && Number.isInteger(x.weightBp)
      ? [{ fundId: x.fundId as string, weightBp: x.weightBp as number }]
      : [],
  );
}

/** Históricos (en EUR) de unos fondos, para simular la cartera en el navegador. */
export async function loadHistories(supabase: Supabase, ids: string[]): Promise<Record<string, Point[]>> {
  if (ids.length === 0) return {};
  const { data, error } = await supabase.from("funds").select("id, history").in("id", ids.slice(0, 60));
  if (error) throw new Error("No se pudieron leer los históricos");
  return Object.fromEntries((data ?? []).map((f) => [f.id, unpackHistory(f.history)]));
}

// ---------------------------------------------------------------------------
// Búsqueda por ISIN y descarga de precios
// ---------------------------------------------------------------------------

/** Bolsas que cotizan en euros (sufijos de Yahoo), por preferencia. */
const EUR_SUFFIXES = [".DE", ".AS", ".MI", ".PA", ".MC", ".F", ".BR", ".VI", ".IR", ".LS", ".HE"];

interface Resolved {
  symbol: string;
  name: string | null;
  currency: string;
  points: Point[];
}

const fresh = (points: Point[], today: string) => points.length >= 3 && points.at(-1)!.date >= addDays(today, -15);

async function closesFor(symbol: string, from: string, today: string) {
  if (symbol.startsWith(MS_PREFIX)) return morningstarDailyCloses(symbol.slice(MS_PREFIX.length), from, today);
  // Yahoo: cierres ajustados por dividendos (rentabilidad total de los ETFs de reparto)
  return yahooDailyCloses(symbol, from, today, true);
}

/** Pasa a euros una serie en otra moneda con el cambio de cada día. */
async function toEur(points: Point[], currency: string | null): Promise<Point[]> {
  if (!currency || currency === "EUR" || points.length === 0) return points;
  const unit = currency === "GBp" || currency === "GBX" ? "GBP" : currency;
  const factor = unit !== currency ? 0.01 : 1;
  const fx = (await fetchFxSeries([unit], points[0].date, points.at(-1)!.date)).get(unit) ?? [];
  if (fx.length === 0) throw new Error(`Sin cambio ${unit}/EUR`);
  return points.map((p) => ({ date: p.date, value: p.value * factor * (valueOn(fx, p.date) ?? fx[0].value) }));
}

/** Cotización que ya funciona en tus posiciones para ese ISIN (null si no lo tienes). */
async function symbolFromPositions(supabase: Supabase, isin: string) {
  const { data } = await supabase
    .from("assets")
    .select("name, price_symbol")
    .eq("isin", isin)
    .eq("price_source", "yahoo")
    .not("price_symbol", "is", null)
    .limit(1);
  const a = data?.[0];
  return a?.price_symbol ? { symbol: a.price_symbol, name: a.name } : null;
}

/**
 * Lo que ya usan tus posiciones; si no, Morningstar (fondos) y, si no, Yahoo (ETFs; mejor en una
 * bolsa en euros). `searchDown`: el buscador de Morningstar no respondió, así que puede existir.
 */
async function resolveIsin(
  supabase: Supabase,
  isin: string,
  today: string,
): Promise<{ found: Resolved | null; searchDown: boolean }> {
  const from = addDays(today, -5 * 366 - 30);
  const known = await symbolFromPositions(supabase, isin);
  if (known) {
    try {
      const { currency, points } = await closesFor(known.symbol, from, today);
      if (fresh(points, today)) {
        const cur = currency ?? "EUR";
        return { found: { ...known, currency: cur, points: await toEur(points, cur) }, searchDown: false };
      }
    } catch {
      // buscarlo por ISIN
    }
  }
  let searchDown = false;
  const ms = await morningstarSearch(isin).catch(() => {
    searchDown = true;
    return [];
  });
  for (const hit of ms.slice(0, 2)) {
    try {
      const { points } = await morningstarDailyCloses(hit.id, from, today);
      if (fresh(points, today)) {
        return { found: { symbol: `${MS_PREFIX}${hit.id}`, name: hit.name, currency: "EUR", points }, searchDown };
      }
    } catch {
      // probar el siguiente
    }
  }
  const quotes = await yahooSearch(isin).catch(() => []);
  const rank = (s: string) => {
    const i = EUR_SUFFIXES.findIndex((suf) => s.toUpperCase().endsWith(suf));
    return i === -1 ? 99 : i;
  };
  const ordered = [...quotes].sort((a, b) => rank(a.symbol) - rank(b.symbol)).slice(0, 5);
  let fallback: Resolved | null = null;
  for (const q of ordered) {
    try {
      const { currency, points } = await yahooDailyCloses(q.symbol, from, today, true);
      if (!fresh(points, today)) continue;
      const found = { symbol: q.symbol, name: q.name, currency: currency ?? "EUR", points };
      if (found.currency === "EUR") return { found, searchDown };
      fallback ??= found;
    } catch {
      // probar el siguiente
    }
  }
  if (fallback) {
    return { found: { ...fallback, points: await toEur(fallback.points, fallback.currency) }, searchDown };
  }
  return { found: null, searchDown };
}

/** Pone a un fondo el código de Morningstar que has pegado, si tiene valores recientes. */
export async function linkMorningstar(
  supabase: Supabase,
  id: string,
  code: string,
  name: string | null,
): Promise<boolean> {
  const today = fundsToday();
  const { points } = await morningstarDailyCloses(code, addDays(today, -30), today);
  if (!fresh(points, today)) return false;
  const { error } = await supabase
    .from("funds")
    .update({
      price_symbol: `${MS_PREFIX}${code}`,
      currency: "EUR",
      status: "pendiente",
      status_detail: "",
      ...(name && { name, distributing: looksDistributing(name) }),
    })
    .eq("id", id);
  if (error) throw new Error("No se pudo guardar");
  await refreshFunds(supabase, { budgetMs: 25_000, ids: [id] });
  return true;
}

interface FundRow {
  id: string;
  isin: string;
  name: string;
  price_symbol: string | null;
  currency: string | null;
  status: string;
  category: string | null;
}

/** Descarga (o busca la primera vez) un fondo y guarda su histórico y sus métricas. */
async function refreshOne(supabase: Supabase, f: FundRow, today: string): Promise<"ok" | "no_encontrado" | "error"> {
  const now = new Date().toISOString();
  try {
    let symbol = f.price_symbol;
    let points: Point[];
    const patch: Record<string, unknown> = {};
    if (!symbol) {
      const { found, searchDown } = await resolveIsin(supabase, f.isin, today);
      if (!found) {
        await supabase
          .from("funds")
          .update({
            status: "no_encontrado",
            status_detail: searchDown
              ? "No está en Yahoo y el buscador de Morningstar no responde. Pega abajo su enlace de Morningstar."
              : "No aparece en Morningstar ni en Yahoo con ese ISIN. Si lo ves en Morningstar, pega abajo su enlace.",
            refreshed_at: now,
          })
          .eq("id", f.id);
        return "no_encontrado";
      }
      symbol = found.symbol;
      points = found.points;
      const details = await morningstarDetails(f.isin);
      const name = details?.name || found.name || f.name;
      Object.assign(patch, {
        price_symbol: symbol,
        currency: found.currency,
        name: (name || f.isin).slice(0, 200),
        ter: details?.ter ?? null,
        category: details?.category?.slice(0, 120) ?? null,
        distributing: looksDistributing(name || ""),
      });
    } else {
      const res = await closesFor(symbol, addDays(today, -5 * 366 - 30), today);
      points = symbol.startsWith(MS_PREFIX) ? res.points : await toEur(res.points, res.currency);
      // Dados de alta mientras el buscador de Morningstar no respondía: faltan gastos y categoría
      if (!f.category) {
        const details = await morningstarDetails(f.isin);
        if (details?.category) Object.assign(patch, { category: details.category.slice(0, 120), ter: details.ter });
        if (!f.name && details?.name) patch.name = details.name.slice(0, 200);
      }
    }
    if (points.length < 3) throw new Error("Sin precios");
    const history = packHistory(points);
    await supabase
      .from("funds")
      .update({
        ...patch,
        history: history as unknown as Json,
        history_start: points[0].date,
        history_end: points.at(-1)!.date,
        metrics: { asOf: today, periods: allPeriodStats(points, today) } as unknown as Json,
        status: "ok",
        status_detail: "",
        refreshed_at: now,
      })
      .eq("id", f.id);
    return "ok";
  } catch (e) {
    await supabase
      .from("funds")
      .update({
        status: f.status === "ok" ? "ok" : "error",
        status_detail: `No se pudieron descargar los precios (${e instanceof Error ? e.message : "error"}).`.slice(
          0,
          300,
        ),
        refreshed_at: now,
      })
      .eq("id", f.id);
    return "error";
  }
}

export interface FundsRefreshResult {
  processed: number;
  ok: number;
  notFound: number;
  errors: number;
  /** Fondos que siguen pendientes o sin actualizar hoy. */
  remaining: number;
}

/**
 * Procesa fondos pendientes o sin actualizar (primero los nuevos) hasta agotar el tiempo.
 * `ids`: solo esos fondos (p. ej. «volver a buscar»).
 */
export async function refreshFunds(
  supabase: Supabase,
  opts: { budgetMs: number; ids?: string[] } = { budgetMs: 20_000 },
): Promise<FundsRefreshResult> {
  const started = Date.now();
  const today = fundsToday();
  const cutoff = new Date(Date.now() - STALE_HOURS * 3600_000).toISOString();
  let query = supabase
    .from("funds")
    .select("id, isin, name, price_symbol, currency, status, category, refreshed_at")
    .neq("status", "no_encontrado");
  query = opts.ids?.length
    ? query.in("id", opts.ids)
    : query.or(`status.eq.pendiente,refreshed_at.is.null,refreshed_at.lt.${cutoff}`);
  const { data } = await query.order("refreshed_at", { ascending: true, nullsFirst: true }).limit(200);
  const queue = [...(data ?? [])].sort((a, b) => Number(b.status === "pendiente") - Number(a.status === "pendiente"));
  const result: FundsRefreshResult = { processed: 0, ok: 0, notFound: 0, errors: 0, remaining: queue.length };
  const BATCH = 4;
  for (let i = 0; i < queue.length; i += BATCH) {
    if (Date.now() - started > opts.budgetMs) break;
    const outcomes = await Promise.all(queue.slice(i, i + BATCH).map((f) => refreshOne(supabase, f, today)));
    for (const o of outcomes) {
      result.processed++;
      if (o === "ok") result.ok++;
      else if (o === "no_encontrado") result.notFound++;
      else result.errors++;
    }
  }
  result.remaining = Math.max(0, queue.length - result.processed);
  return result;
}

/** Cuántos fondos faltan por buscar o actualizar hoy. */
export async function pendingFundsCount(supabase: Supabase): Promise<number> {
  const cutoff = new Date(Date.now() - STALE_HOURS * 3600_000).toISOString();
  const { count } = await supabase
    .from("funds")
    .select("id", { count: "exact", head: true })
    .neq("status", "no_encontrado")
    .or(`status.eq.pendiente,refreshed_at.is.null,refreshed_at.lt.${cutoff}`);
  return count ?? 0;
}
