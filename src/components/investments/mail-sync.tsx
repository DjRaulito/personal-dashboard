"use client";

import { useState, useTransition } from "react";
import { syncFromMail, type MailSyncSummary } from "@/app/(app)/inversiones/actions";
import { buttonClass } from "@/components/ui";
import { formatCents } from "@/lib/finance/money";
import { Disclosure } from "@/components/kit/disclosure";

const dateFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const qtyFmt = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 4 });

/** Botón «Actualizar desde el correo»: lee la etiqueta MYINVESTOR de Gmail y añade lo que falte. */
export function MailSync() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<MailSyncSummary | null>(null);

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className={buttonClass.secondary}
        disabled={pending}
        onClick={() => start(async () => setResult(await syncFromMail()))}
      >
        {pending ? "Leyendo el correo…" : "Actualizar desde el correo"}
      </button>
      <div role="status" aria-live="polite" className="text-xs">
        {result && (
          <div className="flex flex-col gap-1">
            <p className={result.ok ? "text-muted" : "text-expense"}>{result.message}</p>
            {!!result.added?.length && (
              <ul className="text-muted flex flex-col gap-0.5">
                {result.added.map((o, i) => (
                  <li key={i} className="tabular-nums">
                    {dateFmt.format(new Date(o.date))} · {o.type === "buy" ? "Compra" : "Venta"} · {o.name} ·{" "}
                    {qtyFmt.format(o.quantity)} part.
                    {o.amountEur != null && ` · ${formatCents(Math.round(o.amountEur * 100))}`}
                  </li>
                ))}
              </ul>
            )}
            {!!result.unreadable?.length && (
              <Disclosure summaryClassName="text-muted cursor-pointer" summary={<>Ver correos sin leer</>}>
                <ul className="text-muted mt-1 list-disc pl-4">
                  {result.unreadable.slice(0, 10).map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </Disclosure>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
