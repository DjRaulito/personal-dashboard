"use client";

import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { clsx } from "clsx";
import { syncBankStatements } from "@/app/(app)/finanzas/actions";
import { notify } from "@/components/kit/feedback";
import { buttonClass } from "@/components/ui";

/** Botón «Sincronizar extractos»: lee los PDF nuevos de la carpeta «Extractos» de Drive. */
export function SyncStatementsButton() {
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      try {
        const r = await syncBankStatements();
        notify(r.message, { type: r.ok ? "success" : "error", timeout: Math.min(12000, 4000 + r.message.length * 40) });
      } catch {
        notify("No se han podido sincronizar los extractos", { type: "error" });
      }
    });
  return (
    <button type="button" disabled={pending} onClick={run} className={buttonClass.primary}>
      <RefreshCw aria-hidden="true" className={clsx("h-4 w-4", pending && "animate-spin motion-reduce:animate-none")} />
      {pending ? "Leyendo extractos…" : "Sincronizar extractos"}
    </button>
  );
}
