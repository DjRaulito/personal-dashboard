"use client";

import { clsx } from "clsx";
import { Check, Plus, Star } from "lucide-react";
import type { FundPeriod, Stats } from "@/lib/funds/metrics";
import type { CatalogFund } from "@/lib/funds/server";
import { TYPE_COLOR_BG, type TypeNode } from "@/lib/funds/types";
import { trendClass } from "@/lib/trend";
import { Tile, TileTitle } from "@/components/ui";
import { DataTable, type Column } from "@/components/kit/data-table";
import { month, pct, num } from "./format";

/** Valores por los que se ordena cada columna de métricas. */
const metricValue = {
  ret: (m: Stats | null | undefined) => m?.ret ?? null,
  vol: (m: Stats | null | undefined) => m?.vol ?? null,
  ratio: (m: Stats | null | undefined) => m?.ratio ?? null,
};

function StatusCell({ f }: { f: CatalogFund }) {
  if (f.status === "pendiente") return <span className="text-muted">Buscando datos…</span>;
  if (f.status === "no_encontrado") return <span className="text-attention">! No encontrado</span>;
  if (f.status === "error" && !f.historyEnd) return <span className="text-attention">! Sin precios</span>;
  return null;
}

/** Sin métricas para el periodo: por qué (buscando, no encontrado) o desde cuándo hay datos. */
function Missing({ f }: { f: CatalogFund }) {
  if (f.status !== "ok" && !f.historyEnd)
    return (
      <span className="text-xs">
        <StatusCell f={f} />
      </span>
    );
  return <span className="text-muted text-xs">{f.historyStart ? `Desde ${month(f.historyStart)}` : "Sin datos"}</span>;
}

interface CatalogProps {
  tree: TypeNode[];
  funds: CatalogFund[];
  period: FundPeriod;
  /** Con selección: botón +/✓ en cada fila (añadir a una cartera). */
  selected?: Set<string>;
  onToggle?: (fund: CatalogFund) => void;
  onOpen: (fund: CatalogFund) => void;
}

/** Una tabla por tipo, agrupada por subtipo y ordenable por cualquier columna. */
export function Catalog({ tree, funds, period, selected, onToggle, onOpen }: CatalogProps) {
  return (
    <div className="flex flex-col gap-4">
      {tree.map((t) => {
        const own = funds.filter((f) => f.typeId === t.id);
        if (own.length === 0) return null;
        return <TypeTable key={t.id} type={t} funds={own} {...{ period, selected, onToggle, onOpen }} />;
      })}
    </div>
  );
}

function TypeTable({
  type,
  funds,
  period,
  selected,
  onToggle,
  onOpen,
}: Omit<CatalogProps, "tree"> & { type: TypeNode }) {
  const known = new Set(type.children.map((c) => c.id));
  const groups = type.children.length
    ? {
        of: (f: CatalogFund) => (f.subtypeId && known.has(f.subtypeId) ? f.subtypeId : "none"),
        list: [...type.children.map((c) => ({ id: c.id, label: c.name })), { id: "none", label: "Sin subtipo" }],
      }
    : undefined;
  const m = (f: CatalogFund) => f.metrics[period];

  const columns: Column<CatalogFund>[] = [
    ...(onToggle
      ? [
          {
            id: "__add",
            header: <span className="sr-only">Añadir a la cartera</span>,
            className: "w-10 pr-1",
            cell: (f: CatalogFund) => {
              const isIn = selected?.has(f.id) ?? false;
              return (
                <button
                  type="button"
                  onClick={() => onToggle(f)}
                  aria-pressed={isIn}
                  aria-label={isIn ? `Quitar ${f.name} de la cartera` : `Añadir ${f.name} a la cartera`}
                  title={isIn ? "Quitar de la cartera" : "Añadir a la cartera"}
                  className={clsx(
                    "flex h-8 w-8 items-center justify-center rounded-full border transition-colors",
                    isIn
                      ? "bg-selected text-on-selected border-transparent"
                      : "border-border-strong hover:bg-surface-2",
                  )}
                >
                  {isIn ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                </button>
              );
            },
          } satisfies Column<CatalogFund>,
        ]
      : []),
    {
      id: "name",
      header: "Fondo",
      rowHeader: true,
      value: (f) => f.name.toLocaleLowerCase("es"),
      className: "max-w-[115px] sm:max-w-[340px]",
      cell: (f) => (
        <>
          <button
            type="button"
            onClick={() => onOpen(f)}
            className="hover:text-finance block w-full truncate text-left"
            title={f.name}
          >
            {f.favorite && (
              <Star size={12} aria-label="Favorito" className="fill-attention text-attention mr-1 inline" />
            )}
            {f.name}
          </button>
          <span className="text-muted flex gap-2 text-[11px] font-normal">
            <span>{f.isin}</span>
            {f.distributing && <span title="Clase de reparto">Reparto</span>}
          </span>
        </>
      ),
    },
    {
      id: "ret",
      header: "Rentabilidad",
      short: "Rent.",
      align: "right",
      descFirst: true,
      value: (f) => metricValue.ret(m(f)),
      cell: (f) =>
        m(f) ? (
          <span className={clsx("font-semibold", trendClass(m(f)!.ret))}>{pct(m(f)!.ret)}</span>
        ) : (
          <Missing f={f} />
        ),
    },
    {
      id: "vol",
      header: "Volatilidad",
      short: "Vol.",
      align: "right",
      value: (f) => metricValue.vol(m(f)),
      cell: (f) => (m(f) ? pct(m(f)!.vol, false) : "—"),
    },
    {
      // Rentabilidad anual por cada punto de volatilidad: cuánto paga el fondo por el riesgo que corre
      id: "ratio",
      header: <span title="Rentabilidad anual entre volatilidad: más alto, mejor">Rent./vol.</span>,
      short: "R/V",
      align: "right",
      descFirst: true,
      value: (f) => metricValue.ratio(m(f)),
      cell: (f) => (m(f) ? num(m(f)!.ratio) : "—"),
    },
    {
      id: "ter",
      header: "Gastos",
      align: "right",
      hideBelow: "md",
      value: (f) => f.ter,
      cell: (f) => (f.ter == null ? "—" : pct(f.ter, false, 2)),
    },
  ];

  return (
    <Tile>
      <div className="flex items-center gap-3">
        <TileTitle dot={type.color ? TYPE_COLOR_BG[type.color] : "bg-muted"}>{type.name}</TileTitle>
        <span className="text-muted text-sm">
          {funds.length} {funds.length === 1 ? "fondo" : "fondos"}
        </span>
      </div>
      <div className="mt-3">
        <DataTable
          data={funds}
          columns={columns}
          rowId={(f) => f.id}
          groups={groups}
          initialSort={{ id: "ret", desc: true }}
          minWidth={onToggle ? 400 : undefined}
          caption={`Fondos de ${type.name}`}
        />
      </div>
    </Tile>
  );
}
