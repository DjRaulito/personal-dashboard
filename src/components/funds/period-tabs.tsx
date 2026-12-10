"use client";

import { clsx } from "clsx";
import { FUND_PERIODS, FUND_PERIOD_LABELS, periodHint, type FundPeriod } from "@/lib/funds/metrics";

/** Selector del periodo de las métricas (YTD, 12M, 1A, 3A, 5A) con su aclaración. */
export function PeriodTabs({
  period,
  today,
  onChange,
}: {
  period: FundPeriod;
  today: string;
  onChange: (p: FundPeriod) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <div role="tablist" aria-label="Periodo de las métricas" className="bg-surface-2 flex rounded-full p-1">
        {FUND_PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={p === period}
            title={periodHint(p, today)}
            onClick={() => onChange(p)}
            className={clsx(
              "rounded-full px-3 py-1.5 text-sm font-medium transition-colors duration-150",
              p === period ? "bg-selected text-on-selected" : "text-muted hover:text-text",
            )}
          >
            {FUND_PERIOD_LABELS[p]}
          </button>
        ))}
      </div>
      <span className="text-muted text-sm">{periodHint(period, today)}</span>
    </div>
  );
}
