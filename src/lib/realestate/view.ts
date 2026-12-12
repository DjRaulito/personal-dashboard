import { dayKey } from "@/lib/datetime";
import {
  evaluate,
  priceChange,
  ROI_CLASSES,
  VERDICTS,
  type Evaluation,
  type ListingFacts,
  type PricePoint,
} from "./engine";
import {
  CONDITIONS,
  CONFIDENCES,
  LISTING_STATES,
  listingDataSchema,
  STATUSES,
  type Confidence,
  type ListingData,
  type ListingState,
  type PropertySettings,
  type Status,
} from "./schemas";

// De las filas de la base a lo que pintan las pantallas de Inmuebles.

export interface ListingRecord {
  id: string;
  url: string;
  source: string;
  title: string;
  municipality: string;
  neighborhood: string;
  price_cents: number;
  first_price_cents: number;
  sqm: number | null;
  rooms: number | null;
  confidence: string;
  listing_state: string;
  status: string;
  data: unknown;
  user_notes: string;
  discard_reason: string;
  first_seen_at: string;
  last_checked_at: string;
  removed_at: string | null;
  seen_at: string | null;
  favorite?: boolean;
}

export interface Listing {
  id: string;
  url: string;
  source: string;
  title: string;
  municipality: string;
  neighborhood: string;
  price: number;
  sqm: number | null;
  rooms: number | null;
  confidence: Confidence;
  listingState: ListingState;
  status: Status;
  data: ListingData;
  userNotes: string;
  discardReason: string;
  firstSeenAt: string;
  lastCheckedAt: string;
  /** Ya abierto o marcado como leído */
  seen: boolean;
  favorite: boolean;
}

const oneOf = <T extends string>(values: readonly T[], v: string, fallback: T): T =>
  (values as readonly string[]).includes(v) ? (v as T) : fallback;

export function toListing(r: ListingRecord): Listing {
  return {
    id: r.id,
    url: r.url,
    source: r.source,
    title: r.title,
    municipality: r.municipality,
    neighborhood: r.neighborhood,
    price: Number(r.price_cents),
    sqm: r.sqm == null ? null : Number(r.sqm),
    rooms: r.rooms,
    confidence: oneOf(CONFIDENCES, r.confidence, "media"),
    listingState: oneOf(LISTING_STATES, r.listing_state, "desconocido"),
    status: oneOf(STATUSES, r.status, "nuevo"),
    data: listingDataSchema.parse(r.data ?? {}),
    userNotes: r.user_notes,
    discardReason: r.discard_reason,
    firstSeenAt: r.first_seen_at,
    lastCheckedAt: r.last_checked_at,
    seen: r.seen_at != null,
    favorite: r.favorite === true,
  };
}

export const factsOf = (l: Listing): ListingFacts => ({ price: l.price, sqm: l.sqm, data: l.data });

export interface EvaluatedListing extends Listing {
  ev: Evaluation;
  change: { amount: number; pct: number } | null;
  isNew: boolean;
}

export function evaluateListings(
  listings: Listing[],
  history: Map<string, PricePoint[]>,
  settings: PropertySettings,
  now: Date,
): EvaluatedListing[] {
  const today = dayKey(now);
  return listings
    .map((l) => ({
      ...l,
      ev: evaluate(factsOf(l), settings.assumptions, settings.criteria, l.confidence),
      change: priceChange(history.get(l.id) ?? [], l.price),
      isNew: dayKey(new Date(l.firstSeenAt)) === today,
    }))
    .sort((a, b) => rank(a) - rank(b) || b.ev.score.total - a.ev.score.total);
}

/** Primero los vivos y no descartados; los retirados y descartados al final. */
const rank = (l: EvaluatedListing) => (l.status === "descartado" ? 2 : l.listingState === "retirado" ? 1 : 0);

export interface RunInfo {
  ran_at: string;
  examined: number;
  saved: number;
  summary: string;
}

export interface Summary {
  active: number;
  newToday: number;
  priceDrops: number;
  meeting: number;
  /** ROI con apalancamiento ≥ oportunidad / entre opción y oportunidad (renta conservadora) */
  opportunities: number;
  options: number;
  best: EvaluatedListing | null;
  bestCashflow: EvaluatedListing | null;
  bestRoi: EvaluatedListing | null;
  lastRun: RunInfo | null;
}

const live = (l: EvaluatedListing) => l.listingState !== "retirado" && l.status !== "descartado";

function bestBy(list: EvaluatedListing[], key: (l: EvaluatedListing) => number | null): EvaluatedListing | null {
  let best: EvaluatedListing | null = null;
  let bestValue = -Infinity;
  for (const l of list) {
    const v = key(l);
    if (v != null && v > bestValue) {
      best = l;
      bestValue = v;
    }
  }
  return best;
}

export function summarize(list: EvaluatedListing[], runs: RunInfo[]): Summary {
  const alive = list.filter(live);
  const withData = alive.filter((l) => l.ev.conservative);
  return {
    active: alive.length,
    newToday: alive.filter((l) => l.isNew).length,
    priceDrops: alive.filter((l) => l.change && l.change.amount < 0).length,
    meeting: alive.filter((l) => l.ev.meetsCriteria).length,
    opportunities: alive.filter((l) => l.ev.roiClass === "oportunidad").length,
    options: alive.filter((l) => l.ev.roiClass === "opcion").length,
    best: bestBy(withData, (l) => l.ev.score.total),
    bestCashflow: bestBy(withData, (l) => l.ev.conservative!.cashflowYear),
    bestRoi: bestBy(withData, (l) => l.ev.conservative!.leveragedRoi),
    lastRun: runs[0] ?? null,
  };
}

/** Sin abrir todavía: lo que cuenta el aviso de «sin ver». */
export const isUnseen = (l: EvaluatedListing) => !l.seen && l.status === "nuevo" && l.listingState !== "retirado";

export interface ListingFilters {
  status: Status | "activos" | "todos";
  municipality: string;
  onlyMeeting: boolean;
  onlyUnseen: boolean;
  onlyFavorites: boolean;
}

export function parseFilters(sp: {
  estado?: string;
  municipio?: string;
  cumple?: string;
  sinver?: string;
  favoritos?: string;
}): ListingFilters {
  const status = sp.estado ?? "activos";
  return {
    status: status === "todos" || (STATUSES as readonly string[]).includes(status) ? (status as Status) : "activos",
    municipality: (sp.municipio ?? "").slice(0, 80),
    onlyMeeting: sp.cumple === "1",
    onlyUnseen: sp.sinver === "1",
    onlyFavorites: sp.favoritos === "1",
  };
}

export function filterListings(list: EvaluatedListing[], f: ListingFilters): EvaluatedListing[] {
  return list.filter(
    (l) =>
      (f.status === "todos" || (f.status === "activos" ? live(l) : l.status === f.status)) &&
      (!f.municipality || l.municipality === f.municipality) &&
      (!f.onlyMeeting || l.ev.meetsCriteria) &&
      (!f.onlyUnseen || isUnseen(l)) &&
      (!f.onlyFavorites || l.favorite),
  );
}

// Orden: cualquier columna de la tabla, también en tarjetas

type SortValue = number | string | null | undefined;

interface SortDef {
  label: string;
  /** Dirección al elegirla: lo «mejor» primero */
  dir: SortDir;
  value: (l: EvaluatedListing) => SortValue;
}

export type SortDir = "asc" | "desc";

/** Posición en una lista ordenada de mejor a peor (la mejor vale más). */
const position = <T extends string>(values: readonly T[], v: T | null) =>
  v == null ? null : values.length - values.indexOf(v);

const CONFIDENCE_ORDER = ["alta", "media", "baja"] as const;

export const SORTS = {
  puntos: { label: "Puntos", dir: "desc", value: (l) => l.ev.score.total },
  roi: { label: "ROI apalancado", dir: "desc", value: (l) => l.ev.conservative?.leveragedRoi },
  bruta: { label: "Rentabilidad bruta", dir: "desc", value: (l) => l.ev.conservative?.grossYield },
  cashflow: { label: "Cash flow", dir: "desc", value: (l) => l.ev.conservative?.cashflowMonth },
  precio: { label: "Precio", dir: "asc", value: (l) => l.price },
  m2: { label: "€/m²", dir: "asc", value: (l) => (l.sqm ? l.price / l.sqm : null) },
  clase: { label: "Clase", dir: "desc", value: (l) => position(ROI_CLASSES, l.ev.roiClass) },
  recientes: { label: "Más recientes", dir: "desc", value: (l) => l.firstSeenAt },
  zona: { label: "Zona", dir: "asc", value: (l) => [l.neighborhood, l.municipality].filter(Boolean).join(", ") },
  objetivo: { label: "Precio objetivo", dir: "asc", value: (l) => l.ev.purchasePrice },
  rebaja: { label: "Rebaja necesaria", dir: "asc", value: (l) => l.ev.discountNeeded },
  superficie: { label: "Metros", dir: "desc", value: (l) => l.sqm },
  habitaciones: { label: "Habitaciones", dir: "desc", value: (l) => l.rooms },
  estado: {
    label: "Estado",
    dir: "desc",
    value: (l) => (l.data.condition === "desconocido" ? null : CONDITIONS.indexOf(l.data.condition)),
  },
  alquiler: { label: "Alquiler", dir: "desc", value: (l) => l.data.rent.conservative ?? l.data.rent.base },
  roisin: { label: "ROI sin apalancar", dir: "desc", value: (l) => l.ev.conservative?.unleveragedRoi },
  roitotal: { label: "ROI total", dir: "desc", value: (l) => l.ev.appreciation?.base.totalRoi },
  aportacion: { label: "Aportación", dir: "asc", value: (l) => l.ev.conservative?.contribution },
  caja: { label: "Caja total", dir: "asc", value: (l) => l.ev.conservative?.equity },
  cuota: { label: "Cuota", dir: "asc", value: (l) => l.ev.conservative?.payment },
  estres: { label: "Cash flow al estrés", dir: "desc", value: (l) => l.ev.stressed?.cashflowMonth },
  maximo: { label: "Precio máximo", dir: "desc", value: (l) => l.ev.maxPrice?.max },
  confianza: { label: "Confianza", dir: "desc", value: (l) => position(CONFIDENCE_ORDER, l.confidence) },
  veredicto: { label: "Veredicto", dir: "desc", value: (l) => position(VERDICTS, l.ev.verdict) },
} satisfies Record<string, SortDef>;

export type SortKey = keyof typeof SORTS;

/** Las que se ofrecen en el selector de las tarjetas */
export const CARD_SORTS: SortKey[] = ["puntos", "roi", "bruta", "cashflow", "precio", "m2", "clase", "recientes"];

export interface ListingSort {
  key: SortKey;
  dir: SortDir;
}

export function parseSort(sp: { orden?: string; dir?: string }): ListingSort {
  const key = sp.orden && Object.hasOwn(SORTS, sp.orden) ? (sp.orden as SortKey) : "puntos";
  const dir = sp.dir === "asc" || sp.dir === "desc" ? sp.dir : SORTS[key].dir;
  return { key, dir };
}

/**
 * Ordena por la columna elegida; los que no tienen dato van siempre al final.
 * Con el orden por defecto se respeta el de siempre (descartados y retirados abajo).
 */
export function sortListings(list: EvaluatedListing[], { key, dir }: ListingSort): EvaluatedListing[] {
  const def = SORTS[key];
  const sign = dir === "asc" ? 1 : -1;
  return list
    .map((l, i) => ({ l, i, v: def.value(l) }))
    .sort((a, b) => {
      const an = a.v == null || (typeof a.v === "number" && !Number.isFinite(a.v));
      const bn = b.v == null || (typeof b.v === "number" && !Number.isFinite(b.v));
      if (an || bn) return an === bn ? a.i - b.i : an ? 1 : -1;
      const c =
        typeof a.v === "string" && typeof b.v === "string"
          ? a.v.localeCompare(b.v, "es")
          : (a.v as number) - (b.v as number);
      return c * sign || a.i - b.i;
    })
    .map((x) => x.l);
}

export function municipalities(list: Listing[]): string[] {
  return [...new Set(list.map((l) => l.municipality))].sort((a, b) => a.localeCompare(b, "es"));
}
