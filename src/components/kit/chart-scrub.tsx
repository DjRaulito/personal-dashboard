"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "./cn";

/**
 * Marca un punto de un gráfico al tocarlo o arrastrar (dedo), al pasar por encima (ratón) o con
 * las flechas (teclado). Con el dedo el punto se queda marcado al soltar; se quita tocando fuera.
 * `data-base-ui-swipe-ignore`: dentro de una hoja (Sheet) arrastrar por el gráfico no la mueve.
 */
export function useChartScrub({ count, onChange }: { count: number; onChange?: (index: number | null) => void }) {
  const [active, setActiveState] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const last = count - 1;

  const setActive = (i: number | null) => {
    setActiveState(i);
    onChange?.(i);
  };
  const pick = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || r.width === 0 || count === 0) return;
    const t = Math.min(0.9999, Math.max(0, (clientX - r.left) / r.width));
    setActive(Math.floor(t * count));
  };

  // Con el dedo el punto se queda: se quita al tocar fuera del gráfico
  const sticky = useRef(false);
  useEffect(() => {
    if (active == null || !sticky.current) return;
    const off = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) {
        sticky.current = false;
        setActiveState(null);
        onChange?.(null);
      }
    };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [active, onChange]);

  const bind = {
    ref: box,
    role: "slider" as const,
    tabIndex: 0,
    "aria-valuemin": 0,
    "aria-valuemax": Math.max(0, last),
    "aria-valuenow": active ?? Math.max(0, last),
    "data-base-ui-swipe-ignore": "",
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      sticky.current = e.pointerType !== "mouse";
      pick(e.clientX);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" || e.buttons) pick(e.clientX);
    },
    onPointerLeave: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse") setActive(null);
    },
    onPointerCancel: () => setActive(null),
    onKeyDown: (e: React.KeyboardEvent) => {
      const jump = e.shiftKey ? Math.max(1, Math.round(count / 20)) : 1;
      const from = active ?? last;
      if (e.key === "ArrowLeft") setActive(Math.max(0, from - jump));
      else if (e.key === "ArrowRight") setActive(Math.min(last, from + jump));
      else if (e.key === "Home") setActive(0);
      else if (e.key === "End") setActive(last);
      else if (e.key === "Escape") setActive(null);
      else return;
      e.preventDefault();
    },
    onBlur: () => {
      if (!sticky.current) setActive(null);
    },
  };
  return { active, setActive, bind };
}

/**
 * Capa que va encima de un gráfico (posición absoluta, ocupa todo) y lo divide en tantas columnas
 * iguales como puntos. Al marcar una, dibuja una línea vertical y la ficha de ese punto.
 *
 * Recibe textos y fichas ya hechos (no funciones) para poder usarse desde componentes de servidor.
 */
export function ChartScrub({
  label,
  texts,
  tips,
  className,
  line = true,
}: {
  /** Nombre accesible del gráfico, p. ej. «Valor de la cartera por día» */
  label: string;
  /** Texto para lectores de pantalla de cada punto */
  texts: string[];
  /** Contenido de la ficha de cada punto (mismo orden que `texts`) */
  tips: ReactNode[];
  className?: string;
  /** Línea vertical en el punto marcado (en barras no hace falta) */
  line?: boolean;
}) {
  const count = texts.length;
  const { active, bind } = useChartScrub({ count });
  if (count === 0) return null;
  const center = (i: number) => ((i + 0.5) / count) * 100;
  return (
    <div
      {...bind}
      aria-label={label}
      aria-valuetext={texts[active ?? count - 1]}
      className={cn(
        "focus-visible:outline-finance absolute inset-0 z-10 cursor-crosshair touch-pan-y outline-offset-4 select-none",
        className,
      )}
    >
      {active != null && (
        <>
          {line && (
            <span
              aria-hidden="true"
              className="bg-border-strong pointer-events-none absolute inset-y-0 w-px"
              style={{ left: `${center(active)}%` }}
            />
          )}
          <div
            aria-hidden="true"
            className={cn(
              "bg-surface-solid border-border-strong rounded-inner pointer-events-none absolute bottom-full mb-2 min-w-44 border px-3 py-2 text-xs whitespace-nowrap shadow-lg",
              active < count / 2 ? "" : "-translate-x-full",
            )}
            style={{ left: `${center(active)}%` }}
          >
            {tips[active]}
          </div>
        </>
      )}
    </div>
  );
}
