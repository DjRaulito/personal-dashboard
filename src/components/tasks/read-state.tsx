import Link from "next/link";
import { clsx } from "clsx";
import { MarkAllSeenButton } from "./mark-all-seen";

// «Leído / sin leer» igual en todas las tareas (inmuebles, fondo value, portátiles y genéricas):
// la misma etiqueta, el mismo filtro, el mismo botón y el mismo realce de tarjeta.

/** Etiqueta «Sin leer». */
export function UnreadBadge() {
  return (
    <span className="bg-content text-ink inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap">
      <span aria-hidden className="bg-ink h-1.5 w-1.5 rounded-full" />
      Sin leer
    </span>
  );
}

/** Recuento «N sin leer» (en la lista de tareas). */
export function UnreadCount({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={clsx(
        "bg-content text-ink inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-bold whitespace-nowrap tabular-nums",
        className,
      )}
    >
      <span aria-hidden className="bg-ink h-1.5 w-1.5 rounded-full" />
      {count} sin leer
    </span>
  );
}

/** Borde y título de una tarjeta sin leer. */
export const unreadCard = (unread: boolean) => (unread ? "border-content/70 ring-content/25 ring-1" : "border-border");
export const unreadTitle = (unread: boolean) => (unread ? "font-bold" : "font-semibold");

/** Punto delante del título en tablas y listas compactas. */
export function UnreadDot({ unread }: { unread: boolean }) {
  if (!unread) return null;
  return (
    <>
      <span aria-hidden className="bg-content mr-1.5 inline-block h-2 w-2 shrink-0 rounded-full align-middle" />
      <span className="sr-only">(sin leer) </span>
    </>
  );
}

/** Píldora «N sin leer» que activa o quita el filtro (enlace con `?sinver=1`). */
export function UnreadFilter({ count, active, href }: { count: number; active: boolean; href: string }) {
  if (count === 0 && !active) return null;
  return (
    <Link
      href={href}
      aria-pressed={active}
      className={clsx(
        "rounded-inner inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold transition-colors duration-150",
        active ? "bg-content text-ink" : "bg-surface-2 text-text hover:bg-border",
      )}
    >
      <span aria-hidden className={clsx("h-2 w-2 rounded-full", active ? "bg-ink" : "bg-content")} />
      {count} sin leer
    </Link>
  );
}

/**
 * Barra de lectura de una lista: píldora «N sin leer» (filtro `?sinver=1`) y «Marcar todo como
 * leído» de la tarea. `base` es la ruta de la lista sin el filtro.
 */
export function ReadBar({
  count,
  active,
  base,
  slug,
  taskUnread,
}: {
  count: number;
  active: boolean;
  base: string;
  slug: string;
  taskUnread: number;
}) {
  if (count === 0 && !active && taskUnread === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <UnreadFilter count={count} active={active} href={active ? base : `${base}?sinver=1`} />
      <MarkAllSeenButton slug={slug} count={taskUnread} />
    </div>
  );
}
