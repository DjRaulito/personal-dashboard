import { niceScale, toPercent } from "@/lib/finance/chart-scale";
import { formatCentsCompact } from "@/lib/finance/money";
import { day, eur, month } from "./format";

export interface ComparePoint {
  date: string;
  value: number;
  bench: number | null;
  invested: number;
}

/** Valor de la cartera simulada frente al MSCI World con el mismo dinero (y lo aportado en DCA). */
export function CompareChart({ points, showInvested }: { points: ComparePoint[]; showInvested: boolean }) {
  if (points.length < 2) return null;
  const step = Math.ceil(points.length / 160);
  const data = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  const all = data.flatMap((p) => [p.value, p.bench ?? p.value, showInvested ? p.invested : p.value]);
  const scale = niceScale(Math.min(...all), Math.max(...all));
  const x = (i: number) => (i / (data.length - 1)) * 100;
  const y = (v: number) => 100 - toPercent(v, scale.min, scale.max);
  const line = (get: (p: ComparePoint) => number | null) =>
    data
      .map((p, i) => [i, get(p)] as const)
      .filter(([, v]) => v != null)
      .map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(2)},${y(v!).toFixed(2)}`)
      .join(" ");
  const last = data.at(-1)!;
  const hoverStep = Math.max(1, Math.floor(data.length / 50));
  const hover = data.filter((_, i) => i % hoverStep === 0 || i === data.length - 1);
  const hasBench = data.some((p) => p.bench != null);

  return (
    <figure>
      <figcaption className="text-muted mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="bg-finance inline-block h-1 w-4 rounded" /> Tu cartera
        </span>
        {hasBench && (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="border-content inline-block w-4 border-t-2 border-dashed" /> MSCI World
          </span>
        )}
        {showInvested && (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="bg-muted inline-block h-0.5 w-4 rounded" /> Aportado
          </span>
        )}
      </figcaption>
      <div className="flex gap-2">
        <div
          aria-hidden="true"
          className="text-muted relative w-12 shrink-0 text-right text-[11px] whitespace-nowrap tabular-nums"
        >
          {scale.ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
              {formatCentsCompact(t * 100)}
            </span>
          ))}
        </div>
        <div className="relative h-48 flex-1 sm:h-56">
          {scale.ticks.map((t) => (
            <span
              key={t}
              aria-hidden="true"
              className="bg-border absolute inset-x-0 h-px"
              style={{ top: `${y(t)}%` }}
            />
          ))}
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            {showInvested && (
              <path
                d={line((p) => p.invested)}
                fill="none"
                stroke="var(--text-muted)"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {hasBench && (
              <path
                d={line((p) => p.bench)}
                fill="none"
                stroke="var(--content)"
                strokeWidth="2"
                strokeDasharray="5 4"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
            <path
              d={line((p) => p.value)}
              fill="none"
              stroke="var(--finance)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            aria-hidden="true"
            className="bg-finance border-surface absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
            style={{ left: "100%", top: `${y(last.value)}%` }}
          />
          <ul className="absolute inset-0 flex">
            {hover.map((p, i) => (
              <li
                key={p.date}
                tabIndex={0}
                aria-label={`${day(p.date)}: tu cartera ${eur(p.value)}${p.bench != null ? `, MSCI World ${eur(p.bench)}` : ""}${showInvested ? `, aportado ${eur(p.invested)}` : ""}`}
                className="group relative flex-1 outline-none"
              >
                <span
                  aria-hidden="true"
                  className="bg-border-strong absolute inset-y-0 left-1/2 hidden w-px group-hover:block group-focus-visible:block"
                />
                <div
                  className={`bg-surface-solid border-border-strong rounded-inner pointer-events-none absolute bottom-full z-10 mb-2 hidden min-w-44 border px-3 py-2 text-xs whitespace-nowrap shadow-lg group-hover:block group-focus-visible:block ${i < hover.length / 2 ? "left-0" : "right-0"}`}
                >
                  <p className="font-semibold">{day(p.date)}</p>
                  <p className="mt-1 flex justify-between gap-3">
                    <span>Tu cartera</span>
                    <span className="tabular-nums">{eur(p.value)}</span>
                  </p>
                  {p.bench != null && (
                    <p className="flex justify-between gap-3">
                      <span>MSCI World</span>
                      <span className="tabular-nums">{eur(p.bench)}</span>
                    </p>
                  )}
                  {showInvested && (
                    <p className="text-muted flex justify-between gap-3">
                      <span>Aportado</span>
                      <span className="tabular-nums">{eur(p.invested)}</span>
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div aria-hidden="true" className="text-muted mt-2 ml-14 flex justify-between text-[11px]">
        <span>{month(data[0].date)}</span>
        <span>{month(last.date)}</span>
      </div>
    </figure>
  );
}
