"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { clsx } from "clsx";
import { Pencil, X } from "lucide-react";
import { deleteTransactions, setTransactionsCategory } from "@/app/(app)/finanzas/actions";
import { buttonClass, inputClass } from "@/components/ui";
import type { categoryOptions } from "@/lib/finance/categories";
import { formatCents } from "@/lib/finance/money";
import { suggestPattern } from "@/lib/finance/rules";
import { CategoryOptions } from "./category-select";
import { TransactionForm, type TransactionFormValues } from "./transaction-form";
import { Select } from "@/components/kit/select";
import { ask, settle } from "@/components/kit/feedback";
import { TableScroll, THead, Td, Th } from "@/components/kit/table";
import { useSort } from "@/components/kit/use-sort";

export interface TableRow extends TransactionFormValues {
  accountName: string;
  currency: string;
  categoryLabel: string | null;
}

const dateFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });

// Columnas por las que se puede ordenar (las filas ya llegan de la más reciente a la más antigua)
const SORT_COLUMNS = {
  date: { value: (r: TableRow) => r.booked_on, descFirst: true },
  concept: { value: (r: TableRow) => r.description.toLocaleLowerCase("es") },
  category: { value: (r: TableRow) => r.categoryLabel?.toLocaleLowerCase("es") ?? null },
  amount: { value: (r: TableRow) => r.amount_cents, descFirst: true },
};

export function TransactionsTable({
  rows: data,
  accounts,
  categoryGroups,
  today,
}: {
  rows: TableRow[];
  accounts: { id: string; name: string }[];
  categoryGroups: ReturnType<typeof categoryOptions>;
  today: string;
}) {
  const { sorted: rows, header } = useSort(data, SORT_COLUMNS, { id: "date", dir: "desc" });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [bulkCategory, setBulkCategory] = useState("");
  const [pending, startTransition] = useTransition();

  const [anchor, setAnchor] = useState<number | null>(null);

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  // Clic: alterna la fila. Mayúsculas + clic: selecciona el tramo desde la última fila tocada
  const select = (index: number, range: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (range && anchor !== null) {
        const [a, b] = anchor < index ? [anchor, index] : [index, anchor];
        for (let i = a; i <= b; i++) next.add(rows[i].id);
      } else if (next.has(rows[index].id)) next.delete(rows[index].id);
      else next.add(rows[index].id);
      return next;
    });
    setAnchor(index);
  };

  const ids = [...selected];
  const clear = () => {
    setSelected(new Set());
    setAnchor(null);
  };
  const runBulk = (fn: () => Promise<void>) =>
    startTransition(async () => {
      await fn();
      clear();
    });

  return (
    <div>
      <div className="bg-surface-2 rounded-inner mb-3 flex min-h-11 flex-wrap items-center gap-2 px-3 py-1.5">
        {ids.length === 0 ? (
          <>
            <span className="text-muted text-sm">
              Toca una fila para seleccionarla<span className="hidden sm:inline"> · Mayús + clic para un tramo</span>
            </span>
            <button
              type="button"
              onClick={() => setSelected(new Set(rows.map((r) => r.id)))}
              className="tap text-muted hover:text-text ml-auto px-2 text-sm underline-offset-2 hover:underline"
            >
              Seleccionar todos
            </button>
          </>
        ) : (
          <>
            <span className="text-sm font-medium tabular-nums" aria-live="polite">
              {ids.length} {ids.length === 1 ? "seleccionado" : "seleccionados"}
            </span>
            <Select
              aria-label="Categoría para los seleccionados"
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value)}
              className={`${inputClass} w-auto max-w-64 py-1.5`}
            >
              <option value="">Elegir categoría…</option>
              <option value="none">Quitar categoría</option>
              <CategoryOptions groups={categoryGroups} />
            </Select>
            <button
              type="button"
              disabled={pending || !bulkCategory}
              className={buttonClass.secondary}
              onClick={() => runBulk(() => setTransactionsCategory(ids, bulkCategory === "none" ? null : bulkCategory))}
            >
              Aplicar
            </button>
            <button
              type="button"
              disabled={pending}
              className={buttonClass.danger}
              onClick={async () => {
                if (await ask(`¿Borrar ${ids.length} movimientos?`))
                  runBulk(() => settle(() => deleteTransactions(ids), `${ids.length} movimientos borrados`));
              }}
            >
              Borrar
            </button>
            <span className="ml-auto flex gap-1">
              {!allSelected && (
                <button
                  type="button"
                  onClick={() => setSelected(new Set(rows.map((r) => r.id)))}
                  className="tap text-muted hover:text-text px-2 text-sm underline-offset-2 hover:underline"
                >
                  Todos
                </button>
              )}
              <button
                type="button"
                onClick={clear}
                className="tap text-muted hover:text-text px-2 text-sm underline-offset-2 hover:underline"
              >
                Quitar selección
              </button>
            </span>
          </>
        )}
      </div>

      <TableScroll tableProps={{ role: "grid", "aria-multiselectable": true }}>
        <THead>
          <Th hideBelow="sm" sort={header("date")}>
            Fecha
          </Th>
          <Th sort={header("concept")}>Concepto</Th>
          <Th hideBelow="sm" sort={header("category")}>
            Categoría
          </Th>
          <Th align="right" sort={header("amount")}>
            Importe
          </Th>
          <Th align="right">
            <span className="sr-only">Acciones</span>
          </Th>
        </THead>
        <tbody>
          {rows.map((r, i) => (
            <Row
              key={r.id}
              row={r}
              selected={selected.has(r.id)}
              onSelect={(range) => select(i, range)}
              editing={editing === r.id}
              onEdit={() => setEditing(editing === r.id ? null : r.id)}
              editor={
                <TransactionForm
                  accounts={accounts}
                  categoryGroups={categoryGroups}
                  transaction={r}
                  today={today}
                  onDone={() => setEditing(null)}
                />
              }
            />
          ))}
        </tbody>
      </TableScroll>
    </div>
  );
}

// Los clics en botones y enlaces de la fila no la seleccionan
const isControl = (target: EventTarget) =>
  target instanceof Element && Boolean(target.closest("a, button, input, select, textarea, label"));

function Row({
  row,
  selected,
  onSelect,
  editing,
  onEdit,
  editor,
}: {
  row: TableRow;
  selected: boolean;
  onSelect: (range: boolean) => void;
  editing: boolean;
  onEdit: () => void;
  editor: React.ReactNode;
}) {
  const ruleHref = `/ajustes/finanzas/categorias?patron=${encodeURIComponent(suggestPattern(row.description))}${
    row.category_id ? `&categoria=${row.category_id}` : ""
  }#nueva-regla`;
  return (
    <>
      <tr
        aria-selected={selected}
        tabIndex={0}
        onClick={(e) => {
          if (!isControl(e.target)) onSelect(e.shiftKey);
        }}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && e.target === e.currentTarget) {
            e.preventDefault();
            onSelect(e.shiftKey);
          }
        }}
        className={clsx(
          "border-border focus-visible:outline-content cursor-pointer border-t transition-colors duration-100 select-none focus-visible:outline-2 focus-visible:-outline-offset-2",
          selected ? "bg-finance/12 shadow-[inset_3px_0_0_var(--color-finance)]" : "hover:bg-surface-2/60",
        )}
      >
        <Td hideBelow="sm" className="text-muted whitespace-nowrap">
          {dateFmt.format(new Date(`${row.booked_on}T00:00:00Z`))}
        </Td>
        <Td className="w-full max-w-0">
          <span className="block truncate" title={row.description}>
            {row.description}
          </span>
          {/* En el móvil la fecha y la categoría van aquí debajo */}
          <span className="text-muted block truncate text-xs">
            <span className="tabular-nums sm:hidden">
              {shortDate.format(new Date(`${row.booked_on}T00:00:00Z`))} ·{" "}
            </span>
            <span className="sm:hidden">{row.categoryLabel ?? "Sin categoría"} · </span>
            {row.accountName}
          </span>
        </Td>
        <Td hideBelow="sm">
          {row.categoryLabel ? (
            <span className="bg-surface-2 inline-block rounded-full px-2.5 py-1 text-xs whitespace-nowrap">
              {row.categoryLabel}
            </span>
          ) : (
            <span className="text-attention text-xs whitespace-nowrap">Sin categoría</span>
          )}
        </Td>
        <Td align="right" className="font-semibold">
          <span className={row.amount_cents > 0 ? "text-finance" : undefined}>
            {formatCents(row.amount_cents, row.currency, { signed: row.amount_cents > 0 })}
          </span>
        </Td>
        <Td align="right" className="py-0 pl-1 sm:pl-2">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`${editing ? "Cerrar" : "Editar"} ${row.description}`}
            aria-expanded={editing}
            className="text-muted hover:text-text -mr-3 inline-flex h-11 w-11 items-center justify-center text-xs underline-offset-2 hover:underline sm:mr-0 sm:h-auto sm:w-auto sm:px-2 sm:py-2"
          >
            {editing ? (
              <X aria-hidden="true" className="h-4 w-4 sm:hidden" />
            ) : (
              <Pencil aria-hidden="true" className="h-4 w-4 sm:hidden" strokeWidth={1.75} />
            )}
            <span className="hidden sm:inline">{editing ? "Cerrar" : "Editar"}</span>
          </button>
          <Link
            href={ruleHref}
            className="text-muted hover:text-text hidden px-2 text-xs underline-offset-2 hover:underline sm:inline"
          >
            Crear regla
          </Link>
        </Td>
      </tr>
      {editing && (
        <tr>
          <td colSpan={5} className="pb-4">
            {/* w-0 + min-w-full: el formulario se adapta a la tabla en vez de ensancharla */}
            <div className="bg-surface-2 rounded-inner w-0 min-w-full p-4">{editor}</div>
          </td>
        </tr>
      )}
    </>
  );
}
