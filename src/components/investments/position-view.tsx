"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { ChevronDown, ChevronLeft, MoreHorizontal, Plus } from "lucide-react";
import { Board } from "@/components/scoreboard";
import { buttonClass, Tile, TileTitle } from "@/components/ui";
import { Menu } from "@/components/kit/menu";
import { Switch } from "@/components/kit/switch";
import { dayPriceChange, positionPnl, type BoardAsset } from "@/lib/investments/board";
import { trendClass } from "@/lib/trend";
import { day, eur, num, pct, price, shortDay } from "./format";
import { OperationRow } from "./operation-row";
import { manageItems, tradeItems, usePositionDialogs } from "./position-dialogs";
import { PositionHistory } from "./position-history";
import { AssetRisk } from "./risk";

const LIST = "/inversiones/posiciones";
const headButton =
  "bg-surface-2 hover:bg-white/15 data-popup-open:bg-white/15 focus-visible:outline-content rounded-inner flex h-11 items-center justify-center text-[15px] font-semibold transition-colors duration-150 focus-visible:outline-2";

/** Página de una posición: primero lo que cambia en el día, después el B/P, el valor y el detalle. */
export function PositionView({ asset: a, today }: { asset: BoardAsset; today: string }) {
  const router = useRouter();
  const back = a.open ? LIST : `${LIST}?ver=cerradas`;
  const { actionsFor, dialogs } = usePositionDialogs({
    assets: [a],
    today,
    onDeleted: () => router.push(back),
  });
  const actions = actionsFor(a);
  const code = a.isin ?? a.priceSymbol;
  const id = code === a.name ? null : code;

  return (
    <>
      <header className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <Link
            href={back}
            className="focus-visible:outline-content mr-auto -ml-1.5 inline-flex h-11 items-center gap-1 rounded-lg pr-3 font-semibold focus-visible:outline-2"
          >
            <ChevronLeft aria-hidden="true" className="h-6 w-6" /> Posiciones
          </Link>
          <Menu
            trigger={
              <>
                Operar <ChevronDown aria-hidden="true" className="h-4 w-4" />
              </>
            }
            triggerClassName={clsx(headButton, "gap-2 px-4")}
            items={tradeItems(a, actions)}
          />
          <Menu
            label="Más acciones"
            trigger={<MoreHorizontal aria-hidden="true" className="h-5 w-5" />}
            triggerClassName={clsx(headButton, "w-11")}
            items={manageItems(a, actions)}
          />
        </div>
        <div>
          <h1 className="font-display text-[1.75rem] leading-[1.15] font-bold break-words">{a.name}</h1>
          {id && <p className="text-muted text-[15px] tabular-nums">{id}</p>}
        </div>
      </header>

      <Board aside={a.open ? <OpenSummary asset={a} today={today} /> : <ClosedSummary asset={a} />}>
        <PositionHistory
          assetId={a.id}
          currency={a.currency === "EUR" ? "€" : a.currency}
          trades={a.operations.flatMap((op) =>
            (op.type === "buy" || op.type === "sell") && !op.isSplit ? [{ date: op.date, type: op.type }] : [],
          )}
          average={a.currency === "EUR" ? a.avgCostEur : null}
          version={`${a.lastPriceDate}:${a.operations.length}`}
        />

        <Tile>
          <div className="flex items-center justify-between gap-3">
            <TileTitle>Operaciones</TileTitle>
            <button type="button" onClick={actions.operation} className={buttonClass.secondary}>
              <Plus aria-hidden="true" className="h-4 w-4" /> Añadir
            </button>
          </div>
          {a.operations.length === 0 ? (
            <p className="text-muted mt-3 text-sm">Aún no hay operaciones.</p>
          ) : (
            <ul className="mt-3 flex flex-col">
              {[...a.operations].reverse().map((op) => (
                <OperationRow key={op.id} op={op} currency={a.currency} />
              ))}
            </ul>
          )}
        </Tile>

        <AssetRisk assetId={a.id} />

        <Tile>
          <div className="flex items-center justify-between gap-3">
            <TileTitle>Origen del precio</TileTitle>
            <button type="button" onClick={actions.edit} className={buttonClass.secondary}>
              Cambiar
            </button>
          </div>
          <p className="text-muted mt-3 text-[15px]">{a.priceOrigin}</p>
        </Tile>
      </Board>
      {dialogs}
    </>
  );
}

function OpenSummary({ asset: a, today }: { asset: BoardAsset; today: string }) {
  const [closed, setClosed] = useState(false);
  const pnl = positionPnl(a);
  const change = dayPriceChange(a);
  const daily = a.dayChangePct == null ? null : a.dayChangeEur;
  const lines: [string, { eur: number; pct: number | null }][] = closed
    ? [
        ["B/P cerradas", pnl.closed],
        ["B/P abiertas", pnl.open],
        ["B/P totales", pnl.total],
      ]
    : [["B/P abiertas", pnl.open]];

  return (
    <>
      <Hero
        main={{ label: "Precio actual", value: price(a.lastPrice, a.currency) }}
        side={{
          label: "B/P diario",
          // Con importes pequeños, los céntimos importan
          value: daily == null ? "—" : Math.abs(daily) < 100 ? eur(daily, true) : wholeEur(daily),
          tone: daily == null || Math.abs(daily) < 0.005 ? undefined : daily > 0 ? "text-up" : "text-down",
        }}
        note={
          a.lastPriceDate == null ? (
            <span className="text-muted">Sin precio todavía</span>
          ) : (
            <>
              {change != null && (
                <span className={clsx("font-semibold", trendClass(change))}>
                  {price(change, a.currency, true, a.lastPrice ?? 0)} ({pct(a.dayChangePct)})
                </span>
              )}{" "}
              <span className="text-muted">
                {a.lastPriceDate === today ? "hoy" : `el ${shortDay(a.lastPriceDate)}`}
              </span>
            </>
          )
        }
      />

      <div className="flex flex-col gap-3">
        <section>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-bold tracking-[-0.01em]">B/P</h2>
            <Switch checked={closed} onChange={setClosed}>
              Ver cerradas
            </Switch>
          </div>
          <dl className="divide-border flex flex-col divide-y" aria-live="polite">
            {lines.map(([label, v]) => (
              <Line key={label} label={label} note={pct(v.pct)} tone={trendClass(v.eur)}>
                {eur(v.eur, true)}
              </Line>
            ))}
          </dl>
          {closed && (a.dividendsEur !== 0 || a.feesEur !== 0) && (
            <p className="text-muted pb-1 text-sm tabular-nums">
              Cerradas incluye {eur(a.dividendsEur)} de dividendos y {eur(a.feesEur)} de comisiones.
            </p>
          )}
        </section>

        <div>
          <dl className="divide-border flex flex-col divide-y">
            <Line label="Mi valor">{eur(a.valueEur)}</Line>
            <Line label="Precio de compra">{eur(a.costEur)}</Line>
          </dl>
          <p className="text-muted flex justify-between gap-3 text-sm tabular-nums">
            <span>Cantidad {num(a.quantity)}</span>
            <span>Precio medio {price(a.avgCostEur, "EUR")}</span>
          </p>
        </div>
      </div>
    </>
  );
}

function ClosedSummary({ asset: a }: { asset: BoardAsset }) {
  const { closed } = positionPnl(a);
  const sum = (type: "buy" | "sell") =>
    a.operations.reduce((s, op) => (op.type === type && !op.isSplit ? s + Math.abs(op.cashEur) : s), 0);
  return (
    <>
      <Hero
        main={{
          label: "B/P cerradas",
          value: eur(closed.eur, true),
          tone: Math.abs(closed.eur) < 0.005 ? undefined : closed.eur > 0 ? "text-up" : "text-down",
        }}
        note={
          <>
            {closed.pct != null && (
              <span className={clsx("font-semibold", trendClass(closed.eur))}>{pct(closed.pct)}</span>
            )}{" "}
            {a.closedOn && <span className="text-muted">cerrada el {day(a.closedOn)}</span>}
          </>
        }
      />
      <dl className="divide-border border-border flex flex-col divide-y border-t">
        <Line label="Comprado">{eur(sum("buy"))}</Line>
        <Line label="Vendido">{eur(sum("sell"))}</Line>
        <Line label="Dividendos">{eur(a.dividendsEur)}</Line>
        <Line label="Comisiones">{eur(a.feesEur)}</Line>
        <Line label="Precio actual">{price(a.lastPrice, a.currency)}</Line>
      </dl>
    </>
  );
}

const wholeEur = (v: number) =>
  `${v > 0 ? "+" : ""}${v.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" })}`.replace(
    "-",
    "−",
  );

type Figure = { label: string; value: string; tone?: string };

/** Una o dos cifras grandes en la misma línea. Se encogen a la vez si no caben. */
function Hero({ main, side, note }: { main: Figure; side?: Figure; note: ReactNode }) {
  const chars = main.value.length + (side ? side.value.length * 0.75 : 0);
  const size = `min(3rem, calc((100cqi - 1rem) / ${(chars * 0.64).toFixed(2)}))`;
  const figure = (f: Figure, style: CSSProperties) => (
    <dd className={clsx("figure flex h-12 items-end", f.tone)} style={style}>
      {f.value}
    </dd>
  );
  return (
    <div className="figure-box flex flex-col gap-2">
      <dl className="flex justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <dt className="text-muted text-[15px]">{main.label}</dt>
          {figure(main, { fontSize: size })}
        </div>
        {side && (
          <div className="flex flex-col items-end gap-1.5">
            <dt className="text-muted text-[15px]">{side.label}</dt>
            {figure(side, { fontSize: `calc(${size} * 0.75)` })}
          </div>
        )}
      </dl>
      <p className="text-[15px] tabular-nums">{note}</p>
    </div>
  );
}

/** Fila «nombre — porcentaje cifra», en una sola línea. */
function Line({ label, note, tone, children }: { label: string; note?: string; tone?: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-3">
      <dt className="text-muted text-[15px]">{label}</dt>
      <dd className="flex items-baseline gap-2 text-[17px] font-bold whitespace-nowrap tabular-nums">
        {note && <span className="text-muted text-sm font-medium">{note}</span>}
        <span className={tone}>{children}</span>
      </dd>
    </div>
  );
}
