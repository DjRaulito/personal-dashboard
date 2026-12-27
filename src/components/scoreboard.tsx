import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "./kit/cn";

/**
 * Pantalla «marcador y registro»: la cifra importante a la izquierda (fija al bajar) y el detalle a
 * la derecha. En el móvil, una debajo de la otra.
 */
export function Board({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  return (
    <div className="gap-board grid items-start lg:grid-cols-12">
      <div className="gap-board flex min-w-0 flex-col lg:sticky lg:top-24 lg:col-span-4">{aside}</div>
      <div className="gap-board flex min-w-0 flex-col lg:col-span-8">{children}</div>
    </div>
  );
}

/** La cifra principal de una pantalla, sin caja y grande. Una sola por pantalla. */
export function Scoreboard({
  label,
  value,
  tone,
  note,
  children,
}: {
  label: ReactNode;
  value: string;
  tone?: string;
  /** Línea de debajo: variación, contexto… */
  note?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section aria-label={typeof label === "string" ? label : undefined} className="flex min-w-0 flex-col gap-2">
      <p className="text-muted text-[15px]">{label}</p>
      <div className="figure-box">
        <p className={cn("figure", tone)} style={{ "--chars": value.length } as CSSProperties}>
          {value}
        </p>
      </div>
      {note && <div className="text-[15px] tabular-nums">{note}</div>}
      {children}
    </section>
  );
}

/** Lista de datos en filas separadas por una línea. */
export function Rows({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <ul aria-label={label} className={cn("divide-border flex flex-col divide-y", className)}>
      {children}
    </ul>
  );
}

/** Fila «nombre — cifra», con una nota debajo de cada lado. Con `href` se toca entera. */
export function Row({
  label,
  hint,
  value,
  note,
  tone,
  href,
  lead,
}: {
  label: ReactNode;
  hint?: ReactNode;
  value?: ReactNode;
  note?: ReactNode;
  tone?: string;
  href?: string;
  /** Icono o señal delante */
  lead?: ReactNode;
}) {
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {hint && <span className="text-muted narrow block text-sm">{hint}</span>}
      </span>
      {(value != null || note) && (
        <span className="narrow shrink-0 text-right">
          {value != null && <span className={cn("block font-bold tabular-nums", tone)}>{value}</span>}
          {note && <span className="text-muted block text-sm tabular-nums">{note}</span>}
        </span>
      )}
      {href && <ChevronRight aria-hidden="true" className="text-muted -mr-1 h-4 w-4 shrink-0" />}
    </>
  );
  const cls = "flex min-h-13 items-center gap-3 py-2";
  return (
    <li>
      {href ? (
        <Link
          href={href}
          className={cn(
            cls,
            "focus-visible:outline-content hover:bg-surface-2 rounded-[6px] transition-colors duration-150 focus-visible:outline-2",
          )}
        >
          {body}
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}
