import { parseComposition, type Composition } from "@/lib/funds/composition";
import { z } from "zod";

// Valores liquidativos de fondos europeos desde Morningstar (API pública sin clave). Solo servidor.
// Se usa cuando Yahoo no tiene el fondo. En la BD el símbolo se guarda como "ms:<id>".

export const MS_PREFIX = "ms:";
const UA = "Mozilla/5.0 (compatible; personal-dashboard/1.0)";

const SEARCH_URL = "https://www.morningstar.com/api/v2/search";

const searchSchema = z.object({
  results: z
    .array(
      z.object({
        value: z
          .object({
            securityID: z.string().optional(),
            isin: z.string().nullish(),
            investmentType: z.string().nullish(),
            name: z.string().nullish(),
            shortName: z.string().nullish(),
          })
          .passthrough(),
      }),
    )
    .default([]),
});

export interface MorningstarHit {
  /** Código para pedir los valores (0P0000OMT9, F0GBR04NQN). */
  id: string;
  isin: string;
  name: string;
  etf: boolean;
}

/** Fondos (FO) y ETFs (FE) de la respuesta del buscador, sin ISIN repetidos. */
export function parseMorningstarFind(json: unknown): MorningstarHit[] {
  const parsed = searchSchema.safeParse(json);
  if (!parsed.success) return [];
  const seen = new Set<string>();
  const out: MorningstarHit[] = [];
  for (const { value: r } of parsed.data.results) {
    const isin = r.isin?.trim().toUpperCase();
    if (r.investmentType !== "FO" && r.investmentType !== "FE") continue;
    if (!r.securityID || !isin || !/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin) || seen.has(isin)) continue;
    seen.add(isin);
    out.push({
      id: r.securityID,
      isin,
      name: (r.shortName || r.name)?.trim() || isin,
      etf: r.investmentType === "FE",
    });
  }
  return out;
}

async function search(term: string, limit: number): Promise<MorningstarHit[]> {
  const params = new URLSearchParams({ q: term, fields: "isin,name", limit: String(limit), page: "1" });
  const res = await fetch(`${SEARCH_URL}?${params}`, { headers: { "User-Agent": UA }, cache: "no-store" });
  if (!res.ok) throw new Error(`Morningstar ${res.status}`);
  return parseMorningstarFind(await res.json());
}

/** Busca el código de Morningstar de un fondo por ISIN (los ETF van por Yahoo, con dividendos). */
export async function morningstarSearch(isin: string): Promise<MorningstarHit[]> {
  return (await search(isin, 5)).filter((h) => h.isin === isin && !h.etf);
}

/** Busca fondos y ETFs por nombre o ISIN (vacío si falla). */
export async function morningstarFind(term: string, limit = 12): Promise<MorningstarHit[]> {
  return search(term, limit).catch(() => []);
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
  Id: z.string(),
  Name: z.string().optional(),
  OngoingCharge: z.coerce.number().optional().catch(undefined),
  Benchmark: z
    .array(z.object({ Type: z.string().optional(), Name: z.string().optional() }))
    .optional()
    .catch(undefined),
});

export interface MorningstarDetails {
  id: string;
  name: string | null;
  /** Gastos corrientes en fracción (0,0012 = 0,12 %). */
  ter: number | null;
  category: string | null;
}

const detailsUrl = (id: string, idType: "Isin" | "Morningstar") =>
  `https://lt.morningstar.com/api/rest.svc/klr5zyak8x/security_details/${encodeURIComponent(id)}` +
  `?viewId=MFsnapshot&idtype=${idType}&languageId=es-ES&currencyId=EUR&responseViewFormat=json`;

/** Activos, países, sectores y posiciones de un fondo. Lanza un error si no los hay. */
export async function morningstarComposition(isin: string, code: string | null): Promise<Composition> {
  const urls = [detailsUrl(isin, "Isin"), ...(code ? [detailsUrl(code, "Morningstar")] : [])];
  for (const url of urls) {
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    }).catch(() => null);
    const found = res?.ok ? parseComposition(await res.json().catch(() => null)) : null;
    if (found) return found;
  }
  throw new Error("Sin datos de composición");
}

/** Nombre, gastos y categoría de un fondo o ETF por ISIN (null si no se encuentra o falla). */
export async function morningstarDetails(isin: string): Promise<MorningstarDetails | null> {
  try {
    const res = await fetch(detailsUrl(isin, "Isin"), { headers: { "User-Agent": UA }, cache: "no-store" });
    if (!res.ok) return null;
    return parseMorningstarDetails(await res.json());
  } catch {
    return null;
  }
}

export function parseMorningstarDetails(json: unknown): MorningstarDetails | null {
  const parsed = detailsSchema.safeParse(Array.isArray(json) ? json[0] : json);
  if (!parsed.success) return null;
  const d = parsed.data;
  const ter = d.OngoingCharge != null && d.OngoingCharge > 0 && d.OngoingCharge < 20 ? d.OngoingCharge / 100 : null;
  // La categoría viene como el índice de comparación de la categoría
  const category = d.Benchmark?.find((b) => b.Type === "Category")?.Name?.trim() || null;
  return { id: d.Id, name: d.Name?.trim() || null, ter, category };
}
