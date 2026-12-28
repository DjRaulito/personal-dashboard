"use client";

import { useState, useTransition } from "react";
import { Mail } from "lucide-react";
import { syncFromMail, type MailSyncSummary } from "@/app/(app)/inversiones/actions";
import { cn } from "@/components/kit/cn";
import { notify } from "@/components/kit/feedback";
import { Sheet } from "@/components/sheet";
import { buttonClass } from "@/components/ui";
import { formatCents } from "@/lib/finance/money";

const dateFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const qtyFmt = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 4 });

/**
 * Botón «Actualizar desde el correo»: lee la etiqueta MYINVESTOR de Gmail y añade lo que falte.
 * El resultado sale en un aviso; si hay operaciones nuevas o correos sin leer, «Ver» los enseña.
 */
export function MailSync({
  className,
  label = "Actualizar desde el correo",
}: {
  className?: string;
  label?: React.ReactNode;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<MailSyncSummary | null>(null);
  const [open, setOpen] = useState(false);

  const run = () =>
    start(async () => {
      try {
        const r = await syncFromMail();
        setResult(r);
        const more = !!r.added?.length || !!r.unreadable?.length;
        notify(r.message, {
          type: r.ok ? "success" : "error",
          timeout: Math.min(10000, 4000 + r.message.length * 40),
          action: more ? { label: "Ver", onClick: () => setOpen(true) } : undefined,
        });
      } catch {
        notify("No se ha podido leer el correo", { type: "error" });
      }
    });

  return (
    <>
      <button
        type="button"
        aria-label="Actualizar desde el correo"
        aria-busy={pending}
        className={cn(buttonClass.secondary, className)}
        disabled={pending}
        onClick={run}
      >
        <Mail
          aria-hidden="true"
          className={cn("h-4 w-4 shrink-0", pending && "animate-pulse motion-reduce:animate-none")}
        />
        {label}
      </button>
      {open && (
        <Sheet side onClose={() => setOpen(false)} title="Actualización desde el correo">
          <div className="flex flex-col gap-5 text-sm">
            {!!result?.added?.length && (
              <div>
                <h3 className="mb-2 font-semibold">Operaciones añadidas</h3>
                <ul className="flex flex-col gap-2">
                  {result.added.map((o, i) => (
                    <li key={i} className="tabular-nums">
                      {o.type === "buy" ? "Compra" : "Venta"} de {o.name}
                      <span className="text-muted block text-xs">
                        {dateFmt.format(new Date(o.date))} · {qtyFmt.format(o.quantity)} part.
                        {o.amountEur != null && ` · ${formatCents(Math.round(o.amountEur * 100))}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!!result?.unreadable?.length && (
              <div>
                <h3 className="mb-2 font-semibold">Correos que no se han podido leer</h3>
                <ul className="text-muted flex list-disc flex-col gap-1 pl-4">
                  {result.unreadable.map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
