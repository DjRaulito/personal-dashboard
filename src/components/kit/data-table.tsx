"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { Search } from "lucide-react";
import { matchesQuery } from "./select";
import { cn } from "./cn";

export type Column<T> = {
  id: string;
  header: string;
  /** Valor para ordenar. Si falta (null), la fila va al final en cualquier orden. */
  value?: (row: T) => number | string | null | undefined;
  /** Contenido de la celda. Por defecto, el valor. */
  cell?: (row: T) => ReactNode;
  align?: "left" | "right";
  /** Primera columna: cabecera de la fila. */
  rowHeader?: boolean;
  /** Al elegir la columna, empieza de mayor a menor (cifras) en lugar de A→Z. */
  descFirst?: boolean;
  className?: string;
};

/**
 * Tabla con TanStack Table: se ordena tocando el título de cualquier columna (otra vez invierte),
 * los datos que faltan quedan siempre al final y, si se pide, lleva un buscador.
 */
export function DataTable<T>({
  data,
  columns,
  rowId,
  initialSort,
  pinned,
  search,
  onRowClick,
  rowClassName,
  minWidth = 480,
  empty = "Sin resultados",
  caption,
}: {
  data: T[];
  columns: Column<T>[];
  rowId: (row: T) => string;
  initialSort?: { id: string; desc: boolean };
  /** Filas fijas arriba (p. ej. el índice de referencia). */
  pinned?: (row: T) => boolean;
  search?: { placeholder: string; text: (row: T) => string };
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | false | undefined;
  minWidth?: number;
  empty?: string;
  caption?: string;
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSort ? [initialSort] : []);
  const [query, setQuery] = useState("");

  const defs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((c) => ({
        id: c.id,
        header: c.header,
        accessorFn: c.value ? (row: T) => c.value!(row) ?? undefined : undefined,
        enableSorting: Boolean(c.value),
        sortUndefined: "last",
        sortDescFirst: c.descFirst ?? false,
        cell: (ctx) => (c.cell ? c.cell(ctx.row.original) : String(ctx.getValue() ?? "—")),
        meta: c,
      })),
    [columns],
  );

  const table = useReactTable({
    data,
    columns: defs,
    getRowId: rowId,
    state: { sorting, globalFilter: query },
    onSortingChange: setSorting,
    onGlobalFilterChange: setQuery,
    globalFilterFn: (row, _id, q: string) => !search || matchesQuery(search.text(row.original), q),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const rows = table.getRowModel().rows;
  const ordered = pinned
    ? [...rows.filter((r) => pinned(r.original)), ...rows.filter((r) => !pinned(r.original))]
    : rows;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {search && (
        <label className="bg-surface-2 border-border-strong rounded-inner focus-within:outline-content flex items-center gap-2 border px-3 focus-within:outline-2 focus-within:outline-offset-2">
          <Search aria-hidden="true" className="text-muted h-4 w-4 shrink-0" />
          <span className="sr-only">{search.placeholder}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={search.placeholder}
            className="placeholder:text-muted h-10 min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm"
          />
        </label>
      )}
      <div className="-mx-5 overflow-x-auto overscroll-x-contain px-5 sm:-mx-6 sm:px-6">
        <table className="w-full text-sm tabular-nums" style={{ minWidth }}>
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="text-muted text-xs">
                {hg.headers.map((h) => {
                  const c = h.column.columnDef.meta as Column<T>;
                  const dir = h.column.getIsSorted();
                  const right = c.align === "right";
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                      className={cn("py-2 font-medium whitespace-nowrap", right ? "pl-3 text-right" : "pr-3 text-left")}
                    >
                      {h.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={h.column.getToggleSortingHandler()}
                          className={cn(
                            "hover:text-text inline-flex items-center gap-1 rounded-full py-1",
                            right && "flex-row-reverse",
                            dir && "text-text",
                          )}
                        >
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          <span aria-hidden="true" className={cn("text-[10px]", !dir && "opacity-30")}>
                            {dir === "asc" ? "▲" : "▼"}
                          </span>
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {ordered.map((row) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                className={cn(
                  "border-border border-t",
                  onRowClick && "hover:bg-surface-2 cursor-pointer",
                  rowClassName?.(row.original),
                )}
              >
                {row.getVisibleCells().map((cell) => {
                  const c = cell.column.columnDef.meta as Column<T>;
                  const Tag = c.rowHeader ? "th" : "td";
                  return (
                    <Tag
                      key={cell.id}
                      scope={c.rowHeader ? "row" : undefined}
                      className={cn(
                        "py-2.5",
                        c.align === "right" ? "pl-3 text-right" : "pr-3 text-left",
                        c.rowHeader && "font-medium",
                        c.className,
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </Tag>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {ordered.length === 0 && <p className="text-muted py-6 text-center text-sm">{empty}</p>}
      </div>
    </div>
  );
}
