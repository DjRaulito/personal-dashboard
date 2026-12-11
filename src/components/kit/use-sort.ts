import { useMemo, useState } from "react";
import { sortRows, type SortDir, type SortState } from "./table";

type Getter<T> = { value: (row: T) => number | string | null | undefined; descFirst?: boolean };

/**
 * Orden por columnas para tablas hechas a mano con las piezas de `table.tsx` (las mismas reglas
 * que DataTable: tocar otra vez invierte, cifras empiezan de mayor a menor, sin dato al final).
 */
export function useSort<T>(rows: T[], columns: Record<string, Getter<T>>, initial: SortState | null = null) {
  const [sort, setSort] = useState<SortState | null>(initial);
  const sorted = useMemo(
    () => (sort && columns[sort.id] ? sortRows(rows, columns[sort.id].value, sort.dir) : rows),
    [rows, sort, columns],
  );
  const header = (id: string) => ({
    dir: (sort?.id === id ? sort.dir : false) as SortDir | false,
    onClick: () =>
      setSort((s) =>
        s?.id === id
          ? { id, dir: s.dir === "asc" ? "desc" : "asc" }
          : { id, dir: columns[id].descFirst ? "desc" : "asc" },
      ),
  });
  return { sorted, sort, header };
}
