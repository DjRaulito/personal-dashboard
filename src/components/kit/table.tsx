import Link from "next/link";
import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes, HTMLAttributes } from "react";
import { cn } from "./cn";

/*
 * Piezas de TODAS las tablas de la app (DESIGN.md → Tablas). Las tablas ordenables usan
 * DataTable, que está hecha con estas mismas piezas; las especiales (selección múltiple, pesos
 * editables, matrices) las usan directamente. Cambiar el aspecto aquí lo cambia en todas.
 */

export type SortDir = "asc" | "desc";
export interface SortState {
  id: string;
  dir: SortDir;
}
export type Align = "left" | "right" | "center";
/** Columna que se oculta en pantallas estrechas. */
export type HideBelow = "sm" | "md" | "lg";

const HIDE: Record<HideBelow, string> = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
};
const ALIGN: Record<Align, string> = {
  left: "pr-3 text-left first:pl-0",
  right: "pl-3 text-right whitespace-nowrap",
  center: "px-1.5 text-center",
};

/** Ordena dejando siempre al final lo que no tiene dato. Textos en orden español. */
export function compareNullsLast(
  x: number | string | null | undefined,
  y: number | string | null | undefined,
  dir: SortDir,
): number {
  const xNull = x == null || (typeof x === "number" && Number.isNaN(x));
  const yNull = y == null || (typeof y === "number" && Number.isNaN(y));
  if (xNull || yNull) return xNull && yNull ? 0 : xNull ? 1 : -1;
  const c =
    typeof x === "string" || typeof y === "string" ? String(x).localeCompare(String(y), "es") : x - (y as number);
  return dir === "asc" ? c : -c;
}

export function sortRows<T>(rows: T[], value: (row: T) => number | string | null | undefined, dir: SortDir): T[] {
  return rows
    .map((row, i) => ({ row, i, v: value(row) }))
    .sort((a, b) => compareNullsLast(a.v, b.v, dir) || a.i - b.i)
    .map((x) => x.row);
}

/**
 * Contenedor con desplazamiento lateral. Sale hasta el borde del bloque (usa `--pad`, el
 * relleno de Tile y Sheet) para aprovechar todo el ancho en el móvil.
 */
export function TableScroll({
  children,
  minWidth,
  caption,
  className,
  tableClassName,
  tableProps,
}: {
  children: ReactNode;
  minWidth?: number;
  caption?: string;
  className?: string;
  tableClassName?: string;
  tableProps?: HTMLAttributes<HTMLTableElement>;
}) {
  return (
    <div className={cn("relative -mx-(--pad) overflow-x-auto overscroll-x-contain px-(--pad)", className)}>
      <table
        {...tableProps}
        className={cn("narrow w-full text-[15px] tabular-nums", tableClassName)}
        style={minWidth ? { minWidth } : undefined}
      >
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export function THead({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <thead className={className}>
      <tr className="text-muted text-[13px]">{children}</tr>
    </thead>
  );
}

/** Flecha de orden: ▲ ascendente, ▼ descendente; tenue si la columna no ordena ahora. */
function SortMark({ dir }: { dir: SortDir | false }) {
  return (
    <span aria-hidden="true" className={cn("text-[10px]", !dir && "opacity-30")}>
      {dir === "asc" ? "▲" : "▼"}
    </span>
  );
}

/**
 * Cabecera de columna. Con `sort` es un botón (o un enlace con `sort.href`) que ordena; la
 * etiqueta corta (`short`) se usa en el móvil.
 */
export function Th({
  children,
  short,
  align = "left",
  hideBelow,
  sort,
  className,
  ...rest
}: Omit<ThHTMLAttributes<HTMLTableCellElement>, "align"> & {
  short?: ReactNode;
  align?: Align;
  hideBelow?: HideBelow;
  sort?: { dir: SortDir | false; onClick?: () => void; href?: string };
}) {
  const label = short ? (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="hidden sm:inline">{children}</span>
    </>
  ) : (
    children
  );
  const control = cn(
    "hover:text-text inline-flex items-center gap-1 rounded-full py-1 whitespace-nowrap pointer-coarse:py-2",
    align === "right" && "flex-row-reverse",
    sort?.dir && "text-text font-semibold",
  );
  return (
    <th
      scope="col"
      aria-sort={sort ? (sort.dir === "asc" ? "ascending" : sort.dir === "desc" ? "descending" : "none") : undefined}
      className={cn("py-2 font-medium whitespace-nowrap", ALIGN[align], hideBelow && HIDE[hideBelow], className)}
      {...rest}
    >
      {sort?.href ? (
        <Link href={sort.href} scroll={false} className={control}>
          {label}
          <SortMark dir={sort.dir} />
        </Link>
      ) : sort ? (
        <button type="button" onClick={sort.onClick} className={control}>
          {label}
          <SortMark dir={sort.dir} />
        </button>
      ) : (
        label
      )}
    </th>
  );
}

/** Fila del cuerpo: línea fina arriba; con `onClick`, resalta al pasar. */
export function Tr({
  children,
  className,
  interactive,
  ...rest
}: HTMLAttributes<HTMLTableRowElement> & { interactive?: boolean }) {
  return (
    <tr
      className={cn(
        "border-border border-t",
        (interactive || rest.onClick) && "hover:bg-surface-2 cursor-pointer",
        className,
      )}
      {...rest}
    >
      {children}
    </tr>
  );
}

/** Celda. `rowHeader` la convierte en la cabecera de la fila (primera columna, nombre). */
export function Td({
  children,
  align = "left",
  hideBelow,
  rowHeader,
  className,
  ...rest
}: Omit<TdHTMLAttributes<HTMLTableCellElement>, "align"> & {
  align?: Align;
  hideBelow?: HideBelow;
  rowHeader?: boolean;
}) {
  const Tag = rowHeader ? "th" : "td";
  return (
    <Tag
      scope={rowHeader ? "row" : undefined}
      className={cn("py-2.5", ALIGN[align], rowHeader && "font-medium", hideBelow && HIDE[hideBelow], className)}
      {...(rest as TdHTMLAttributes<HTMLTableCellElement>)}
    >
      {children}
    </Tag>
  );
}

/** Título de un grupo de filas (p. ej. subtipo de fondo). */
export function GroupRow({ children, colSpan }: { children: ReactNode; colSpan: number }) {
  return (
    <tr>
      <th scope="rowgroup" colSpan={colSpan} className="text-muted pt-4 pb-1 text-left text-xs font-semibold">
        {children}
      </th>
    </tr>
  );
}

/** Pie con totales: línea más marcada y cifras en negrita. */
export function TFoot({ children }: { children: ReactNode }) {
  return <tfoot className="border-border-strong border-t-2 font-semibold [&_td]:py-3 [&_th]:py-3">{children}</tfoot>;
}

/** Fila vacía con mensaje, ocupando todo el ancho. */
export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="text-muted py-6 text-center text-sm">
        {children}
      </td>
    </tr>
  );
}
