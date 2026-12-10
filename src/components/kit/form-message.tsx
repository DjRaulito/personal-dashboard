"use client";

import { useEffect, useRef } from "react";
import { clsx } from "clsx";
import { notify } from "./feedback";

/**
 * Resultado de una acción de formulario. Lo que sale bien se anuncia con un aviso flotante (que
 * sigue visible aunque se cierre la ventana); los errores se quedan junto al formulario.
 */
export function FormMessage({ state }: { state: { ok: boolean; message?: string } }) {
  const shown = useRef<typeof state | null>(null);
  useEffect(() => {
    if (!state.ok || !state.message || shown.current === state) return;
    shown.current = state;
    notify(state.message, { timeout: Math.min(9000, 3500 + state.message.length * 40) });
  }, [state]);
  if (!state.message || state.ok) return null;
  return (
    <p role="alert" className={clsx("bg-surface-2 rounded-inner text-attention px-3.5 py-2.5 text-sm")}>
      <span aria-hidden="true">! </span>
      {state.message}
    </p>
  );
}
