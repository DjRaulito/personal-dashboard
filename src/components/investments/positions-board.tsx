"use client";

import { useEffect, useState, useTransition } from "react";
import { TableScroll, THead, Td, Th, Tr } from "@/components/kit/table";
import { Fab } from "@/components/kit/fab";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { Check, MoreHorizontal, Pencil, Plus, Trash2, X } from "lucide-react";
import { deleteAsset, deleteOperation, updateOperation } from "@/app/(app)/inversiones/actions";
import { closeSheet, Sheet } from "@/components/sheet";
import { buttonClass, EmptyState, inputClass } from "@/components/ui";
import {
  assetPnl,
  boardSummary,
  OPERATION_LABELS,
  sortBoard,
  type BoardAsset,
  type BoardOperation,
  type BoardSortKey,
} from "@/lib/investments/board";
import { trendClass } from "@/lib/trend";
import { AssetSettings } from "./asset-settings";
import { PositionHistory } from "./position-history";
import { AssetRisk } from "./risk";
import { TradeForm, tradeTitle, type TradeMode } from "./trade-form";
import { ask, settle } from "@/components/kit/feedback";
import { DateInput } from "@/components/kit/date-input";
import { Menu } from "@/components/kit/menu";
import { Segmented } from "@/components/kit/segmented";

const eur = (v: number, signed = false) =>
  `${signed && v > 0 ? "+" : ""}${v.toLocaleString("es-ES", { style: "currency", currency: "EUR" })}`.replace("-", "−");
const pct = (v: number | null) =>
  v == null
    ? "—"
    : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toLocaleString("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} %`;
const num = (v: number | null | undefined, digits = 4) =>
  v == null ? "—" : v.toLocaleString("es-ES", { maximumFractionDigits: digits });
const day = (d: string) =>
  new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${d}T00:00:00Z`),
  );

/** Qué B/P enseñan las filas de posiciones abiertas. */
type PnlMode = "day" | "open";

type Sort = { key: BoardSortKey; dir: "asc" | "desc" };
type Tab = "open" | "closed";
const DEFAULT_SORT: Record<Tab, Sort> = { open: { key: "pnl", dir: "desc" }, closed: { key: "closedOn", dir: "desc" } };
const SORT_STORAGE = "posiciones:orden";

type Dialog =
  { kind: "trade"; mode: TradeMode } | { kind: "edit"; asset: BoardAsset } | { kind: "delete"; asset: BoardAsset };

/** Lista de posiciones (abiertas y cerradas) con su menú, el panel de cada una y los formularios. */
export function PositionsBoard({
  assets,
  today,
  initialAssetId,
}: {
  assets: BoardAsset[];
  today: string;
  initialAssetId: string | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"open" | "closed">("open");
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
  const [selected, setSelected] = useState<string | null>(initialAssetId);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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
  const pnlLabel = tab === "closed" ? "Resultado" : mode === "day" ? "B/P diario" : "B/P abierto";
  const list = sortBoard(tab === "open" ? open : closed, sort.key, sort.dir, mode);
  const current = assets.find((a) => a.id === selected) ?? null;
  const summary = boardSummary(assets);
  const lines: [string, { eur: number; pct: number | null }][] =
    tab === "open"
      ? [
          ["B/P diario", summary.day],
          ["B/P abiertas", summary.open],
        ]
      : [
          ["B/P total", summary.total],
          ["B/P cerradas", summary.closed],
        ];

  const actions = (a: BoardAsset) => ({
    buy: () => setDialog({ kind: "trade", mode: { kind: "buy", asset: a } }),
    sell: () => setDialog({ kind: "trade", mode: { kind: "sell", asset: a } }),
    close: () => setDialog({ kind: "trade", mode: { kind: "close", asset: a } }),
    operation: () => setDialog({ kind: "trade", mode: { kind: "operation", asset: a } }),
    edit: () => setDialog({ kind: "edit", asset: a }),
    remove: () => setDialog({ kind: "delete", asset: a }),
  });

  return (
    <section aria-labelledby="posiciones" className="rounded-tile border-border bg-surface border p-(--pad)">
      <h2 id="posiciones" className="sr-only">
        Posiciones
      </h2>
      <dl className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted">Valor de mercado</dt>
          <dd className="text-xl font-semibold tabular-nums sm:text-2xl">{eur(summary.valueEur)}</dd>
        </div>
        {lines.map(([label, v]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className={clsx("font-semibold tabular-nums", trendClass(v.eur))}>
              {eur(v.eur, true)} <span className="font-normal">({pct(v.pct)})</span>
            </dd>
          </div>
        ))}
      </dl>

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
            label="Ganancia o pérdida que se ve en cada posición"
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
        <Fab onClick={() => setDialog({ kind: "trade", mode: { kind: "new" } })} className="md:ml-auto">
          <Plus aria-hidden="true" className="h-4 w-4" /> Nueva compra
        </Fab>
      </div>

      {notice && (
        <p role="status" className="bg-surface-2 text-finance rounded-inner mt-4 px-4 py-2.5 text-sm">
          ✓ {notice}
        </p>
      )}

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
          onOpen={(a) => setSelected(a.id)}
          actions={actions}
        />
      )}

      {current && !dialog && (
        <Sheet title={current.name} side onClose={() => setSelected(null)}>
          <PositionPanel asset={current} actions={actions(current)} />
        </Sheet>
      )}

      {dialog?.kind === "trade" && (
        <Sheet title={tradeTitle(dialog.mode)} onClose={() => setDialog(null)}>
          <TradeForm
            mode={dialog.mode}
            assets={assets}
            today={today}
            onDone={(assetId, message) => {
              setNotice(message);
              setSelected(assetId);
              router.refresh();
            }}
          />
        </Sheet>
      )}
      {dialog?.kind === "edit" && (
        <Sheet title={`Editar · ${dialog.asset.name}`} onClose={() => setDialog(null)}>
          <AssetSettings
            asset={{
              id: dialog.asset.id,
              name: dialog.asset.name,
              isin: dialog.asset.isin,
              kind: dialog.asset.kind,
              price_source: dialog.asset.priceSource,
              price_symbol: dialog.asset.priceSymbol,
              currency: dialog.asset.currency,
            }}
            today={today}
          />
        </Sheet>
      )}
      {dialog?.kind === "delete" && (
        <Sheet title={`Eliminar · ${dialog.asset.name}`} onClose={() => setDialog(null)}>
          <DeleteAsset
            asset={dialog.asset}
            onDone={(message) => {
              setNotice(message);
              setSelected(null);
              router.refresh();
            }}
          />
        </Sheet>
      )}
    </section>
  );
}

type Actions = Record<"buy" | "sell" | "close" | "operation" | "edit" | "remove", () => void>;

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
  actions: (a: BoardAsset) => Actions;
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
            <Th align="right" sort={th("pnl")}>
              Resultado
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
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpen(a);
                  }}
                  className="line-clamp-2 text-left leading-snug font-semibold"
                >
                  {a.name}
                </button>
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
function RowMenu({ asset, actions }: { asset: BoardAsset; actions: Actions }) {
  return (
    <Menu
      label={`Acciones de ${asset.name}`}
      trigger={<MoreHorizontal aria-hidden="true" className="h-5 w-5" />}
      triggerClassName="hover:bg-surface-2 data-popup-open:bg-surface-2 focus-visible:outline-content flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-2"
      items={[
        { label: "Comprar más", onSelect: actions.buy },
        ...(asset.open
          ? [
              { label: "Vender", onSelect: actions.sell },
              { label: "Cerrar posición", onSelect: actions.close },
            ]
          : []),
        { label: "Editar", onSelect: actions.edit },
        { kind: "separator" as const },
        { label: "Eliminar", onSelect: actions.remove, danger: true },
      ]}
    />
  );
}

function PositionPanel({ asset: a, actions }: { asset: BoardAsset; actions: Actions }) {
  const gain = a.valueEur - a.costEur;
  const stats: [string, React.ReactNode, string?][] = a.open
    ? [
        ["Participaciones", num(a.quantity)],
        ["Coste medio", a.avgCostEur == null ? "—" : `${num(a.avgCostEur)} €`],
        ["Precio actual", a.lastPrice == null ? "—" : `${num(a.lastPrice)} ${a.currency}`],
        ["Valor", eur(a.valueEur)],
        [
          "Plusvalía",
          <>
            {eur(gain, true)}
            <span className="block text-sm">{a.costEur ? pct(gain / a.costEur) : "—"}</span>
          </>,
          trendClass(gain),
        ],
        ["Realizada + dividendos", eur(a.realizedEur + a.dividendsEur - a.feesEur, true)],
      ]
    : [
        ["Resultado final", eur(a.resultEur, true), trendClass(a.resultEur)],
        ["Plusvalía realizada", eur(a.realizedEur, true)],
        ["Dividendos", eur(a.dividendsEur)],
        ["Comisiones", eur(a.feesEur)],
      ];
  return (
    <div className="flex flex-col gap-5">
      <PositionHistory assetId={a.id} currency={a.currency} />
      <AssetRisk assetId={a.id} />
      <dl className="grid grid-cols-2 gap-2">
        {stats.map(([label, value, tone]) => (
          <div key={label} className="bg-surface-2 rounded-inner px-3 py-2.5">
            <dt className="text-muted text-xs">{label}</dt>
            <dd className={clsx("mt-0.5 font-semibold tabular-nums", tone)}>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="bg-surface-2 rounded-inner flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm">
        <span className="min-w-0 flex-1">
          <span className="text-muted block text-xs">Origen del precio</span>
          {a.priceOrigin}
        </span>
        <button
          type="button"
          onClick={actions.edit}
          className="text-finance text-sm font-semibold underline-offset-4 hover:underline"
        >
          Cambiar fuente
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={actions.buy} className={buttonClass.primary}>
          Comprar más
        </button>
        {a.open && (
          <button type="button" onClick={actions.sell} className={buttonClass.secondary}>
            Vender
          </button>
        )}
        {a.open && (
          <button type="button" onClick={actions.close} className={buttonClass.secondary}>
            Cerrar posición
          </button>
        )}
        <button type="button" onClick={actions.edit} className={buttonClass.secondary}>
          Editar
        </button>
        <button type="button" onClick={actions.remove} className={buttonClass.danger}>
          Eliminar
        </button>
      </div>

      <div>
        <div className="flex items-center gap-3">
          <h3 className="font-semibold">Operaciones ({a.operations.length})</h3>
          <button type="button" onClick={actions.operation} className={clsx(buttonClass.secondary, "ml-auto")}>
            <Plus aria-hidden="true" className="h-4 w-4" /> Añadir operación
          </button>
        </div>
        <ul className="mt-2 flex flex-col">
          {[...a.operations].reverse().map((op) => (
            <OperationRow key={op.id} op={op} currency={a.currency} />
          ))}
        </ul>
      </div>
    </div>
  );
}

function OperationRow({ op, currency }: { op: BoardOperation; currency: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(op.date);
  const [quantity, setQuantity] = useState(String(op.quantity).replace(".", ","));
  const [price, setPrice] = useState(op.price == null ? "" : String(op.price).replace(".", ","));
  const [amount, setAmount] = useState(String(Math.abs(op.cashEur)).replace(".", ","));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const trade = op.type === "buy" || op.type === "sell";

  if (editing) {
    return (
      <li className="border-border flex flex-col gap-2 border-t py-3">
        <div className="grid grid-cols-2 gap-2">
          <DateInput aria-label="Fecha" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          {trade ? (
            <>
              <input
                aria-label="Participaciones"
                inputMode="decimal"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className={clsx(inputClass, "tabular-nums")}
              />
              <input
                aria-label={`Precio (${currency})`}
                placeholder={`Precio (${currency})`}
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className={clsx(inputClass, "tabular-nums")}
              />
            </>
          ) : (
            <input
              aria-label="Importe (€)"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={clsx(inputClass, "tabular-nums")}
            />
          )}
        </div>
        {error && (
          <p role="alert" className="text-attention text-sm">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await updateOperation({
                  id: op.id,
                  date,
                  quantity: trade ? quantity : "0",
                  price: trade ? price : null,
                  amount: trade ? null : amount,
                });
                if (!r.ok) return setError(r.message);
                setEditing(false);
                router.refresh();
              })
            }
            className={buttonClass.primary}
          >
            <Check aria-hidden="true" className="h-4 w-4" /> Guardar
          </button>
          <button type="button" onClick={() => setEditing(false)} className={buttonClass.secondary}>
            <X aria-hidden="true" className="h-4 w-4" /> Cancelar
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className="border-border flex items-center gap-2 border-t py-2.5 text-sm">
      <span className="min-w-0 flex-1">
        <span className="font-semibold">{OPERATION_LABELS[op.type]}</span>
        {op.isSplit && <span className="text-muted"> · ajuste de títulos</span>}
        <span className="text-muted block text-xs tabular-nums">
          {day(op.date)}
          {trade && ` · ${num(op.quantity)} × ${num(op.price)} ${currency}`}
          {op.source !== "manual" && ` · importada`}
        </span>
      </span>
      <span className="tabular-nums">{eur(-op.cashEur, true)}</span>
      <button
        type="button"
        aria-label="Editar operación"
        onClick={() => setEditing(true)}
        className="hover:bg-surface-2 text-muted hover:text-text rounded-full p-2"
      >
        <Pencil aria-hidden="true" className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Borrar operación"
        disabled={pending}
        onClick={async () => {
          if (!(await ask("¿Borrar esta operación?"))) return;
          start(async () => {
            await settle(
              () => deleteOperation(op.id),
              "Operación borrada",
              () => router.refresh(),
            );
          });
        }}
        className="hover:bg-surface-2 text-muted hover:text-expense rounded-full p-2"
      >
        <Trash2 aria-hidden="true" className="h-4 w-4" />
      </button>
    </li>
  );
}

function DeleteAsset({ asset, onDone }: { asset: BoardAsset; onDone: (message: string) => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const n = asset.operations.length;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        Se borra <strong>{asset.name}</strong> con{" "}
        <strong>
          {n} {n === 1 ? "operación" : "operaciones"}
        </strong>{" "}
        y sus precios. No se puede deshacer.
      </p>
      {error && (
        <p role="alert" className="text-attention text-sm">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={(e) => {
          const el = e.currentTarget;
          start(async () => {
            const r = await deleteAsset(asset.id);
            if (!r.ok) return setError(r.message);
            onDone(r.message);
            closeSheet(el);
          });
        }}
        className={clsx(buttonClass.danger, "border-expense self-start border")}
      >
        <Trash2 aria-hidden="true" className="h-4 w-4" /> {pending ? "Borrando…" : `Eliminar y borrar ${n} operaciones`}
      </button>
    </div>
  );
}
