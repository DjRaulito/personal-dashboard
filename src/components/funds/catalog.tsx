"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { Check, Plus, Star } from "lucide-react";
import type { FundPeriod, Stats } from "@/lib/funds/metrics";
import type { CatalogFund } from "@/lib/funds/server";
import { TYPE_COLOR_BG, type TypeNode } from "@/lib/funds/types";
import { trendClass } from "@/lib/trend";
import { Tile } from "@/components/ui";
import { day, month, pct, num } from "./format";

export type SortKey = "name" | "ret" | "vol" | "dd" | "ratio" | "ter";

const COLUMNS: { key: SortKey; label: string; short?: string; className?: string; best: "asc" | "desc" }[] = [
  { key: "ret", label: "Rentabilidad", short: "Rent.", best: "desc" },
  { key: "vol", label: "Volatilidad", short: "Vol.", best: "asc" },
  { key: "dd", label: "Máx. caída", short: "Caída", best: "desc" },
  { key: "ratio", label: "Rent./vol.", className: "hidden sm:table-cell", best: "desc" },
  { key: "ter", label: "Gastos", className: "hidden md:table-cell", best: "asc" },
];

function sortValue(f: CatalogFund, key: SortKey, period: FundPeriod): number | string | null {
  const m = f.metrics[period];
  switch (key) {
    case "name":
      return f.name.toLowerCase();
    case "ret":
      return m?.ret ?? null;
    case "vol":
      return m?.vol ?? null;
    case "dd":
      return m?.maxDrawdown ?? null;
    case "ratio":
      return m?.ratio ?? null;
    case "ter":
      return f.ter;
  }
}

export function sortFunds(funds: CatalogFund[], key: SortKey, dir: "asc" | "desc", period: FundPeriod) {
  return [...funds].sort((a, b) => {
    const x = sortValue(a, key, period);
    const y = sortValue(b, key, period);
    // Sin dato, siempre al final
    if (x == null && y == null) return a.name.localeCompare(b.name, "es");
    if (x == null) return 1;
    if (y == null) return -1;
    const c = typeof x === "string" ? x.localeCompare(String(y), "es") : x - (y as number);
    return dir === "asc" ? c : -c;
  });
}

function StatusCell({ f }: { f: CatalogFund }) {
  if (f.status === "pendiente") return <span className="text-muted">Buscando datos…</span>;
  if (f.status === "no_encontrado") return <span className="text-attention">! No encontrado</span>;
  if (f.status === "error" && !f.historyEnd) return <span className="text-attention">! Sin precios</span>;
  return null;
}

/** Fecha desde la que hay datos, cuando no alcanzan para el periodo. */
function NoData({ f }: { f: CatalogFund }) {
  return (
    <span className="text-muted text-xs">{f.historyStart ? `Datos desde ${month(f.historyStart)}` : "Sin datos"}</span>
  );
}

function MetricCells({ m, f, period }: { m: Stats | null | undefined; f: CatalogFund; period: FundPeriod }) {
  if (f.status !== "ok" && !f.historyEnd) {
    return (
      <td colSpan={5} className="py-2.5 text-right text-xs">
        <StatusCell f={f} />
      </td>
    );
  }
  if (!m) {
    return (
      <td colSpan={5} className="py-2.5 text-right" title={`Sin histórico suficiente para ${period}`}>
        <NoData f={f} />
      </td>
    );
  }
  return (
    <>
      <td className={clsx("py-2.5 pl-2 text-right font-semibold", trendClass(m.ret))}>{pct(m.ret)}</td>
      <td className="py-2.5 pl-2 text-right">{pct(m.vol, false)}</td>
      <td
        className="py-2.5 pl-2 text-right"
        title={m.peakDate ? `${day(m.peakDate)} → ${day(m.troughDate)}` : undefined}
      >
        <span className={trendClass(m.maxDrawdown)}>{pct(m.maxDrawdown)}</span>
      </td>
      <td className="hidden py-2.5 pl-2 text-right sm:table-cell">{num(m.ratio)}</td>
      <td className="hidden py-2.5 pl-2 text-right md:table-cell">{f.ter == null ? "—" : pct(f.ter, false, 2)}</td>
    </>
  );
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
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "ret", dir: "desc" });
  const groups = [
    ...type.children.map((c) => ({ id: c.id, name: c.name, funds: funds.filter((f) => f.subtypeId === c.id) })),
    {
      id: "none",
      name: type.children.length ? "Sin subtipo" : "",
      funds: funds.filter((f) => !f.subtypeId || !type.children.some((c) => c.id === f.subtypeId)),
    },
  ].filter((g) => g.funds.length > 0);

  const head = (key: SortKey, label: React.ReactNode, best: "asc" | "desc", className?: string) => {
    const active = sort.key === key;
    return (
      <th
        key={key}
        scope="col"
        aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
        className={clsx("py-2 pl-2 font-medium", key === "name" ? "text-left" : "text-right", className)}
      >
        <button
          type="button"
          onClick={() => setSort(active ? { key, dir: sort.dir === "asc" ? "desc" : "asc" } : { key, dir: best })}
          className={clsx("hover:text-text inline-flex items-center gap-1", active && "text-text")}
        >
          {label}
          <span aria-hidden="true" className={clsx("text-[10px]", !active && "invisible")}>
            {sort.dir === "asc" ? "▲" : "▼"}
          </span>
        </button>
      </th>
    );
  };

  return (
    <Tile className="!p-4 sm:!p-5">
      <h2 className="flex items-center gap-3 font-semibold">
        <span
          aria-hidden="true"
          className={clsx("h-2.5 w-2.5 rounded-full", type.color ? TYPE_COLOR_BG[type.color] : "bg-muted")}
        />
        {type.name}
        <span className="text-muted text-sm font-normal">
          {funds.length} {funds.length === 1 ? "fondo" : "fondos"}
        </span>
      </h2>
      <div className="relative mt-3 overflow-x-auto">
        <table className={clsx("w-full text-sm tabular-nums", onToggle ? "min-w-[440px]" : "min-w-[300px]")}>
          <thead>
            <tr className="text-muted text-xs">
              {onToggle && (
                <th scope="col" className="w-10 py-2">
                  <span className="sr-only">Añadir a la cartera</span>
                </th>
              )}
              {head("name", "Fondo", "asc")}
              {COLUMNS.map((c) =>
                head(
                  c.key,
                  c.short ? (
                    <>
                      <span className="sm:hidden">{c.short}</span>
                      <span className="hidden sm:inline">{c.label}</span>
                    </>
                  ) : (
                    c.label
                  ),
                  c.best,
                  c.className,
                ),
              )}
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.id}>
              {g.name && (
                <tr>
                  <th
                    scope="rowgroup"
                    colSpan={onToggle ? 7 : 6}
                    className="text-muted pt-3 pb-1 text-left text-xs font-semibold"
                  >
                    {g.name}
                  </th>
                </tr>
              )}
              {sortFunds(g.funds, sort.key, sort.dir, period).map((f) => {
                const isIn = selected?.has(f.id) ?? false;
                return (
                  <tr key={f.id} className="border-border border-t">
                    {onToggle && (
                      <td className="py-1.5 pr-1">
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
                      </td>
                    )}
                    <th
                      scope="row"
                      className={clsx("max-w-[150px] py-2 text-left font-medium sm:max-w-[340px]", onToggle && "pl-2")}
                    >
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
                    </th>
                    <MetricCells m={f.metrics[period]} f={f} period={period} />
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
    </Tile>
  );
}
