"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Disclosure } from "@/components/kit/disclosure";

const KEY = "prices-refreshed-at";

/**
 * Actualiza precios y tipos de cambio al abrir la página (como mucho cada 30 min; cada 6 h si
 * no está desfasado nada y el mercado ya cerró) o con el botón. Así el precio de hoy no se
 * queda en el de la primera visita del día.
 */
export function PriceRefresher({ stale, auto = true }: { stale: boolean; auto?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [errors, setErrors] = useState<string[]>([]);
  const started = useRef(false);

  const run = useCallback(() => {
    setState("loading");
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      // sin almacenamiento
    }
    fetch("/api/investments/refresh", { method: "POST" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((res: { prices: number; resolved: number; errors: string[] }) => {
        setErrors(res.errors ?? []);
        setState("done");
        if (res.prices > 0 || res.resolved > 0) router.refresh();
      })
      .catch(() => setState("error"));
  }, [router]);

  useEffect(() => {
    if (!auto || started.current) return;
    started.current = true;
    const hour = Number(
      new Intl.DateTimeFormat("es-ES", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Madrid" }).format(
        new Date(),
      ),
    );
    // Entre las 9 y las 23 (bolsas europeas y de EE. UU. abiertas) se refresca a menudo
    const minutes = stale || (hour >= 9 && hour < 23) ? 30 : 360;
    let recent = false;
    try {
      recent = Date.now() - Number(localStorage.getItem(KEY) ?? 0) < minutes * 60 * 1000;
    } catch {
      // sin almacenamiento: actualizar igualmente
    }
    if (!recent) run();
  }, [stale, auto, run]);

  return (
    <div role="status" className="text-muted flex flex-col gap-1 text-xs">
      <div className="flex items-center gap-3 whitespace-nowrap">
        <button
          type="button"
          onClick={run}
          disabled={state === "loading"}
          className="tap hover:text-text underline-offset-2 hover:underline disabled:opacity-60"
        >
          {state === "loading" ? "Actualizando precios…" : "Actualizar precios"}
        </button>
        {state === "done" && <span>{errors.length ? `Hecho, con ${errors.length} avisos` : "Precios al día"}</span>}
        {state === "error" && <span>No se pudieron actualizar</span>}
      </div>
      {errors.length > 0 && (
        <Disclosure summaryClassName="cursor-pointer" summary={<>Ver avisos</>}>
          <ul className="mt-1 list-disc pl-4">
            {errors.slice(0, 12).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Disclosure>
      )}
    </div>
  );
}
