"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { refreshFundsAction } from "@/app/(app)/inversiones/carteras/actions";
import { buttonClass } from "@/components/ui";

/**
 * Busca los fondos nuevos y actualiza los que no se han descargado hoy, por tandas
 * (cada tanda es una llamada corta al servidor). Arranca solo si hay pendientes.
 */
export function FundsRefresher({ pending, runToken }: { pending: number; runToken: number }) {
  const router = useRouter();
  const [state, setState] = useState<{ running: boolean; done: number; failed: number; left: number } | null>(null);
  const running = useRef(false);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    let done = 0;
    let failed = 0;
    let left = pending;
    setState({ running: true, done, failed, left });
    try {
      for (let round = 0; round < 40; round++) {
        const r = await refreshFundsAction();
        done += r.ok;
        failed += r.notFound + r.errors;
        left = r.remaining;
        setState({ running: true, done, failed, left });
        router.refresh();
        if (r.remaining === 0 || r.processed === 0) break;
      }
    } catch {
      // se reintenta en la próxima visita o con el botón
    } finally {
      running.current = false;
      setState((s) => (s ? { ...s, running: false } : s));
      router.refresh();
    }
  }, [pending, router]);

  useEffect(() => {
    if (pending > 0) void run();
    // runToken: se vuelve a lanzar al añadir fondos
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runToken]);

  if (!state && pending === 0) return null;
  return (
    <div role="status" className="bg-surface-2 rounded-inner flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
      {state?.running ? (
        <>
          <span
            aria-hidden="true"
            className="bg-finance h-2 w-2 animate-pulse rounded-full motion-reduce:animate-none"
          />
          <span>
            Descargando precios… {state.done} listos
            {state.left > 0 && `, quedan ${state.left}`}
            {state.failed > 0 && ` · ${state.failed} sin datos`}
          </span>
        </>
      ) : state ? (
        <span>
          Precios al día: {state.done} actualizados
          {state.failed > 0 && ` · ${state.failed} sin datos (lo verás en su fila)`}.
        </span>
      ) : (
        <>
          <span>Hay {pending} fondos por actualizar.</span>
          <button type="button" className={buttonClass.secondary} onClick={() => void run()}>
            Actualizar
          </button>
        </>
      )}
    </div>
  );
}
