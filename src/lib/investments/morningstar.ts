import { z } from "zod";

// Valores liquidativos de fondos europeos desde Morningstar (API pública sin clave). Solo servidor.
// Se usa cuando Yahoo no tiene el fondo. En la BD el símbolo se guarda como "ms:<id>".

export const MS_PREFIX = "ms:";
const UA = "Mozilla/5.0 (compatible; personal-dashboard/1.0)";

/** Busca el id de Morningstar (p. ej. F000015MMA) de un ISIN. */
export async function morningstarSearch(isin: string): Promise<{ id: string; name: string | null }[]> {
  // 1) Buscador de lt.morningstar.com (JSON); 2) buscador de morningstar.es (texto)
  try {
    const url =
      "https://lt.morningstar.com/api/rest.svc/klr5zyak8x/security/screener?page=1&pageSize=5&outputType=json&version=1" +
      "&languageId=es-ES&currencyId=EUR&universeIds=FOESP%24%24ALL%7CFOEUR%24%24ALL&securityDataPoints=SecId%7CName%7CIsin" +
      `&term=${encodeURIComponent(isin)}`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store" });
    if (res.ok) {
      const hits = parseMorningstarScreener(await res.json());
      if (hits.length) return hits;
    }
  } catch {
    // probar el otro buscador
  }
  const res = await fetch(
    `https://www.morningstar.es/es/util/SecuritySearch.ashx?q=${encodeURIComponent(isin)}&limit=5`,
    {
      headers: { "User-Agent": UA },
      cache: "no-store",
    },
  );
  if (!res.ok) throw new Error(`Morningstar ${res.status}`);
  const text = await res.text();
  // Desde que rehicieron la web, el buscador antiguo devuelve la portada con un 200
  if (/^\s*<(!doctype|html)/i.test(text)) throw new Error("El buscador de Morningstar no responde");
  return parseMorningstarSearch(text);
}

/** Código de Morningstar (0P0000OMT9, F0GBR04NQN) dentro de un enlace a la ficha del fondo o suelto. */
export function morningstarIdFrom(input: string): string | null {
  const text = input.toUpperCase();
  return (
    /(?<![0-9A-Z])0P[0-9A-Z]{8}(?![0-9A-Z])/.exec(text)?.[0] ??
    /(?<![0-9A-Z])F(?=[A-Z]*\d)[0-9A-Z]{9}(?![0-9A-Z])/.exec(text)?.[0] ??
    null
  );
}

const screenerSchema = z.object({
  rows: z.array(z.object({ SecId: z.string(), Name: z.string().optional() })).default([]),
});

export function parseMorningstarScreener(json: unknown): { id: string; name: string | null }[] {
  const parsed = screenerSchema.safeParse(json);
  return parsed.success ? parsed.data.rows.map((r) => ({ id: r.SecId, name: r.Name ?? null })) : [];
}

/** La respuesta son líneas "Nombre|{json}|..."; el json trae "i" (id) y "n" (nombre). */
export function parseMorningstarSearch(text: string): { id: string; name: string | null }[] {
  const out: { id: string; name: string | null }[] = [];
  for (const line of text.split("\n")) {
    const json = line.split("|").find((p) => p.trim().startsWith("{"));
    if (!json) continue;
    try {
      const data = JSON.parse(json) as { i?: string; n?: string };
      if (data.i && /^[A-Z0-9]{10}$/.test(data.i)) out.push({ id: data.i, name: data.n ?? line.split("|")[0] ?? null });
    } catch {
      // línea no válida
    }
  }
  return out;
}

const seriesSchema = z.array(z.tuple([z.number(), z.number()]));

/** Cierres diarios en EUR. */
export async function morningstarDailyCloses(id: string, from: string, to: string) {
  const query =
    `?id=${encodeURIComponent(id)}%5D2%5D0%5DFOESP%24%24ALL` +
    `&currencyId=EUR&idtype=Morningstar&frequency=daily&startDate=${from}&endDate=${to}&outputType=COMPACTJSON`;
  let lastError: unknown;
  for (const host of [
    "https://lt.morningstar.com/api/rest.svc/timeseries_price/klr5zyak8x",
    "https://tools.morningstar.es/api/rest.svc/timeseries_price/2nhcdckzon",
  ]) {
    try {
      const res = await fetch(`${host}${query}`, { headers: { "User-Agent": UA }, cache: "no-store" });
      if (res.ok) return parseMorningstarSeries(await res.json());
      lastError = new Error(`Morningstar ${res.status}`);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

export function parseMorningstarSeries(json: unknown) {
  const rows = seriesSchema.parse(json);
  const byDate = new Map<string, number>();
  for (const [ms, value] of rows) if (value > 0) byDate.set(new Date(ms).toISOString().slice(0, 10), value);
  return {
    currency: "EUR" as string | null,
    points: [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value })),
  };
}

const detailsSchema = z.object({
  rows: z
    .array(
      z.object({
        SecId: z.string(),
        Name: z.string().optional(),
        OngoingCharge: z.coerce.number().optional().catch(undefined),
        CategoryName: z.string().optional().catch(undefined),
      }),
    )
    .default([]),
});

export interface MorningstarDetails {
  id: string;
  name: string | null;
  /** Gastos corrientes en fracción (0,0012 = 0,12 %). */
  ter: number | null;
  category: string | null;
}

/** Nombre, gastos y categoría de un fondo o ETF por ISIN (null si no se encuentra o falla). */
export async function morningstarDetails(isin: string): Promise<MorningstarDetails | null> {
  try {
    const url =
      "https://lt.morningstar.com/api/rest.svc/klr5zyak8x/security/screener?page=1&pageSize=3&outputType=json&version=1" +
      "&languageId=es-ES&currencyId=EUR&universeIds=FOESP%24%24ALL%7CFOEUR%24%24ALL%7CETEUR%24%24ALL" +
      "&securityDataPoints=SecId%7CName%7CIsin%7COngoingCharge%7CCategoryName" +
      `&term=${encodeURIComponent(isin)}`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store" });
    if (!res.ok) return null;
    return parseMorningstarDetails(await res.json());
  } catch {
    return null;
  }
}

export function parseMorningstarDetails(json: unknown): MorningstarDetails | null {
  const parsed = detailsSchema.safeParse(json);
  const row = parsed.success ? parsed.data.rows[0] : undefined;
  if (!row) return null;
  const ter =
    row.OngoingCharge != null && row.OngoingCharge >= 0 && row.OngoingCharge < 20 ? row.OngoingCharge / 100 : null;
  return { id: row.SecId, name: row.Name ?? null, ter, category: row.CategoryName ?? null };
}

const findSchema = z.object({
  rows: z
    .array(
      z.object({
        SecId: z.string(),
        Name: z.string().optional(),
        Isin: z.string().optional(),
        OngoingCharge: z.coerce.number().optional().catch(undefined),
        CategoryName: z.string().optional().catch(undefined),
      }),
    )
    .default([]),
});

export interface MorningstarHit {
  isin: string;
  name: string;
  category: string | null;
  /** Gastos corrientes en fracción. */
  ter: number | null;
}

/** Busca fondos y ETFs por nombre o ISIN (vacío si falla). */
export async function morningstarFind(term: string, pageSize = 12): Promise<MorningstarHit[]> {
  try {
    const url =
      `https://lt.morningstar.com/api/rest.svc/klr5zyak8x/security/screener?page=1&pageSize=${pageSize}&outputType=json&version=1` +
      "&languageId=es-ES&currencyId=EUR&universeIds=FOESP%24%24ALL%7CFOEUR%24%24ALL%7CETEUR%24%24ALL" +
      "&securityDataPoints=SecId%7CName%7CIsin%7COngoingCharge%7CCategoryName" +
      `&term=${encodeURIComponent(term)}`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store" });
    if (!res.ok) return [];
    return parseMorningstarFind(await res.json());
  } catch {
    return [];
  }
}

export function parseMorningstarFind(json: unknown): MorningstarHit[] {
  const parsed = findSchema.safeParse(json);
  if (!parsed.success) return [];
  const seen = new Set<string>();
  const out: MorningstarHit[] = [];
  for (const r of parsed.data.rows) {
    const isin = r.Isin?.trim().toUpperCase();
    if (!isin || !/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin) || seen.has(isin)) continue;
    seen.add(isin);
    const ter = r.OngoingCharge != null && r.OngoingCharge >= 0 && r.OngoingCharge < 20 ? r.OngoingCharge / 100 : null;
    out.push({ isin, name: r.Name?.trim() || isin, category: r.CategoryName?.trim() || null, ter });
  }
  return out;
}
