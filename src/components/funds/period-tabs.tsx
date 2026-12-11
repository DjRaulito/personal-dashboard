"use client";

import { FUND_PERIODS, FUND_PERIOD_LABELS, periodHint, type FundPeriod } from "@/lib/funds/metrics";
import { Segmented } from "@/components/kit/segmented";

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
      <Segmented
        label="Periodo de las métricas"
        value={period}
        onChange={onChange}
        options={FUND_PERIODS.map((p) => ({ value: p, label: FUND_PERIOD_LABELS[p], title: periodHint(p, today) }))}
      />
      <span className="text-muted text-sm">{periodHint(period, today)}</span>
    </div>
  );
}
