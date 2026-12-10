import type { Metadata } from "next";
import Link from "next/link";
import { clsx } from "clsx";
import { date, dateTime, eur, num, pct, tone, VERDICT_TONE } from "@/components/properties/format";
import { SortSelect } from "@/components/properties/listing-controls";
import { MarkAllSeenButton } from "@/components/tasks/mark-all-seen";
import { buttonClass, EmptyState, inputClass, Tile, TileTitle } from "@/components/ui";
import { ROI_CLASS_LABELS, VERDICT_LABELS, type RoiClass } from "@/lib/realestate/engine";
import { CONDITION_LABELS, STATUS_LABELS, STATUSES } from "@/lib/realestate/schemas";
import { getProperties } from "@/lib/realestate/server";
import {
  CARD_SORTS,
  evaluateListings,
  filterListings,
  isUnseen,
  municipalities,
  parseFilters,
  parseSort,
  SORTS,
  sortListings,
  summarize,
  type EvaluatedListing,
  type ListingSort,
  type SortKey,
} from "@/lib/realestate/view";
import { Select } from "@/components/kit/select";

export const metadata: Metadata = { title: "Inmuebles · Finanzas" };
export const dynamic = "force-dynamic";

const PAGE = "/tareas/inmuebles";

type SearchParams = {
  estado?: string;
  municipio?: string;
  cumple?: string;
  sinver?: string;
  vista?: string;
  orden?: string;
  dir?: string;
};

/** Enlace a esta misma página cambiando solo algunos parámetros. */
function pageHref(sp: SearchParams, patch: Partial<SearchParams>) {
  const merged: Record<string, string | undefined> = { ...sp, ...patch };
  const q = new URLSearchParams(Object.entries(merged).filter((e): e is [string, string] => Boolean(e[1])));
  const s = q.toString();
  return s ? `${PAGE}?${s}` : PAGE;
}

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const data = await getProperties();
  const all = evaluateListings(data.listings, data.history, data.settings, new Date());
  const filters = parseFilters(sp);
  const sort = parseSort(sp);
  // Sin orden elegido se mantiene el de siempre: puntos, con descartados y retirados al final
  const filtered = filterListings(all, filters);
  const list = sp.orden ? sortListings(filtered, sort) : filtered;
  const summary = summarize(all, data.runs);
  const table = sp.vista === "tabla";
  const unread = all.filter(isUnseen).length;
  const sortOptions = (CARD_SORTS.includes(sort.key) ? CARD_SORTS : [sort.key, ...CARD_SORTS]).map((k) => ({
    value: k,
    label: SORTS[k].label,
  }));

  if (all.length === 0) {
    return (
      <Tile>
        <TileTitle>Inmuebles</TileTitle>
        <EmptyState>
          Aún no hay pisos. Conecta tu tarea diaria de Cowork y los anuncios aparecerán aquí con sus números.
        </EmptyState>
        <div className="flex justify-center">
          <Link href={`${PAGE}/ajustes`} className={buttonClass.primary}>
            Configurar y conectar
          </Link>
        </div>
      </Tile>
    );
  }

  const best = summary.best;
  const viewHref = (vista: "tarjetas" | "tabla") => pageHref(sp, { vista: vista === "tabla" ? "tabla" : undefined });
  const flipDir = sort.dir === "asc" ? "desc" : "asc";

  return (
    <>
      <section aria-label="Resumen" className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {best ? (
          <Link
            href={`${PAGE}/${best.id}`}
            className="rounded-tile bg-surface border-border focus-visible:outline-text border p-6 transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:hover:translate-y-0 sm:col-span-2"
          >
            <p className="text-sm font-semibold">Mejor oportunidad</p>
            <p className="font-display mt-3 text-4xl leading-none font-extrabold">
              {best.ev.score.total}
              <span className="text-lg font-bold"> / 100</span>
            </p>
            <p className="mt-3 truncate font-semibold">{placeOf(best)}</p>
            <p className="mt-1 text-sm font-medium tabular-nums">
              {eur(best.price)} · ROI {pct(best.ev.conservative?.leveragedRoi)} · bruta{" "}
              {pct(best.ev.conservative?.grossYield)} · {eur(best.ev.conservative?.cashflowMonth, true)}/mes
            </p>
          </Link>
        ) : (
          <Tile className="sm:col-span-2">
            <p className="text-muted text-sm">Mejor oportunidad</p>
            <p className="text-muted mt-3">Ningún piso tiene todavía una renta estimada.</p>
          </Tile>
        )}
        <Tile>
          <p className="text-muted text-sm">Oportunidades · opciones</p>
          <p className="font-display mt-3 text-4xl font-extrabold tabular-nums">
            {summary.opportunities}
            <span className="text-muted text-lg font-bold"> · {summary.options}</span>
            <span className="text-muted text-lg font-bold"> de {summary.active}</span>
          </p>
          <p className="text-muted mt-1 text-sm">
            ROI ≥ {num(data.settings.criteria.roi_opportunity_pct, 1)} % / ≥{" "}
            {num(data.settings.criteria.roi_option_pct, 1)} % · {summary.meeting} cumplen todo
          </p>
          <p className="text-muted mt-1 text-sm">
            {summary.newToday} nuevos hoy · {summary.priceDrops} con rebaja
          </p>
        </Tile>
        <Tile>
          <p className="text-muted text-sm">Última búsqueda</p>
          {summary.lastRun ? (
            <>
              <p className="font-display mt-3 text-2xl font-extrabold">{dateTime(summary.lastRun.ran_at)}</p>
              <p className="text-muted mt-1 text-sm tabular-nums">
                {summary.lastRun.examined} examinados · {summary.lastRun.saved} guardados
              </p>
            </>
          ) : (
            <p className="text-muted mt-3 text-sm">La tarea aún no ha enviado ningún resumen.</p>
          )}
        </Tile>
      </section>

      {summary.lastRun?.summary && (
        <p className="bg-surface rounded-inner border-border text-muted border px-4 py-3 text-sm">
          {summary.lastRun.summary}
        </p>
      )}

      {(summary.bestCashflow || summary.bestRoi) && (
        <ul className="flex flex-wrap gap-2 text-sm">
          {summary.bestCashflow && (
            <li>
              <Link
                href={`${PAGE}/${summary.bestCashflow.id}`}
                className="bg-surface-2 hover:bg-border rounded-full px-3 py-1"
              >
                Mejor cash flow: {placeOf(summary.bestCashflow)} (
                {eur(summary.bestCashflow.ev.conservative?.cashflowMonth, true)}
                /mes)
              </Link>
            </li>
          )}
          {summary.bestRoi && (
            <li>
              <Link
                href={`${PAGE}/${summary.bestRoi.id}`}
                className="bg-surface-2 hover:bg-border rounded-full px-3 py-1"
              >
                Mejor ROI: {placeOf(summary.bestRoi)} ({pct(summary.bestRoi.ev.conservative?.leveragedRoi)})
              </Link>
            </li>
          )}
        </ul>
      )}

      <Tile>
        <div className="flex min-w-0 flex-wrap items-end gap-3">
          <form
            key={JSON.stringify(sp)}
            method="get"
            className="grid w-full grid-cols-2 items-end gap-3 sm:flex sm:w-auto sm:flex-wrap"
          >
            {table && <input type="hidden" name="vista" value="tabla" />}
            <input type="hidden" name="dir" defaultValue={sp.dir ?? ""} />
            <div className="col-span-2 flex flex-col gap-1.5 text-sm">
              <label htmlFor="orden" className="text-muted">
                Ordenar por
              </label>
              <div className="flex gap-1.5">
                <SortSelect id="orden" value={sort.key} options={sortOptions} className={inputClass} />
                <Link
                  href={pageHref(sp, { orden: sort.key, dir: flipDir })}
                  aria-label={
                    sort.dir === "asc"
                      ? "De menor a mayor. Cambiar a de mayor a menor"
                      : "De mayor a menor. Cambiar a de menor a mayor"
                  }
                  title={sort.dir === "asc" ? "De menor a mayor" : "De mayor a menor"}
                  className={clsx(buttonClass.secondary, "shrink-0 px-3 tabular-nums")}
                >
                  {sort.dir === "asc" ? "↑" : "↓"}
                </Link>
              </div>
            </div>
            <label className="flex min-w-0 flex-col gap-1.5 text-sm">
              <span className="text-muted">Estado</span>
              <Select name="estado" defaultValue={filters.status} className={inputClass}>
                <option value="activos">En juego</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
                <option value="todos">Todos</option>
              </Select>
            </label>
            <label className="flex min-w-0 flex-col gap-1.5 text-sm">
              <span className="text-muted">Municipio</span>
              <Select name="municipio" defaultValue={filters.municipality} className={inputClass}>
                <option value="">Todos</option>
                {municipalities(all).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
            </label>
            <label className="flex items-center gap-2 py-1 text-sm sm:py-2.5">
              <input
                type="checkbox"
                name="cumple"
                value="1"
                defaultChecked={filters.onlyMeeting}
                className="accent-finance h-4 w-4"
              />
              Solo los que cumplen todo
            </label>
            <label className="flex items-center gap-2 py-1 text-sm sm:py-2.5">
              <input
                type="checkbox"
                name="sinver"
                value="1"
                defaultChecked={filters.onlyUnseen}
                className="accent-finance h-4 w-4"
              />
              Solo sin ver
            </label>
            <button type="submit" className={clsx(buttonClass.secondary, "col-span-2 sm:col-auto")}>
              Filtrar
            </button>
          </form>
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            {unread > 0 && (
              <Link
                href={pageHref(sp, { sinver: filters.onlyUnseen ? undefined : "1" })}
                aria-pressed={filters.onlyUnseen}
                className={clsx(
                  "inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors duration-150",
                  filters.onlyUnseen ? "bg-content text-ink" : "bg-surface-2 text-text hover:bg-border",
                )}
              >
                <span
                  aria-hidden
                  className={clsx("h-2 w-2 rounded-full", filters.onlyUnseen ? "bg-ink" : "bg-content")}
                />
                {unread} sin ver
              </Link>
            )}
            <nav aria-label="Vista" className="bg-surface-2 flex rounded-full p-1">
              {(["tarjetas", "tabla"] as const).map((v) => (
                <Link
                  key={v}
                  href={viewHref(v)}
                  aria-current={(v === "tabla") === table ? "page" : undefined}
                  className={clsx(
                    "rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors duration-150",
                    (v === "tabla") === table ? "bg-selected text-on-selected" : "text-muted hover:text-text",
                  )}
                >
                  {v}
                </Link>
              ))}
            </nav>
            <MarkAllSeenButton slug="inmuebles" count={unread} />
            <Link href={`${PAGE}/ajustes`} className={buttonClass.secondary}>
              Criterios y conexión
            </Link>
          </div>
        </div>
      </Tile>

      {list.length === 0 ? (
        <Tile>
          <EmptyState>
            {filters.onlyUnseen && unread === 0 ? "Ya has visto todos los pisos." : "Ningún piso con estos filtros."}
          </EmptyState>
        </Tile>
      ) : table ? (
        <ListingTable list={list} sort={sp.orden ? sort : null} href={(p) => pageHref(sp, p)} />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:gap-3.5 lg:grid-cols-2">
          {list.map((l, i) => (
            <li key={l.id} className="min-w-0">
              <ListingCard
                l={l}
                rank={i + 1}
                grossMin={data.settings.criteria.gross_min_pct}
                maxContribution={data.settings.criteria.max_equity_eur * 100}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const placeOf = (l: EvaluatedListing) => [l.neighborhood, l.municipality].filter(Boolean).join(", ");

const CLASS_TONE: Record<RoiClass, string> = {
  oportunidad: "bg-finance text-ink",
  opcion: "bg-surface-2 text-finance",
  fuera: "bg-surface-2 text-muted",
};

function Badges({ l }: { l: EvaluatedListing }) {
  const v = VERDICT_TONE[l.ev.verdict];
  return (
    <div className="flex flex-wrap gap-1.5 text-xs font-medium">
      {isUnseen(l) && (
        <span className="bg-content text-ink inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold">
          <span aria-hidden className="bg-ink h-1.5 w-1.5 rounded-full" />
          Sin ver
        </span>
      )}
      {l.ev.roiClass && l.ev.roiClass !== "fuera" && (
        <span className={clsx("rounded-full px-2.5 py-0.5", CLASS_TONE[l.ev.roiClass])}>
          {ROI_CLASS_LABELS[l.ev.roiClass]}
        </span>
      )}
      <span className={clsx("bg-surface-2 rounded-full px-2.5 py-0.5", v.text)}>{VERDICT_LABELS[l.ev.verdict]}</span>
      {l.isNew && <span className="bg-surface-2 text-content rounded-full px-2.5 py-0.5">Nuevo hoy</span>}
      {l.change && l.change.amount < 0 && (
        <span className="bg-surface-2 text-finance rounded-full px-2.5 py-0.5 tabular-nums">
          Rebaja {pct(l.change.pct, 0)}
        </span>
      )}
      {l.listingState === "retirado" && (
        <span className="bg-surface-2 text-muted rounded-full px-2.5 py-0.5">Retirado</span>
      )}
      {l.status !== "nuevo" && (
        <span className="bg-surface-2 text-muted rounded-full px-2.5 py-0.5">{STATUS_LABELS[l.status]}</span>
      )}
      {l.confidence === "baja" && (
        <span className="bg-surface-2 text-attention rounded-full px-2.5 py-0.5">Confianza baja</span>
      )}
    </div>
  );
}

function ListingCard({
  l,
  rank,
  grossMin,
  maxContribution,
}: {
  l: EvaluatedListing;
  rank: number;
  grossMin: number;
  maxContribution: number;
}) {
  // Todo con renta conservadora: es la que clasifica
  const b = l.ev.conservative;
  const target = l.ev.purchasePrice !== l.price ? l.ev.purchasePrice : null;
  const unseen = isUnseen(l);
  // En el móvil van los cuatro en una fila con etiquetas cortas
  const stats: { label: string; short: string; value: string; className?: string }[] = [
    {
      label: "ROI apalancado",
      short: "ROI",
      value: pct(b?.leveragedRoi),
      className: l.ev.roiClass === "fuera" ? "text-expense" : l.ev.roiClass ? "text-finance" : undefined,
    },
    {
      label: "Bruta",
      short: "Bruta",
      value: pct(b?.grossYield),
      className: b && b.grossYield * 100 >= grossMin ? "text-finance" : undefined,
    },
    {
      label: "Cash flow/mes",
      short: "CF/mes",
      value: eur(b?.cashflowMonth, true),
      className: tone(b?.cashflowMonth),
    },
    {
      label: "Aportación",
      short: "Aport.",
      value: eur(b?.contribution),
      className: b && b.contribution > maxContribution ? "text-expense" : undefined,
    },
  ];
  return (
    <Link
      href={`${PAGE}/${l.id}`}
      className={clsx(
        "rounded-tile bg-surface focus-visible:outline-content flex h-full min-w-0 flex-col gap-3 border p-4 transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:hover:translate-y-0 sm:gap-4 sm:p-5",
        unseen ? "border-content/70 ring-content/25 ring-1" : "border-border",
        (l.status === "descartado" || l.listingState === "retirado") && "opacity-60",
      )}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <div className="bg-surface-2 rounded-inner relative flex h-12 w-12 shrink-0 flex-col items-center justify-center sm:h-14 sm:w-14">
          {unseen && (
            <span
              aria-hidden
              className="bg-content ring-surface absolute -top-1 -right-1 h-3 w-3 rounded-full ring-2"
            />
          )}
          <span className="font-display text-lg leading-none font-extrabold tabular-nums sm:text-xl">
            {l.ev.score.total}
          </span>
          <span className="text-muted text-[10px]">#{rank}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className={clsx("truncate", unseen ? "font-bold" : "font-semibold")}>{placeOf(l)}</p>
          <p className="text-muted truncate text-sm">
            {[l.sqm && `${num(l.sqm)} m²`, l.rooms != null && `${l.rooms} hab.`, l.source].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-lg font-extrabold whitespace-nowrap tabular-nums sm:text-xl">
            {eur(l.price)}
          </p>
          {target && <p className="text-muted text-xs tabular-nums">objetivo {eur(target)}</p>}
          {l.sqm && <p className="text-muted text-xs tabular-nums">{eur(l.price / l.sqm)}/m²</p>}
        </div>
      </div>
      <Badges l={l} />
      <dl className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {stats.map((s) => (
          <div key={s.label} className="bg-surface-2 rounded-inner min-w-0 px-2 py-1.5 sm:px-3 sm:py-2">
            <dt className="text-muted truncate text-[11px] sm:text-xs">
              <span className="sm:hidden">{s.short}</span>
              <span className="hidden sm:inline">{s.label}</span>
            </dt>
            <dd
              className={clsx(
                "mt-0.5 truncate text-[13px] font-semibold whitespace-nowrap tabular-nums sm:text-sm",
                s.className,
              )}
            >
              {s.value}
            </dd>
          </div>
        ))}
      </dl>
      {l.ev.discountNeeded != null && l.ev.discountNeeded > 0 && l.ev.maxPrice && (
        <p className="text-muted text-xs tabular-nums">
          Precio máximo {eur(l.ev.maxPrice.max)}: falta una rebaja de {eur(l.ev.discountNeeded)} (
          {pct(l.ev.discountNeeded / l.price, 0)}).
        </p>
      )}
      <p className="text-muted mt-auto text-xs">
        <span className="sm:hidden">
          Renta cons.{b ? ` ${eur(b.rent)}/mes` : " —"} · caja {eur(b?.equity)} · desde el {date(l.firstSeenAt)}
        </span>
        <span className="hidden sm:inline">
          Renta conservadora{b ? ` ${eur(b.rent)}/mes` : ""} · caja total {eur(b?.equity)} · visto por primera vez el{" "}
          {date(l.firstSeenAt)}
        </span>
      </p>
    </Link>
  );
}

function ListingTable({
  list,
  sort,
  href,
}: {
  list: EvaluatedListing[];
  /** null: orden por defecto, sin columna marcada */
  sort: ListingSort | null;
  href: (p: Partial<SearchParams>) => string;
}) {
  const head: [string, SortKey | null][] = [
    ["#", null],
    ["Zona", "zona"],
    ["Precio", "precio"],
    ["Objetivo", "objetivo"],
    ["Rebaja necesaria", "rebaja"],
    ["m²", "superficie"],
    ["€/m²", "m2"],
    ["Hab.", "habitaciones"],
    ["Estado", "estado"],
    ["Alquiler cons. / base", "alquiler"],
    ["Bruta", "bruta"],
    ["ROI apal. cons. / base", "roi"],
    ["ROI sin apal.", "roisin"],
    ["Reval. base / ROI total", "roitotal"],
    ["Aportación", "aportacion"],
    ["Caja total", "caja"],
    ["Cuota", "cuota"],
    ["CF/mes", "cashflow"],
    ["CF al estrés", "estres"],
    ["Precio máx.", "maximo"],
    ["Clase", "clase"],
    ["Puntos", "puntos"],
    ["Confianza", "confianza"],
    ["Veredicto", "veredicto"],
  ];
  return (
    <Tile className="p-0 sm:p-0">
      <div className="relative overflow-x-auto p-4 sm:p-6">
        <table className="w-full min-w-[1800px] text-sm">
          <caption className="sr-only">Ranking de pisos con sus números (renta conservadora)</caption>
          <thead className="text-muted text-left">
            <tr>
              {head.map(([h, key], i) => {
                const active = key != null && sort?.key === key;
                const dir = active ? (sort?.dir ?? null) : null;
                return (
                  <th
                    key={h}
                    scope="col"
                    aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                    className={clsx("py-2 pr-3 font-medium", i > 1 && "text-right")}
                  >
                    {key ? (
                      <Link
                        href={href({
                          orden: key,
                          dir: active ? (dir === "asc" ? "desc" : "asc") : SORTS[key].dir,
                        })}
                        scroll={false}
                        className={clsx(
                          "hover:text-text inline-flex items-center gap-1 whitespace-nowrap",
                          active && "text-text font-semibold",
                        )}
                      >
                        {h}
                        <span aria-hidden className={clsx("text-[10px]", !active && "opacity-0")}>
                          {dir === "asc" ? "▲" : "▼"}
                        </span>
                      </Link>
                    ) : (
                      h
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {list.map((l, i) => {
              const b = l.ev.conservative;
              const rent = l.data.rent;
              const appr = l.ev.appreciation?.base;
              const unseen = isUnseen(l);
              return (
                <tr key={l.id} className="border-border border-t tabular-nums">
                  <td className="text-muted py-2.5 pr-3">
                    <span className="inline-flex items-center gap-1.5">
                      {unseen && <span aria-hidden className="bg-content h-2 w-2 rounded-full" />}
                      {i + 1}
                    </span>
                  </td>
                  <td className="max-w-56 py-2.5 pr-3">
                    <Link
                      href={`${PAGE}/${l.id}`}
                      className={clsx("block truncate hover:underline", unseen ? "font-bold" : "font-medium")}
                    >
                      {placeOf(l)}
                      {unseen && <span className="sr-only"> (sin ver)</span>}
                    </Link>
                    <a href={l.url} target="_blank" rel="noreferrer" className="text-muted text-xs hover:underline">
                      {l.source || "anuncio"} ↗
                    </a>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-semibold">{eur(l.price)}</td>
                  <td className="py-2.5 pr-3 text-right">
                    {l.ev.purchasePrice !== l.price ? eur(l.ev.purchasePrice) : "—"}
                  </td>
                  <td className="py-2.5 pr-3 text-right">
                    {l.ev.discountNeeded
                      ? `${eur(l.ev.discountNeeded)} (${pct(l.ev.discountNeeded / l.price, 0)})`
                      : "—"}
                  </td>
                  <td className="py-2.5 pr-3 text-right">{num(l.sqm)}</td>
                  <td className="py-2.5 pr-3 text-right">{l.sqm ? eur(l.price / l.sqm) : "—"}</td>
                  <td className="py-2.5 pr-3 text-right">{num(l.rooms)}</td>
                  <td className="py-2.5 pr-3 text-right">
                    {l.data.condition === "desconocido" ? "—" : CONDITION_LABELS[l.data.condition]}
                  </td>
                  <td className="py-2.5 pr-3 text-right">
                    {eur(rent.conservative)} / {eur(rent.base)}
                  </td>
                  <td className="py-2.5 pr-3 text-right">{pct(b?.grossYield)}</td>
                  <td className="py-2.5 pr-3 text-right">
                    {pct(b?.leveragedRoi)} / {pct(l.ev.base?.leveragedRoi)}
                  </td>
                  <td className="py-2.5 pr-3 text-right">{pct(b?.unleveragedRoi)}</td>
                  <td className="py-2.5 pr-3 text-right">
                    {appr ? `${eur(appr.yearly)} / ${pct(appr.totalRoi)}` : "—"}
                  </td>
                  <td className="py-2.5 pr-3 text-right">{eur(b?.contribution)}</td>
                  <td className="py-2.5 pr-3 text-right">{eur(b?.equity)}</td>
                  <td className="py-2.5 pr-3 text-right">{eur(b?.payment)}</td>
                  <td className={clsx("py-2.5 pr-3 text-right", tone(b?.cashflowMonth))}>
                    {eur(b?.cashflowMonth, true)}
                  </td>
                  <td className={clsx("py-2.5 pr-3 text-right", tone(l.ev.stressed?.cashflowMonth))}>
                    {eur(l.ev.stressed?.cashflowMonth, true)}
                  </td>
                  <td className="py-2.5 pr-3 text-right">{eur(l.ev.maxPrice?.max)}</td>
                  <td className="py-2.5 pr-3 text-right">{l.ev.roiClass ? ROI_CLASS_LABELS[l.ev.roiClass] : "—"}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold">{l.ev.score.total}</td>
                  <td className="py-2.5 pr-3 text-right capitalize">{l.confidence}</td>
                  <td className={clsx("py-2.5 text-right whitespace-nowrap", VERDICT_TONE[l.ev.verdict].text)}>
                    {VERDICT_LABELS[l.ev.verdict]}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Tile>
  );
}
