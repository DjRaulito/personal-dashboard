"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { deleteOperation, updateOperation } from "@/app/(app)/inversiones/actions";
import { buttonClass, inputClass } from "@/components/ui";
import { ask, settle } from "@/components/kit/feedback";
import { DateInput } from "@/components/kit/date-input";
import { OPERATION_LABELS, type BoardOperation } from "@/lib/investments/board";
import { day, eur, num } from "./format";

/** Una operación de la posición, que se edita o se borra en la misma fila. */
export function OperationRow({ op, currency }: { op: BoardOperation; currency: string }) {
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
