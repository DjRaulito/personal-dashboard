"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import {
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
import {
  EmptyRow,
  GroupRow,
  TableScroll,
  TFoot,
  THead,
  Td,
  Th,
  Tr,
  type HideBelow,
  type SortDir,
  type SortState,
} from "./table";

export type Column<T> = {
  id: string;
  header: ReactNode;
  /** Cabecera corta para el móvil (p. ej. «R/V»). */
  short?: ReactNode;
  /** Valor para ordenar. Si falta (null), la fila va al final en cualquier orden. */
  value?: (row: T) => number | string | null | undefined;
  /** Contenido de la celda. Por defecto, el valor. */
  cell?: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  /** Primera columna: cabecera de la fila. */
  rowHeader?: boolean;
  /** Al elegir la columna, empieza de mayor a menor (cifras) en lugar de A→Z. */
  descFirst?: boolean;
  /** Se oculta por debajo de ese ancho. */
  hideBelow?: HideBelow;
  className?: string;
};

/**
 * La tabla de la app: se ordena tocando el título de cualquier columna (otra vez invierte), los
 * datos que faltan quedan siempre al final, puede agruparse, llevar totales y buscador. Hecha con
 * las piezas de `table.tsx`, igual que las tablas especiales.
 */
export function DataTable<T>({
  data,
  columns,
  rowId,
  initialSort,
  sort: controlledSort,
  sortHref,
  pinned,
  search,
  groups,
  footer,
  onRowClick,
  rowClassName,
  minWidth,
  empty = "Sin resultados",
  caption,
}: {
  data: T[];
  columns: Column<T>[];
  rowId: (row: T) => string;
  initialSort?: { id: string; desc: boolean };
  /** Orden decidido fuera (p. ej. en la URL): los datos ya llegan ordenados. */
  sort?: SortState | null;
  /** Con `sort`: enlace al que lleva tocar una columna. */
  sortHref?: (id: string, dir: "asc" | "desc") => string;
  /** Filas fijas arriba (p. ej. el índice de referencia). */
  pinned?: (row: T) => boolean;
  search?: { placeholder: string; text: (row: T) => string };
  /** Grupos en este orden; cada fila va al de `of(row)` y se ordena dentro de él. */
  groups?: { of: (row: T) => string; list: { id: string; label: ReactNode }[] };
  /** Filas de totales (usa Tr/Td de `table.tsx`). */
  footer?: ReactNode;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | false | undefined;
  minWidth?: number;
  empty?: ReactNode;
  caption?: string;
}) {
  const manual = controlledSort !== undefined;
  const [sorting, setSorting] = useState<SortingState>(initialSort ? [initialSort] : []);
  const [query, setQuery] = useState("");

  const defs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((c) => ({
        id: c.id,
        accessorFn: c.value ? (row: T) => c.value!(row) ?? undefined : undefined,
        enableSorting: Boolean(c.value),
        sortUndefined: "last",
        sortDescFirst: c.descFirst ?? false,
        meta: c,
      })),
    [columns],
  );

  const table = useReactTable({
    data,
    columns: defs,
    getRowId: rowId,
    state: { sorting, globalFilter: query },
    manualSorting: manual,
    onSortingChange: setSorting,
    onGlobalFilterChange: setQuery,
    globalFilterFn: (row, _id, q: string) => !search || matchesQuery(search.text(row.original), q),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const rows = table.getRowModel().rows.map((r) => r.original);
  const ordered = pinned ? [...rows.filter((r) => pinned(r)), ...rows.filter((r) => !pinned(r))] : rows;
  const sections = groups
    ? groups.list
        .map((g) => ({ ...g, rows: ordered.filter((r) => groups.of(r) === g.id) }))
        .filter((g) => g.rows.length > 0)
    : [{ id: "", label: null as ReactNode, rows: ordered }];

  const headerSort = (c: Column<T>) => {
    if (!c.value) return undefined;
    if (manual) {
      const dir: SortDir | false = controlledSort && controlledSort.id === c.id ? controlledSort.dir : false;
      const next: SortDir = dir ? (dir === "asc" ? "desc" : "asc") : c.descFirst ? "desc" : "asc";
      return { dir, href: sortHref?.(c.id, next) };
    }
    const col = table.getColumn(c.id)!;
    return { dir: col.getIsSorted(), onClick: () => col.toggleSorting(undefined, false) };
  };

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
      <TableScroll minWidth={minWidth} caption={caption}>
        <THead>
          {columns.map((c) => (
            <Th key={c.id} short={c.short} align={c.align} hideBelow={c.hideBelow} sort={headerSort(c)}>
              {c.header}
            </Th>
          ))}
        </THead>
        {sections.map((g) => (
          <tbody key={g.id}>
            {g.label && <GroupRow colSpan={columns.length}>{g.label}</GroupRow>}
            {g.rows.map((row) => (
              <Tr
                key={rowId(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(rowClassName?.(row) || undefined)}
              >
                {columns.map((c) => (
                  <Fragment key={c.id}>
                    <Td align={c.align} hideBelow={c.hideBelow} rowHeader={c.rowHeader} className={c.className}>
                      {c.cell ? c.cell(row) : String(c.value?.(row) ?? "—")}
                    </Td>
                  </Fragment>
                ))}
              </Tr>
            ))}
          </tbody>
        ))}
        {ordered.length === 0 && (
          <tbody>
            <EmptyRow colSpan={columns.length}>{empty}</EmptyRow>
          </tbody>
        )}
        {footer && ordered.length > 0 && <TFoot>{footer}</TFoot>}
      </TableScroll>
    </div>
  );
}
