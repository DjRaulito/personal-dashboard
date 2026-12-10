import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Une clases y resuelve conflictos de Tailwind (la última gana), conociendo los radios propios
const twMerge = extendTailwindMerge({
  extend: { theme: { radius: ["tile", "inner"] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Panel flotante (menús, desplegables, avisos): cristal denso con desenfoque. */
export const popupClass =
  "bg-surface-solid text-text border-border-strong rounded-inner border shadow-[0_18px_50px_-12px_rgb(0_0_0/0.65)] backdrop-blur-[28px] backdrop-saturate-150 outline-none";

/** Animación de entrada y salida de los paneles flotantes (respeta «reducir movimiento»). */
export const popupMotion =
  "origin-(--transform-origin) transition-[scale,opacity] duration-150 ease-out data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0 motion-reduce:transition-none";

/** Fila de una lista de opciones. */
export const itemClass =
  "text-text data-highlighted:bg-white/12 data-disabled:opacity-45 flex min-h-10 cursor-default items-center gap-2.5 rounded-[11px] px-2.5 py-2 text-sm outline-none select-none";
