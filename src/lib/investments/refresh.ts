import "server-only";
import { dayKey } from "@/lib/datetime";
import type { createClient } from "@/lib/supabase/server";
import { addDays, valueAt } from "./engine";
import { fetchFxSeries } from "./fx";
import { morningstarDailyCloses, morningstarSearch, MS_PREFIX } from "./morningstar";
import { currencyFactor, investingToYahoo, yahooDailyCloses, yahooSearch, type YahooQuote } from "./yahoo";

/** Cierres diarios de un símbolo: "ms:<id>" = Morningstar; si no, Yahoo. */
export function dailyCloses(symbol: string, from: string, to: string) {
  return symbol.startsWith(MS_PREFIX)
    ? morningstarDailyCloses(symbol.slice(MS_PREFIX.length), from, to)
    : yahooDailyCloses(symbol, from, to);
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

export interface RefreshResult {
  resolved: number;
  prices: number;
  fx: number;
  /** Activos cuyo histórico se ha vuelto a descargar porque Yahoo lo reajustó (splits) */
  rescaled: string[];
  errors: string[];
}

/** Código de Morningstar de un fondo que cotiza en Yahoo como «0P0001T8V7.F». */
export function morningstarIdOf(a: { kind?: string | null; price_symbol: string | null }): string | null {
  if (a.kind !== "fund" || !a.price_symbol) return null;
  return /^(0P[0-9A-Z]{8})\.F$/.exec(a.price_symbol)?.[1] ?? null;
}

/** ¿Son la misma serie? Al menos 3 días en común y todos a menos de un 1 % (la misma clase del fondo). */
export function sameSeries(
  stored: { price_date: string; close: number | string }[],
  fresh: { date: string; value: number }[],
): boolean {
  const byDate = new Map(fresh.map((p) => [p.date, p.value]));
  const ratios = stored.filter((s) => byDate.has(s.price_date)).map((s) => Number(s.close) / byDate.get(s.price_date)!);
  return ratios.length >= 3 && ratios.every((r) => Math.abs(r - 1) < 0.01);
}

/** Días que se vuelven a pedir antes del último precio guardado. */
export const REFETCH_DAYS = 7;

/**
 * ¿Ha cambiado de escala el histórico? Compara los cierres guardados con los nuevos en los días
 * que coinciden (sin el último guardado, que puede ser de media sesión). Un split o contrasplit
 * hace que Yahoo reajuste todo el pasado: la mediana de las razones se aleja mucho de 1.
 */
export function historyRescaled(
  stored: { price_date: string; close: number | string }[],
  fresh: { price_date: string; close: number }[],
  lastStored: string,
): boolean {
  const byDate = new Map(fresh.map((r) => [r.price_date, r.close]));
  const ratios = stored
    .filter((s) => s.price_date < lastStored && byDate.has(s.price_date))
    .map((s) => Number(s.close) / byDate.get(s.price_date)!)
    .filter((x) => Number.isFinite(x) && x > 0)
    .sort((x, y) => x - y);
  if (ratios.length === 0) return false;
  const median = ratios[Math.floor(ratios.length / 2)];
  return median > 1.4 || median < 1 / 1.4;
}

const fxCurrency = (c: string) => (c === "GBX" ? "GBP" : c);

async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

export interface ResolveInput {
  name: string;
  isin: string | null;
  symbol: string | null;
  market: string | null;
  price_symbol: string | null;
  currency?: string;
  /** Último precio de una operación propia, para descartar otras clases del fondo */
  reference?: { date: string; price: number } | null;
}

/**
 * Busca un símbolo con cotizaciones: Yahoo por ISIN, por símbolo de Investing y por nombre, y
 * Morningstar por ISIN. Descarta candidatos cuyo precio en la fecha de referencia se aleje más
 * de un 20 % del de la operación (otra clase del fondo) y prefiere los que cotizan en la moneda del activo.
 */
export async function resolveYahooSymbol(
  a: ResolveInput,
  today: string,
): Promise<{ symbol: string; name: string | null; tried: string[] } | null> {
  const candidates: YahooQuote[] = [];
  const add = (list: YahooQuote[]) => {
    for (const q of list) if (!candidates.some((c) => c.symbol === q.symbol)) candidates.push(q);
  };
  if (a.price_symbol) add([{ symbol: a.price_symbol, name: null, quoteType: null }]);
  const [byIsin, byName, ms] = await Promise.all([
    a.isin ? yahooSearch(a.isin).catch(() => []) : [],
    yahooSearch(a.name.replace(/\b(ADR|INC|PLC|SICAV|SA|SE)\b/gi, "").trim()).catch(() => []),
    a.isin ? morningstarSearch(a.isin).catch(() => []) : [],
  ]);
  add(byIsin.slice(0, 5));
  add(ms.slice(0, 3).map((m) => ({ symbol: `${MS_PREFIX}${m.id}`, name: m.name, quoteType: "MUTUALFUND" })));
  const mapped = a.symbol ? investingToYahoo(a.symbol, a.market) : null;
  if (mapped) add([{ symbol: mapped, name: null, quoteType: null }]);
  add(byName.slice(0, 3));

  const list = candidates.slice(0, 12);
  const ref = a.reference && a.reference.price > 0 ? a.reference : null;
  const from = ref && ref.date < addDays(today, -30) ? addDays(ref.date, -7) : addDays(today, -30);
  const checked = await Promise.all(
    list.map(async (c) => {
      try {
        const { currency, points } = await dailyCloses(c.symbol, from, today);
        if (points.length < 3 || points.at(-1)!.date < addDays(today, -15)) return null;
        let deviation = 0;
        if (ref) {
          const near = points.filter((p) => p.date <= ref.date).at(-1) ?? points[0];
          const factor = currencyFactor(currency, a.currency ?? "EUR");
          // Solo se puede comparar si la moneda es la misma (o peniques)
          if (factor != null) {
            const ratio = (near.value * factor) / ref.price;
            if (ratio < 0.87 || ratio > 1.15) return null;
            deviation = Math.abs(Math.log(ratio));
          }
        }
        return { c, deviation, sameCurrency: currencyFactor(currency, a.currency ?? "EUR") != null };
      } catch {
        return null;
      }
    }),
  );
  // Primero la misma moneda; dentro de ella, el precio más parecido al de la operación (la misma clase del fondo)
  const ok = checked
    .filter((x): x is NonNullable<typeof x> => x != null)
    .sort((x, y) => Number(y.sameCurrency) - Number(x.sameCurrency) || x.deviation - y.deviation);
  const best = ok[0];
  return best ? { symbol: best.c.symbol, name: best.c.name, tried: list.map((c) => c.symbol) } : null;
}

/** Descarga lo que falte de precios y tipos de cambio para la cartera del usuario. */
export async function refreshMarketData(supabase: Supabase): Promise<RefreshResult> {
  const today = dayKey(new Date());
  // Margen antes del límite de 60 s de Vercel: lo que no dé tiempo se hace en la siguiente actualización
  const deadline = Date.now() + 45_000;
  const late = () => Date.now() > deadline;
  const result: RefreshResult = { resolved: 0, prices: 0, fx: 0, rescaled: [], errors: [] };

  const [{ data: assets }, { data: ops }] = await Promise.all([
    supabase.from("assets").select("id, name, isin, symbol, market, kind, currency, price_source, price_symbol"),
    supabase
      .from("investment_operations")
      .select("asset_id, trade_date, type, quantity, price, is_split")
      .order("trade_date"),
  ]);
  if (!assets?.length || !ops?.length) return result;

  // Rango necesario por activo: desde su primera operación hasta hoy (o hasta su cierre)
  const range = new Map<string, { from: string; to: string }>();
  const qty = new Map<string, number>();
  for (const o of ops) {
    const r = range.get(o.asset_id) ?? { from: o.trade_date, to: o.trade_date };
    r.to = o.trade_date;
    range.set(o.asset_id, r);
    const sign = o.type === "buy" ? 1 : o.type === "sell" ? -1 : 0;
    qty.set(o.asset_id, (qty.get(o.asset_id) ?? 0) + sign * Number(o.quantity));
  }
  for (const [id, r] of range) if ((qty.get(id) ?? 0) > 1e-4) r.to = today;
  // Última operación con precio de cada activo (referencia para elegir símbolo; tras el último split)
  const reference = new Map<string, { date: string; price: number }>();
  for (const o of ops) {
    if (o.is_split) reference.delete(o.asset_id);
    else if ((o.type === "buy" || o.type === "sell") && o.price && Number(o.price) > 0) {
      reference.set(o.asset_id, { date: o.trade_date, price: Number(o.price) });
    }
  }
  const firstDate = addDays(ops[0].trade_date, -7);

  // 1. Resolver el símbolo de Yahoo de los activos que no lo tienen o cuyo símbolo no da precios
  // Menos de 5 cierres = el símbolo no sirve (o no se ha descargado nada todavía)
  const counts = await Promise.all(
    assets.map(async (a) => {
      const { count } = await supabase
        .from("asset_prices")
        .select("asset_id", { count: "exact", head: true })
        .eq("asset_id", a.id)
        .eq("source", "yahoo");
      return [a.id, count ?? 0] as const;
    }),
  );
  const hasPrices = new Set(counts.filter(([, n]) => n >= 5).map(([id]) => id));
  const held = (id: string) => (qty.get(id) ?? 0) > 1e-4;
  const byPriority = <T extends { id: string }>(list: T[]) =>
    [...list].sort((x, y) => Number(held(y.id)) - Number(held(x.id)));
  await inBatches(
    byPriority(assets.filter((a) => a.price_source === "yahoo" && (!a.price_symbol || !hasPrices.has(a.id)))),
    4,
    async (a) => {
      if (late()) return;
      try {
        const hit = await resolveYahooSymbol({ ...a, reference: reference.get(a.id) ?? null }, today);
        if (!hit)
          return void result.errors.push(`Sin precios en Yahoo para ${a.name}: ponlo a mano o indica su símbolo`);
        if (hit.symbol === a.price_symbol) return;
        const update: { price_symbol: string; name?: string } = { price_symbol: hit.symbol };
        if (hit.name && a.name === a.isin) update.name = hit.name.slice(0, 120);
        await supabase.from("assets").update(update).eq("id", a.id);
        // Los precios del símbolo anterior no sirven
        if (a.price_symbol) await supabase.from("asset_prices").delete().eq("asset_id", a.id).eq("source", "yahoo");
        a.price_symbol = hit.symbol;
        if (update.name) a.name = update.name;
        result.resolved++;
      } catch (e) {
        result.errors.push(`${a.name}: ${e instanceof Error ? e.message : "error"}`);
      }
    },
  );

  // 1b. Fondos con símbolo de Yahoo «0P….F»: ese código es el de Morningstar, que publica el
  // valor liquidativo antes y sin huecos. Se cambia solo si los valores coinciden con los guardados.
  await inBatches(
    byPriority(assets.filter((a) => a.price_source === "yahoo" && held(a.id) && morningstarIdOf(a))),
    4,
    async (a) => {
      if (late()) return;
      try {
        const id = morningstarIdOf(a)!;
        const [{ points }, { data: stored }] = await Promise.all([
          morningstarDailyCloses(id, addDays(today, -30), today),
          supabase
            .from("asset_prices")
            .select("price_date, close")
            .eq("asset_id", a.id)
            .eq("source", "yahoo")
            .gte("price_date", addDays(today, -30)),
        ]);
        if (!sameSeries(stored ?? [], points)) return;
        await supabase
          .from("assets")
          .update({ price_symbol: `${MS_PREFIX}${id}` })
          .eq("id", a.id);
        // Se vuelve a descargar todo desde Morningstar en el paso 3
        await supabase.from("asset_prices").delete().eq("asset_id", a.id).eq("source", "yahoo");
        a.price_symbol = `${MS_PREFIX}${id}`;
        result.resolved++;
      } catch {
        // Morningstar no responde: se sigue con Yahoo
      }
    },
  );

  // 2. Tipos de cambio que falten
  const currencies = [...new Set(assets.map((a) => fxCurrency(a.currency)).filter((c) => c !== "EUR"))];
  const fx = new Map<string, { date: string; value: number }[]>();
  if (currencies.length) {
    const { data: stored } = await supabase
      .from("fx_rates")
      .select("currency, rate_date, eur_per_unit")
      .order("rate_date");
    for (const r of stored ?? []) {
      fx.set(r.currency, [...(fx.get(r.currency) ?? []), { date: r.rate_date, value: Number(r.eur_per_unit) }]);
    }
    const lastStored = currencies.map((c) => fx.get(c)?.at(-1)?.date ?? null);
    const from = lastStored.some((d) => !d) ? firstDate : addDays(lastStored.sort()[0]!, 1);
    if (from <= today) {
      try {
        const fresh = await fetchFxSeries(currencies, from, today);
        const rows = [...fresh.entries()].flatMap(([currency, points]) =>
          points.map((p) => ({ currency, rate_date: p.date, eur_per_unit: p.value })),
        );
        for (let i = 0; i < rows.length; i += 1000) {
          const { error } = await supabase.from("fx_rates").upsert(rows.slice(i, i + 1000));
          if (error) throw error;
        }
        for (const [c, points] of fresh) fx.set(c, [...(fx.get(c) ?? []), ...points]);
        result.fx = rows.length;
      } catch (e) {
        result.errors.push(`Tipos de cambio: ${e instanceof Error ? e.message : "error"}`);
      }
    }
  }
  const eurPer = (c: string, date: string) =>
    c === "EUR" ? 1 : (valueAt(fx.get(fxCurrency(c)), date) ?? 0) / (c === "GBX" ? 100 : 1);

  // 3. Precios que falten
  await inBatches(
    byPriority(assets.filter((a) => a.price_source === "yahoo" && a.price_symbol && range.has(a.id))),
    6,
    async (a) => {
      if (late()) return;
      const r = range.get(a.id)!;
      const { data: last } = await supabase
        .from("asset_prices")
        .select("price_date")
        .eq("asset_id", a.id)
        .eq("source", "yahoo")
        .order("price_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      // Posición cerrada con todos sus precios: nada que hacer
      if (last && r.to < today && last.price_date >= r.to) return;
      // Se vuelven a pedir los últimos días: el precio de hoy guardado a media sesión se corrige
      // con el cierre, y así se ve si Yahoo ha reajustado el histórico (split o contrasplit)
      const from = last ? addDays(last.price_date, -REFETCH_DAYS) : addDays(r.from, -7);
      try {
        const fetchRows = async (start: string) => {
          const { currency, points } = await dailyCloses(a.price_symbol!, start, r.to);
          const factor = currencyFactor(currency, a.currency);
          return points
            .map((p) => {
              let close = p.value * (factor ?? 1);
              if (factor == null && currency) {
                // Otra moneda: convertir con el cambio del día
                const q = eurPer(currency, p.date);
                const t = eurPer(a.currency, p.date);
                close = q && t ? (p.value * q) / t : NaN;
              }
              return { asset_id: a.id, price_date: p.date, close, source: "yahoo" };
            })
            .filter((row) => Number.isFinite(row.close) && row.close > 0);
        };
        let rows = await fetchRows(from);
        if (rows.length === 0) return;
        if (last) {
          const { data: stored } = await supabase
            .from("asset_prices")
            .select("price_date, close")
            .eq("asset_id", a.id)
            .eq("source", "yahoo")
            .gte("price_date", from);
          if (historyRescaled(stored ?? [], rows, last.price_date)) {
            // El histórico guardado está en otra escala: se descarga entero de nuevo
            const full = await fetchRows(addDays(r.from, -7));
            if (full.length) {
              await supabase.from("asset_prices").delete().eq("asset_id", a.id).eq("source", "yahoo");
              rows = full;
              result.rescaled.push(a.name);
            }
          }
        }
        for (let i = 0; i < rows.length; i += 1000) {
          const { error } = await supabase.from("asset_prices").upsert(rows.slice(i, i + 1000));
          if (error) throw error;
        }
        result.prices += rows.length;
      } catch (e) {
        result.errors.push(`${a.name}: ${e instanceof Error ? e.message : "error"}`);
      }
    },
  );

  if (late()) result.errors.push("No dio tiempo a todo: pulsa «Actualizar precios» otra vez para terminar.");
  return result;
}
