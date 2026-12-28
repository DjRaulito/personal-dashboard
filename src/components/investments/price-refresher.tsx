"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { cn } from "@/components/kit/cn";
import { dismiss, notify } from "@/components/kit/feedback";
import { Sheet } from "@/components/sheet";
import { buttonClass } from "@/components/ui";

const KEY = "prices-refreshed-at";

/**
 * Botón «Actualizar precios». También actualiza solo al abrir la página (como mucho cada 30 min;
 * cada 6 h si no está desfasado nada y el mercado ya cerró), para que el precio de hoy no se quede
 * en el de la primera visita del día. El resultado sale en un aviso; la actualización automática
 * solo avisa si falla.
 */
export function PriceRefresher({
  stale,
  auto = true,
  className,
  label = "Actualizar precios",
}: {
  stale: boolean;
  auto?: boolean;
  className?: string;
  label?: React.ReactNode;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const started = useRef(false);
  const toast = useRef<string | null>(null);

  const run = useCallback(
    async (manual: boolean) => {
      setLoading(true);
      if (toast.current) dismiss(toast.current);
      try {
        localStorage.setItem(KEY, String(Date.now()));
      } catch {
        // sin almacenamiento
      }
      try {
        const r = await fetch("/api/investments/refresh", { method: "POST" });
        if (!r.ok) throw new Error(String(r.status));
        const res: { prices: number; resolved: number; errors?: string[] } = await r.json();
        const problems = res.errors ?? [];
        setErrors(problems);
        if (manual) {
          if (problems.length)
            toast.current = notify(
              problems.length === 1 ? "Precios al día, 1 aviso" : `Precios al día, ${problems.length} avisos`,
              {
                type: "info",
                action: { label: "Ver", onClick: () => setOpen(true) },
              },
            );
          else toast.current = notify("Precios al día");
        }
        if (res.prices > 0 || res.resolved > 0) router.refresh();
      } catch {
        toast.current = notify("No se han podido actualizar los precios", {
          type: "error",
          action: { label: "Reintentar", onClick: () => void run(true) },
        });
      } finally {
        setLoading(false);
      }
    },
    [router],
  );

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
    if (!recent) void run(false);
  }, [stale, auto, run]);

  return (
    <>
      <button
        type="button"
        aria-label="Actualizar precios"
        aria-busy={loading}
        onClick={() => void run(true)}
        disabled={loading}
        className={cn(buttonClass.secondary, className)}
      >
        <RefreshCw
          aria-hidden="true"
          className={cn("h-4 w-4 shrink-0", loading && "animate-spin motion-reduce:animate-none")}
        />
        {label}
      </button>
      {open && (
        <Sheet side onClose={() => setOpen(false)} title="Avisos al actualizar precios">
          <ul className="flex list-disc flex-col gap-2 pl-4 text-sm">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}
