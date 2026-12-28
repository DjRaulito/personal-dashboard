"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { MoreHorizontal, Plus } from "lucide-react";
import { Row, Rows, Scoreboard } from "@/components/scoreboard";
import { EmptyState } from "@/components/ui";
import { Fab } from "@/components/kit/fab";
import { Menu } from "@/components/kit/menu";
import { Segmented } from "@/components/kit/segmented";
import { TableScroll, THead, Td, Th, Tr } from "@/components/kit/table";
import { assetPnl, boardSummary, sortBoard, type BoardAsset, type BoardSortKey } from "@/lib/investments/board";
import { trendClass } from "@/lib/trend";
import { day, eur, num, pct } from "./format";
import { manageItems, tradeItems, usePositionDialogs, type PositionActions } from "./position-dialogs";

/** Qué B/P enseñan las filas de posiciones abiertas. */
type PnlMode = "day" | "open";

type Sort = { key: BoardSortKey; dir: "asc" | "desc" };
type Tab = "open" | "closed";
const DEFAULT_SORT: Record<Tab, Sort> = { open: { key: "pnl", dir: "desc" }, closed: { key: "closedOn", dir: "desc" } };
const SORT_STORAGE = "posiciones:orden";

/** Lista de posiciones (abiertas y cerradas) con su menú y los formularios. Cada una abre su página. */
export function PositionsBoard({
  assets,
  today,
  initialTab,
  children,
}: {
  assets: BoardAsset[];
  today: string;
  initialTab: Tab;
  /** Entre la cifra principal y la lista: acciones de la cartera y reparto. */
  children?: ReactNode;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [mode, setMode] = useState<PnlMode>("open");
  const [sorts, setSorts] = useState<Record<Tab, Sort>>(DEFAULT_SORT);
  // El orden y el interruptor se recuerdan en este navegador
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SORT_STORAGE) ?? "null");
      if (saved?.sorts) setSorts({ ...DEFAULT_SORT, ...saved.sorts });
      if (saved?.mode === "day" || saved?.mode === "open") setMode(saved.mode);
    } catch {}
  }, []);
  const remember = (next: { sorts?: Record<Tab, Sort>; mode?: PnlMode }) => {
    try {
      localStorage.setItem(SORT_STORAGE, JSON.stringify({ sorts: next.sorts ?? sorts, mode: next.mode ?? mode }));
    } catch {}
  };
  const changeMode = (m: PnlMode) => {
    setMode(m);
    remember({ mode: m });
  };
  const { actionsFor, dialogs, newTrade } = usePositionDialogs({ assets, today });
  const open = assets.filter((a) => a.open);
  const closed = assets
    .filter((a) => !a.open && a.operations.length > 0)
    .sort((x, y) => (y.closedOn ?? "").localeCompare(x.closedOn ?? ""));
  const sort = sorts[tab];
  const changeSort = (next: Sort) => {
    const all = { ...sorts, [tab]: next };
    setSorts(all);
    remember({ sorts: all });
  };
  const pnlLabel = tab === "closed" ? "B/P cerradas" : mode === "day" ? "B/P diario" : "B/P abiertas";
  const list = sortBoard(tab === "open" ? open : closed, sort.key, sort.dir, mode);
  const summary = boardSummary(assets);
  const lines: [string, { eur: number; pct: number | null }][] =
    tab === "open"
      ? [
          ["B/P diario", summary.day],
          ["B/P abiertas", summary.open],
        ]
      : [
          ["B/P totales", summary.total],
          ["B/P cerradas", summary.closed],
        ];

  return (
    <section aria-labelledby="posiciones" className="min-w-0">
      <h2 id="posiciones" className="sr-only">
        Posiciones
      </h2>
      <div className="grid items-end gap-x-10 gap-y-3 lg:grid-cols-2">
        <Scoreboard label="Valor de mercado" value={eur(summary.valueEur)} />
        <Rows className="border-border border-t" label="B/P (beneficio o pérdida)">
          {lines.map(([label, v]) => (
            <Row
              key={label}
              label={label}
              hint={label === "B/P cerradas" ? "Con ventas parciales y dividendos" : undefined}
              value={eur(v.eur, true)}
              tone={trendClass(v.eur)}
              note={pct(v.pct)}
            />
          ))}
        </Rows>
      </div>

      {children && <div className="gap-board mt-6 flex flex-col">{children}</div>}

      <div className="border-border mt-4 flex flex-wrap items-center gap-3 border-t pt-4">
        <Segmented
          label="Posiciones"
          value={tab}
          onChange={setTab}
          options={[
            { value: "open", label: `En cartera (${open.length})` },
            { value: "closed", label: `Cerradas (${closed.length})` },
          ]}
        />
        {tab === "open" && (
          <Segmented
            label="B/P que se ve en cada posición"
            size="sm"
            value={mode}
            onChange={changeMode}
            options={[
              { value: "day", label: "Diario" },
              { value: "open", label: "Abiertas" },
            ]}
          />
        )}
        {/* En escritorio, arriba a la derecha de la lista; en móvil, botón flotante abajo */}
        <Fab onClick={newTrade} className="md:ml-auto">
          <Plus aria-hidden="true" className="h-4 w-4" /> Nueva compra
        </Fab>
      </div>

      {list.length === 0 ? (
        <EmptyState>
          {tab === "open" ? "No tienes posiciones abiertas." : "Aún no has cerrado ninguna posición."}
        </EmptyState>
      ) : (
        <PositionsTable
          tab={tab}
          list={list}
          mode={mode}
          pnlLabel={pnlLabel}
          sort={sort}
          onSort={(key) =>
            changeSort(
              key === sort.key
                ? { key, dir: sort.dir === "asc" ? "desc" : "asc" }
                : { key, dir: key === "name" ? "asc" : "desc" },
            )
          }
          onOpen={(a) => router.push(positionHref(a))}
          actions={actionsFor}
        />
      )}

      {dialogs}
    </section>
  );
}

const positionHref = (a: BoardAsset) => `/inversiones/posiciones/${a.id}`;

/**
 * Tabla de posiciones: se ordena tocando el título de cualquier columna (otra vez invierte).
 * En el móvil quedan nombre, B/P y %; el valor va bajo el nombre.
 */
function PositionsTable({
  tab,
  list,
  mode,
  pnlLabel,
  sort,
  onSort,
  onOpen,
  actions,
}: {
  tab: Tab;
  list: BoardAsset[];
  mode: PnlMode;
  pnlLabel: string;
  sort: Sort;
  onSort: (key: BoardSortKey) => void;
  onOpen: (a: BoardAsset) => void;
  actions: (a: BoardAsset) => PositionActions;
}) {
  const th = (key: BoardSortKey) => ({
    dir: sort.key === key ? sort.dir : (false as const),
    onClick: () => onSort(key),
  });
  const open = tab === "open";
  return (
    <TableScroll className="mt-3" caption={open ? "Posiciones en cartera" : "Posiciones cerradas"}>
      <THead>
        <Th sort={th("name")}>Posición</Th>
        {open ? (
          <>
            <Th align="right" hideBelow="sm">
              Precio
            </Th>
            <Th align="right" hideBelow="sm" sort={th("value")}>
              Valor
            </Th>
            <Th align="right" sort={th("pnl")} short="B/P">
              {pnlLabel}
            </Th>
            <Th align="right" sort={th("pnlPct")}>
              %
            </Th>
          </>
        ) : (
          <>
            <Th align="right" hideBelow="sm" sort={th("closedOn")}>
              Cierre
            </Th>
            <Th align="right" sort={th("pnl")} short="B/P">
              {pnlLabel}
            </Th>
          </>
        )}
        <Th hideBelow="sm" className="w-10">
          <span className="sr-only">Acciones</span>
        </Th>
      </THead>
      <tbody>
        {list.map((a) => {
          const pnl = assetPnl(a, mode);
          const tone = pnl.eur == null ? "text-muted" : trendClass(pnl.eur);
          return (
            <Tr key={a.id} onClick={() => onOpen(a)}>
              <Td rowHeader className="max-w-0 min-w-[6.5rem] sm:min-w-56">
                <Link
                  href={positionHref(a)}
                  onClick={(e) => e.stopPropagation()}
                  className="line-clamp-2 leading-snug font-semibold"
                >
                  {a.name}
                </Link>
                <span className="text-muted block text-xs font-normal whitespace-nowrap tabular-nums">
                  {open ? (
                    <>
                      <span className="sm:hidden">{eur(a.valueEur)}</span>
                      <span className="hidden sm:inline">
                        {num(a.quantity)} @ {num(a.avgCostEur, 3)} €
                      </span>
                    </>
                  ) : a.closedOn ? (
                    <span className="sm:hidden">{day(a.closedOn)}</span>
                  ) : null}
                </span>
              </Td>
              {open ? (
                <>
                  <Td align="right" hideBelow="sm">
                    {a.lastPrice == null ? "—" : `${num(a.lastPrice, 3)} ${a.currency === "EUR" ? "€" : a.currency}`}
                  </Td>
                  <Td align="right" hideBelow="sm">
                    {eur(a.valueEur)}
                  </Td>
                  <Td align="right" className={clsx("font-semibold", tone)}>
                    {pnl.eur == null ? "Sin dato" : eur(pnl.eur, true)}
                  </Td>
                  <Td align="right" className={tone}>
                    {pct(pnl.pct)}
                  </Td>
                </>
              ) : (
                <>
                  <Td align="right" hideBelow="sm" className="text-muted">
                    {a.closedOn ? day(a.closedOn) : "—"}
                  </Td>
                  <Td align="right" className={clsx("font-semibold", tone)}>
                    {pnl.eur == null ? "—" : eur(pnl.eur, true)}
                  </Td>
                </>
              )}
              <Td hideBelow="sm" className="py-0" onClick={(e) => e.stopPropagation()}>
                <RowMenu asset={a} actions={actions(a)} />
              </Td>
            </Tr>
          );
        })}
      </tbody>
    </TableScroll>
  );
}

/** Menú «…» de una fila. */
function RowMenu({ asset, actions }: { asset: BoardAsset; actions: PositionActions }) {
  return (
    <Menu
      label={`Acciones de ${asset.name}`}
      trigger={<MoreHorizontal aria-hidden="true" className="h-5 w-5" />}
      triggerClassName="hover:bg-surface-2 data-popup-open:bg-surface-2 focus-visible:outline-content flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-2"
      items={[...tradeItems(asset, actions), ...manageItems(asset, actions)]}
    />
  );
}
