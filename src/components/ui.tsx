import Link from "next/link";
import { clsx } from "clsx";
import { cn } from "./kit/cn";

// Piezas de formulario comunes (ver DESIGN.md)
export const inputClass =
  "bg-surface-2 text-text border-border-strong rounded-inner focus-visible:outline-content w-full border px-3.5 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";

export const buttonClass = {
  primary:
    "bg-selected text-on-selected focus-visible:outline-text inline-flex items-center justify-center gap-2 rounded-inner px-5 py-2.5 text-sm font-semibold transition-[transform,filter] duration-150 hover:scale-[1.02] hover:brightness-105 active:scale-[0.96] active:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:hover:scale-100 motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100",
  secondary:
    "bg-surface-2 border-border hover:border-border-strong hover:bg-white/15 active:bg-white/20 focus-visible:outline-content inline-flex items-center justify-center gap-2 rounded-inner border px-4 py-2 text-sm font-medium transition-[background-color,transform] duration-150 active:scale-[0.96] focus-visible:outline-2 disabled:opacity-50 motion-reduce:active:scale-100",
  danger:
    "text-expense hover:bg-surface-2 active:bg-border focus-visible:outline-content inline-flex items-center justify-center gap-2 rounded-inner px-4 py-2 text-sm font-medium transition-[background-color,transform] duration-150 active:scale-[0.96] focus-visible:outline-2 disabled:opacity-50 motion-reduce:active:scale-100",
};

export function Field({
  label,
  error,
  children,
  className,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={clsx("flex flex-col gap-1.5 text-sm", className)}>
      <span className="text-muted">{label}</span>
      {children}
      {error && <span className="text-attention text-xs">{error}</span>}
    </label>
  );
}

/** Sección de una pantalla: sin caja en «Mate», panel en «Cristal» (ver `.tile` en globals.css). */
export const tileClass = "tile min-w-0";

/** Tarjeta que se toca entera (un piso, una tarea). Para lo demás, `Tile`. */
export const cardLinkClass =
  "card min-w-0 p-(--pad) hover:border-border-strong focus-visible:outline-content transition-[border-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.98] motion-reduce:active:scale-100";

export function Tile({ children, className }: { children: React.ReactNode; className?: string }) {
  // min-w-0: una tabla ancha nunca ensancha la rejilla de la página (se desplaza dentro)
  return <section className={cn(tileClass, className)}>{children}</section>;
}

// Título plegable de un apartado (componente de cliente)
export { TileTitle } from "./tile-title";

// Resultado de un formulario: aviso flotante si sale bien, mensaje junto al formulario si falla
export { FormMessage } from "./kit/form-message";

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="text-muted py-6 text-center text-sm">{children}</p>;
}

/** Enlace de vuelta a la sección anterior. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="tap text-muted hover:text-text inline-flex items-center gap-1.5 self-start rounded-full py-1 text-sm transition-colors duration-150 active:opacity-70"
    >
      <span aria-hidden="true">←</span> {children}
    </Link>
  );
}

/** Bloque gris animado mientras carga una pantalla. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={clsx("bg-surface-2 rounded-inner animate-pulse motion-reduce:animate-none", className)}
    />
  );
}
