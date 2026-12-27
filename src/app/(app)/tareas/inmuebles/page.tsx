import type { Metadata } from "next";
import Link from "next/link";
import { Row, Rows, Scoreboard } from "@/components/scoreboard";
import { clsx } from "clsx";
import { MobileFilters } from "@/components/properties/mobile-filters";
import { date, dateTime, eur, num, pct, tone, VERDICT_TONE } from "@/components/properties/format";
import { QuickActions, SortSelect } from "@/components/properties/listing-controls";
import { Star } from "lucide-react";
import { MarkAllSeenButton } from "@/components/tasks/mark-all-seen";
import { UnreadBadge, UnreadFilter, unreadCard, unreadTitle } from "@/components/tasks/read-state";
import { buttonClass, EmptyState, inputClass, Tile, TileTitle } from "@/components/ui";
import { TableScroll, THead, Td, Th, Tr } from "@/components/kit/table";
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
import { Checkbox } from "@/components/kit/checkbox";

export const metadata: Metadata = { title: "Inmuebles · Finanzas" };
export const dynamic = "force-dynamic";

const PAGE = "/tareas/inmuebles";

type SearchParams = {
  estado?: string;
  municipio?: string;
  cumple?: string;
  sinver?: string;
  favoritos?: string;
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
  const favorites = all.filter((l) => l.favorite).length;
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
  const activeFilters =
    [filters.municipality, filters.onlyMeeting, filters.onlyUnseen, filters.onlyFavorites].filter(Boolean).length +
    (filters.status !== "activos" ? 1 : 0);
  const flipDir = sort.dir === "asc" ? "desc" : "asc";

  return (
    <>
      <section aria-label="Resumen" className="gap-board grid items-start lg:grid-cols-2">
        {best ? (
          <Link
            href={`${PAGE}/${best.id}`}
            className="focus-visible:outline-content rounded-inner block transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            <Scoreboard
              label="Mejor oportunidad"
              value={`${best.ev.score.total} / 100`}
              note={
                <>
                  <span className="block truncate text-base font-semibold">{placeOf(best)}</span>
                  <span className="text-muted narrow block">
                    {eur(best.price)} · ROI {pct(best.ev.conservative?.leveragedRoi)} · bruta{" "}
                    {pct(best.ev.conservative?.grossYield)} · {eur(best.ev.conservative?.cashflowMonth, true)}/mes
                  </span>
                </>
              }
            />
          </Link>
        ) : (
          <Scoreboard
            label="Mejor oportunidad"
            value="—"
            note={<span className="text-muted">Ningún piso tiene todavía una renta estimada.</span>}
          />
        )}
        <Rows className="border-border border-t" label="Cómo va la búsqueda">
          <Row
            label="Oportunidades"
            hint={`ROI ≥ ${num(data.settings.criteria.roi_opportunity_pct, 1)} % · ${summary.meeting} cumplen todo`}
            value={summary.opportunities}
            note={`de ${summary.active} activos`}
          />
          <Row
            label="Opciones"
            hint={`ROI ≥ ${num(data.settings.criteria.roi_option_pct, 1)}\u00a0%`}
            value={summary.options}
            note={`${summary.priceDrops} con rebaja`}
          />
          <Row
            label="Última búsqueda"
            hint={
              summary.lastRun
                ? `${summary.lastRun.examined} examinados · ${summary.lastRun.saved} guardados`
                : "La tarea aún no ha enviado ningún resumen"
            }
            value={summary.lastRun ? dateTime(summary.lastRun.ran_at) : "—"}
            note={`${summary.newToday} ${summary.newToday === 1 ? "nuevo" : "nuevos"} hoy`}
          />
        </Rows>
      </section>

      {summary.lastRun?.summary && <p className="text-muted text-sm">{summary.lastRun.summary}</p>}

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
          <MobileFilters active={activeFilters}>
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
                <Checkbox
                  name="cumple"
                  value="1"
                  defaultChecked={filters.onlyMeeting}
                  className="accent-finance h-4 w-4"
                />
                Solo los que cumplen todo
              </label>
              <label className="flex items-center gap-2 py-1 text-sm sm:py-2.5">
                <Checkbox
                  name="sinver"
                  value="1"
                  defaultChecked={filters.onlyUnseen}
                  className="accent-finance h-4 w-4"
                />
                Solo sin leer
              </label>
              <label className="flex items-center gap-2 py-1 text-sm sm:py-2.5">
                <Checkbox
                  name="favoritos"
                  value="1"
                  defaultChecked={filters.onlyFavorites}
                  className="accent-finance h-4 w-4"
                />
                Solo favoritos
              </label>
              <button type="submit" className={clsx(buttonClass.secondary, "col-span-2 sm:col-auto")}>
                Filtrar
              </button>
            </form>
          </MobileFilters>
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <UnreadFilter
              count={unread}
              active={filters.onlyUnseen}
              href={pageHref(sp, { sinver: filters.onlyUnseen ? undefined : "1" })}
            />
            {favorites > 0 && (
              <Link
                href={pageHref(sp, { favoritos: filters.onlyFavorites ? undefined : "1" })}
                aria-pressed={filters.onlyFavorites}
                className={clsx(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                  filters.onlyFavorites
                    ? "bg-selected text-on-selected"
                    : "bg-surface-2 text-attention hover:text-text",
                )}
              >
                <Star aria-hidden="true" className="h-3.5 w-3.5" fill="currentColor" />
                {favorites} {favorites === 1 ? "favorito" : "favoritos"}
              </Link>
            )}
            <nav aria-label="Vista" className="bg-surface-2 rounded-inner flex p-1">
              {(["tarjetas", "tabla"] as const).map((v) => (
                <Link
                  key={v}
                  href={viewHref(v)}
                  aria-current={(v === "tabla") === table ? "page" : undefined}
                  className={clsx(
                    "inline-flex items-center rounded-[9px] px-3 py-1 text-xs font-medium capitalize transition-colors duration-150 pointer-coarse:min-h-10",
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
            {filters.onlyUnseen && unread === 0
              ? "Ya has leído todos los pisos."
              : filters.onlyFavorites && favorites === 0
                ? "Aún no tienes favoritos: toca la estrella de un piso."
                : "Ningún piso con estos filtros."}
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
      {isUnseen(l) && <UnreadBadge />}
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
    <article
      className={clsx(
        "card flex h-full min-w-0 flex-col transition-transform duration-200 hover:-translate-y-1 motion-reduce:hover:translate-y-0",
        unreadCard(unseen),
        (l.status === "descartado" || l.listingState === "retirado") && "opacity-60",
      )}
    >
      <Link
        href={`${PAGE}/${l.id}`}
        className="rounded-inner focus-visible:outline-content flex flex-1 flex-col gap-3 p-(--pad) pb-2 focus-visible:outline-2 focus-visible:outline-offset-2 sm:gap-4 sm:pb-3"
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
            <p className={clsx("truncate", unreadTitle(unseen))}>{placeOf(l)}</p>
            <p className="text-muted truncate text-sm">
              {[l.sqm && `${num(l.sqm)} m²`, l.rooms != null && `${l.rooms} hab.`, l.source]
                .filter(Boolean)
                .join(" · ")}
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
      <div className="border-border mx-(--pad) flex items-center justify-between gap-2 border-t py-1.5">
        <span className="text-muted truncate text-xs">
          {l.status === "nuevo" ? "Sin decidir" : STATUS_LABELS[l.status]}
          {l.status === "descartado" && l.discardReason ? ` · ${l.discardReason}` : ""}
        </span>
        <QuickActions id={l.id} status={l.status} favorite={l.favorite} />
      </div>
    </article>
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
    ["Acciones", null],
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
    <Tile>
      <TableScroll minWidth={1800} caption="Ranking de pisos con sus números (renta conservadora)">
        <THead>
          {head.map(([h, key], i) => {
            const active = key != null && sort?.key === key;
            const dir = active ? (sort?.dir ?? false) : false;
            return (
              <Th
                key={h}
                align={i > 2 ? "right" : "left"}
                hideBelow={h === "Acciones" ? "sm" : undefined}
                sort={
                  key
                    ? {
                        dir,
                        href: href({ orden: key, dir: active ? (dir === "asc" ? "desc" : "asc") : SORTS[key].dir }),
                      }
                    : undefined
                }
              >
                {h}
              </Th>
            );
          })}
          {/* En el móvil las acciones van al final: primero se ven los números */}
          <Th className="sm:hidden">Acciones</Th>
        </THead>
        <tbody>
          {list.map((l, i) => {
            const b = l.ev.conservative;
            const rent = l.data.rent;
            const appr = l.ev.appreciation?.base;
            const unseen = isUnseen(l);
            return (
              <Tr key={l.id}>
                <Td className="text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    {unseen && <span aria-hidden className="bg-content h-2 w-2 rounded-full" />}
                    {i + 1}
                  </span>
                </Td>
                <Td rowHeader className="max-w-40 font-normal sm:max-w-56">
                  <Link
                    href={`${PAGE}/${l.id}`}
                    className={clsx("block truncate hover:underline", unseen ? "font-bold" : "font-medium")}
                  >
                    {placeOf(l)}
                    {unseen && <span className="sr-only"> (sin leer)</span>}
                  </Link>
                  <a href={l.url} target="_blank" rel="noreferrer" className="text-muted text-xs hover:underline">
                    {l.source || "anuncio"} ↗
                  </a>
                </Td>
                <Td hideBelow="sm" className="py-1">
                  <QuickActions id={l.id} status={l.status} favorite={l.favorite} />
                </Td>
                <Td align="right" className="font-semibold">
                  {eur(l.price)}
                </Td>
                <Td align="right">{l.ev.purchasePrice !== l.price ? eur(l.ev.purchasePrice) : "—"}</Td>
                <Td align="right">
                  {l.ev.discountNeeded ? `${eur(l.ev.discountNeeded)} (${pct(l.ev.discountNeeded / l.price, 0)})` : "—"}
                </Td>
                <Td align="right">{num(l.sqm)}</Td>
                <Td align="right">{l.sqm ? eur(l.price / l.sqm) : "—"}</Td>
                <Td align="right">{num(l.rooms)}</Td>
                <Td align="right">{l.data.condition === "desconocido" ? "—" : CONDITION_LABELS[l.data.condition]}</Td>
                <Td align="right">
                  {eur(rent.conservative)} / {eur(rent.base)}
                </Td>
                <Td align="right">{pct(b?.grossYield)}</Td>
                <Td align="right">
                  {pct(b?.leveragedRoi)} / {pct(l.ev.base?.leveragedRoi)}
                </Td>
                <Td align="right">{pct(b?.unleveragedRoi)}</Td>
                <Td align="right">{appr ? `${eur(appr.yearly)} / ${pct(appr.totalRoi)}` : "—"}</Td>
                <Td align="right">{eur(b?.contribution)}</Td>
                <Td align="right">{eur(b?.equity)}</Td>
                <Td align="right">{eur(b?.payment)}</Td>
                <Td align="right" className={tone(b?.cashflowMonth)}>
                  {eur(b?.cashflowMonth, true)}
                </Td>
                <Td align="right" className={tone(l.ev.stressed?.cashflowMonth)}>
                  {eur(l.ev.stressed?.cashflowMonth, true)}
                </Td>
                <Td align="right">{eur(l.ev.maxPrice?.max)}</Td>
                <Td align="right">{l.ev.roiClass ? ROI_CLASS_LABELS[l.ev.roiClass] : "—"}</Td>
                <Td align="right" className="font-semibold">
                  {l.ev.score.total}
                </Td>
                <Td align="right" className="capitalize">
                  {l.confidence}
                </Td>
                <Td align="right" className={VERDICT_TONE[l.ev.verdict].text}>
                  {VERDICT_LABELS[l.ev.verdict]}
                </Td>
                <Td className="py-1 sm:hidden">
                  <QuickActions id={l.id} status={l.status} favorite={l.favorite} />
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </TableScroll>
    </Tile>
  );
}
