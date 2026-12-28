// Qué hay dentro de la cartera: activos, países, sectores y principales posiciones, sumando lo que
// publica cada fondo según su peso. Comprobado contra un informe de cartera de Morningstar.

import { z } from "zod";

export interface Holding {
  /** Identificador del valor, para sumar el mismo en varios fondos. */
  key: string;
  name: string;
  kind: "Acción" | "Obligación" | "Fondo";
  country: string | null;
  sector: string | null;
  /** % del fondo. */
  weight: number;
}

export interface Composition {
  /** Fecha de los datos (AAAA-MM-DD). */
  date: string;
  /** % neto por tipo de activo. */
  assets: { stock: number; bond: number; cash: number; other: number };
  /** % del fondo en acciones compradas: con esto pesan sus países y sectores. */
  equity: number;
  /** % sobre la parte en acciones (código de país de 3 letras → %). */
  countries: Record<string, number>;
  /** % sobre la parte en acciones (código de sector → %). */
  sectors: Record<string, number>;
  /** Sus mayores posiciones (Morningstar publica 10). */
  holdings: Holding[];
}

export const SECTORS: Record<string, string> = {
  "101": "Materiales básicos",
  "102": "Consumo cíclico",
  "103": "Servicios financieros",
  "104": "Inmobiliario",
  "205": "Consumo defensivo",
  "206": "Salud",
  "207": "Servicios públicos",
  "308": "Comunicación",
  "309": "Energía",
  "310": "Industria",
  "311": "Tecnología",
};

const COUNTRIES: Record<string, string> = Object.fromEntries(
  (
    "USA Estados Unidos|CHN China|FRA Francia|DEU Alemania|GBR Reino Unido|ITA Italia|TWN Taiwán|CAN Canadá|SWE Suecia|" +
    "KOR Corea del Sur|NOR Noruega|BRA Brasil|HKG Hong Kong|JPN Japón|ESP España|PRT Portugal|NLD Países Bajos|BEL Bélgica|" +
    "CHE Suiza|AUT Austria|DNK Dinamarca|FIN Finlandia|IRL Irlanda|LUX Luxemburgo|GRC Grecia|POL Polonia|CZE Chequia|" +
    "HUN Hungría|ROU Rumanía|RUS Rusia|TUR Turquía|UKR Ucrania|ISL Islandia|CYP Chipre|MLT Malta|EST Estonia|SVN Eslovenia|" +
    "IND India|IDN Indonesia|MYS Malasia|THA Tailandia|VNM Vietnam|PHL Filipinas|SGP Singapur|PAK Pakistán|KAZ Kazajistán|" +
    "AUS Australia|NZL Nueva Zelanda|PNG Papúa Nueva Guinea|MEX México|CHL Chile|COL Colombia|PER Perú|ARG Argentina|" +
    "URY Uruguay|PAN Panamá|CRI Costa Rica|ZAF Sudáfrica|EGY Egipto|MAR Marruecos|NGA Nigeria|KEN Kenia|GHA Ghana|" +
    "CMR Camerún|BFA Burkina Faso|CIV Costa de Marfil|MLI Malí|ISR Israel|ARE Emiratos Árabes|SAU Arabia Saudí|QAT Catar|" +
    "KWT Kuwait|MAC Macao|MCO Mónaco|JEY Jersey|GGY Guernsey|IMN Isla de Man|BMU Bermudas|CYM Islas Caimán|" +
    "GIB Gibraltar|FRO Islas Feroe|GEO Georgia|BGR Bulgaria|HRV Croacia|LTU Lituania|LVA Letonia|SVK Eslovaquia"
  )
    .split("|")
    .map((x) => [x.slice(0, 3), x.slice(4)]),
);

export const countryName = (code: string | null) => (code ? (COUNTRIES[code] ?? code) : "");

const n = z.coerce.number();
const code = z.union([z.string(), z.number()]).transform(String);
const breakdown = z.object({
  Type: code.nullish(),
  SalePosition: z.string(),
  BreakdownValues: z.array(z.object({ Type: code, Value: n })),
});
const portfolioSchema = z.object({
  Date: z.string(),
  AssetAllocations: z.array(breakdown),
  GlobalStockSectorBreakdown: z.array(breakdown).nullish(),
  CountryExposure: z.array(breakdown).nullish(),
  PortfolioHoldings: z
    .array(
      z.object({
        SecurityName: z.string().nullish(),
        DetailHoldingTypeId: z.string().nullish(),
        Weighting: n.nullish(),
        CountryId: z.string().nullish(),
        GlobalSectorId: code.nullish(),
        PerformanceId: z.string().nullish(),
        ISIN: z.string().nullish(),
      }),
    )
    .nullish(),
});
const schema = z.object({ Portfolios: z.array(portfolioSchema).min(1) });

type Breakdown = z.infer<typeof breakdown>;
const values = (list: Breakdown[] | null | undefined, sale: "N" | "L", type?: string): Record<string, number> =>
  Object.fromEntries(
    (list ?? [])
      .find((b) => b.SalePosition === sale && (!type || b.Type === type))
      ?.BreakdownValues.filter((v) => v.Value !== 0)
      .map((v) => [v.Type, v.Value]) ?? [],
  );

/** Derivados, avales y demás (que no son una inversión con nombre) se descartan. */
function kindOf(type: string | null | undefined): Holding["kind"] | null {
  if (type === "E") return "Acción";
  if (type === "FO" || type === "FE") return "Fondo";
  if (type && (/^B/.test(type) || type === "GS" || type === "TP")) return "Obligación";
  return null;
}

export function parseComposition(json: unknown): Composition | null {
  const parsed = schema.safeParse(Array.isArray(json) ? json[0] : json);
  if (!parsed.success) return null;
  const p = parsed.data.Portfolios[0];
  const net = values(p.AssetAllocations, "N", "MorningStarDefault");
  const stock = net["1"] ?? 0;
  const bond = net["3"] ?? 0;
  const cash = net["7"] ?? 0;
  const total = Object.values(net).reduce((s, v) => s + v, 0);
  if (total === 0) return null;
  return {
    date: p.Date.slice(0, 10),
    assets: { stock, bond, cash, other: total - stock - bond - cash },
    equity: values(p.AssetAllocations, "L", "MorningStarDefault")["1"] ?? Math.max(0, stock),
    countries: values(p.CountryExposure, "L", "Equity"),
    sectors: values(p.GlobalStockSectorBreakdown, "L"),
    holdings: (p.PortfolioHoldings ?? []).flatMap((h) => {
      const kind = kindOf(h.DetailHoldingTypeId);
      const name = h.SecurityName?.trim();
      if (!kind || !name || h.Weighting == null || h.Weighting <= 0) return [];
      return [
        {
          key: h.PerformanceId || h.ISIN || name,
          name,
          kind,
          country: h.CountryId ?? null,
          sector: h.GlobalSectorId ?? null,
          weight: h.Weighting,
        },
      ];
    }),
  };
}

export interface PortfolioComposition {
  assets: Composition["assets"];
  /** % de las acciones de la cartera, de mayor a menor. */
  countries: { code: string; pct: number }[];
  sectors: { code: string; pct: number }[];
  /** % de las acciones cuyo país o sector no publica el fondo. */
  unknownCountry: number;
  unknownSector: number;
  /** % de la cartera, sumando el mismo valor en varios fondos. */
  holdings: (Holding & { funds: number })[];
  /** Fondos (por posición) sin datos de composición: no cuentan. */
  missing: number[];
  from: string;
  to: string;
}

/** Suma la composición de los fondos según su peso (null si ninguno la publica). */
export function combineCompositions(parts: (Composition | null)[], weights: number[]): PortfolioComposition | null {
  const known = parts.flatMap((c, i) => (c && weights[i] > 0 ? [{ c, w: weights[i] }] : []));
  const total = known.reduce((s, k) => s + k.w, 0);
  if (total <= 0) return null;
  const assets = { stock: 0, bond: 0, cash: 0, other: 0 };
  const countries = new Map<string, number>();
  const sectors = new Map<string, number>();
  const holdings = new Map<string, Holding & { funds: number }>();
  let equity = 0;
  for (const { c, w } of known) {
    const share = w / total;
    for (const k of Object.keys(assets) as (keyof typeof assets)[]) assets[k] += c.assets[k] * share;
    equity += c.equity * share;
    for (const [k, v] of Object.entries(c.countries))
      countries.set(k, (countries.get(k) ?? 0) + (v / 100) * c.equity * share);
    for (const [k, v] of Object.entries(c.sectors))
      sectors.set(k, (sectors.get(k) ?? 0) + (v / 100) * c.equity * share);
    for (const h of c.holdings) {
      const prev = holdings.get(h.key);
      holdings.set(h.key, {
        ...h,
        weight: (prev?.weight ?? 0) + h.weight * share,
        funds: (prev?.funds ?? 0) + 1,
      });
    }
  }
  const ranked = (m: Map<string, number>) =>
    [...m]
      .map(([code, v]) => ({ code, pct: equity > 0 ? (v / equity) * 100 : 0 }))
      .filter((x) => x.pct > 0)
      .sort((a, b) => b.pct - a.pct);
  const rest = (list: { pct: number }[]) => (equity > 0 ? Math.max(0, 100 - list.reduce((s, x) => s + x.pct, 0)) : 0);
  const byCountry = ranked(countries);
  const bySector = ranked(sectors);
  const dates = known.map((k) => k.c.date).sort();
  return {
    assets,
    countries: byCountry,
    sectors: bySector,
    unknownCountry: rest(byCountry),
    unknownSector: rest(bySector),
    holdings: [...holdings.values()].sort((a, b) => b.weight - a.weight),
    missing: parts.flatMap((c, i) => (c ? [] : [i])),
    from: dates[0],
    to: dates.at(-1)!,
  };
}
