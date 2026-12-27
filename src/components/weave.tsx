import Link from "next/link";
import { clsx } from "clsx";
import type { WeaveRow } from "@/lib/today/weave";

const short = (day: string) =>
  new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );

/** La trama: una fila por sección y una columna por día. Barra alta = hubo algo; línea fina = nada. */
export function Weave({ days, rows }: { days: string[]; rows: WeaveRow[] }) {
  return (
    <div className="flex flex-col">
      {rows.map((row) => (
        <Link
          key={row.label}
          href={row.href}
          aria-label={`${row.label}: actividad en ${row.count} de los últimos ${days.length} días`}
          className="focus-visible:outline-content hover:bg-surface-2 grid h-11 grid-cols-[4.75rem_minmax(0,1fr)_1.5rem] items-center gap-2 rounded-[6px] transition-colors duration-150 focus-visible:outline-2 sm:h-12 sm:grid-cols-[6.5rem_minmax(0,1fr)_2rem] sm:gap-3"
        >
          <span className="narrow truncate text-sm font-medium sm:text-base">{row.label}</span>
          <span aria-hidden="true" className="grid h-6 grid-cols-28 items-center gap-0.5 sm:h-8 sm:gap-1">
            {row.days.map((on, i) => (
              <span
                key={days[i]}
                className={clsx("rounded-[2px]", on ? `h-full ${row.color}` : "bg-border-strong h-0.5")}
              />
            ))}
          </span>
          <span className="narrow text-muted text-right text-sm tabular-nums">{row.count}</span>
        </Link>
      ))}
      <div
        aria-hidden="true"
        className="narrow text-muted mt-1 grid grid-cols-4 pr-8 pl-[5.25rem] text-xs sm:pr-11 sm:pl-[7.25rem]"
      >
        {[0, 7, 14, 21].map((i) => (
          <span key={i}>{short(days[i]!)}</span>
        ))}
      </div>
      <p className="text-muted mt-2 text-sm">
        Barra alta: ese día hubo algo. Línea fina: nada. A la derecha, los días con actividad.
      </p>
    </div>
  );
}
