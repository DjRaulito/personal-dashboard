import type { ReactNode } from "react";
import { clsx } from "clsx";

/** Una marca del eje: `at` es su altura en % desde arriba. */
export interface AxisMark {
  at: number;
  label: string;
}

/** Separación mínima (px) entre una marca y la etiqueta del último valor. */
const CLEARANCE = 17;

/**
 * Marco de todos los gráficos: la rejilla, los valores a la derecha y, si se pasa `last`, la etiqueta
 * con el último valor (tapa la marca que le quede encima). El dibujo va en `children`.
 */
export function ChartFrame({
  marks,
  last,
  guide = true,
  height = 208,
  footer,
  children,
}: {
  marks: AxisMark[];
  last?: AxisMark;
  /** Línea discontinua a la altura del último valor; sin ella si el gráfico ya tiene otras discontinuas. */
  guide?: boolean;
  height?: number;
  /** Rótulos de debajo (fechas), alineados con el dibujo. */
  footer: ReactNode;
  children: ReactNode;
}) {
  const visible = marks.filter((m) => !last || (Math.abs(m.at - last.at) / 100) * height >= CLEARANCE);
  const top = (at: number) => ({ top: `${at}%` });
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] pt-2">
      <div className="relative" style={{ height }}>
        {marks.map((m) => (
          <span key={m.at} aria-hidden="true" className="bg-border absolute inset-x-0 h-px" style={top(m.at)} />
        ))}
        {last && guide && (
          <span
            aria-hidden="true"
            className="border-muted absolute inset-x-0 border-t border-dashed"
            style={top(last.at)}
          />
        )}
        {children}
      </div>
      <div aria-hidden="true" className="relative grid text-[11px] whitespace-nowrap tabular-nums">
        {/* Copias invisibles: la columna mide lo que su texto más largo */}
        {[...marks, ...(last ? [last] : [])].map((m, i) => (
          <span
            key={i}
            className={clsx("invisible col-start-1 row-start-1 h-0 pl-3", m === last && "pr-1.5 pl-3.5 font-semibold")}
          >
            {m.label}
          </span>
        ))}
        {visible.map((m) => (
          <span key={m.at} className="text-muted absolute left-3 -translate-y-1/2" style={top(m.at)}>
            {m.label}
          </span>
        ))}
        {last && (
          <span
            className="bg-selected text-on-selected absolute left-1.5 -translate-y-1/2 py-0.5 pr-1.5 pl-2 font-semibold [clip-path:polygon(6px_0,100%_0,100%_100%,6px_100%,0_50%)]"
            style={top(last.at)}
          >
            {last.label}
          </span>
        )}
      </div>
      <div aria-hidden="true" className="text-muted mt-2 flex justify-between text-[11px]">
        {footer}
      </div>
    </div>
  );
}
