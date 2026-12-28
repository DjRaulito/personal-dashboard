"use client";

import { useMemo, useState } from "react";
import { clsx } from "clsx";
import { FileDown } from "lucide-react";
import { notify } from "@/components/kit/feedback";
import { Segmented } from "@/components/kit/segmented";
import { TableScroll, THead, Td, Th, Tr } from "@/components/kit/table";
import { buttonClass } from "@/components/ui";
import { CORR_BUCKETS, corrBucket, correlationMatrix, windowLabel, type CorrWindow } from "@/lib/funds/correlation";
import type { Composition } from "@/lib/funds/composition";
import type { Point } from "@/lib/funds/metrics";
import type { CatalogFund } from "@/lib/funds/server";
import { num } from "./format";
import type { BenchSpec, DraftItem } from "./portfolio";

/** Del más parecido (más color) al opuesto. El número va siempre escrito: el color solo ayuda. */
const BUCKET_BG = [
  "color-mix(in oklab, var(--finance) 42%, var(--bg))",
  "color-mix(in oklab, var(--finance) 26%, var(--bg))",
  "color-mix(in oklab, var(--finance) 10%, var(--bg))",
  "color-mix(in oklab, var(--attention) 20%, var(--bg))",
  "color-mix(in oklab, var(--attention) 36%, var(--bg))",
];

function reading(avg: number): string {
  if (avg >= 0.7) return "Se mueven casi a la vez: tener varios fondos apenas reduce el riesgo.";
  if (avg >= 0.4) return "Se parecen bastante, pero algo se compensan entre ellos.";
  if (avg >= 0.15) return "Buena diversificación: cada uno va bastante a su aire.";
  return "Muy diversificada: sus movimientos casi no tienen que ver.";
}

/** Qué lleva dentro cada fondo. Si falla, el informe sale igual pero sin esa página. */
async function loadCompositions(ids: string[]): Promise<Record<string, Composition | null> | null> {
  try {
    const res = await fetch(`/api/investments/fund-composition?ids=${ids.join(",")}`);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** Matriz de correlación de los fondos de la cartera, con descarga en PDF. */
export function CorrelationSection({
  name,
  items,
  funds,
  histories,
  bench,
  today,
}: {
  name: string;
  items: DraftItem[];
  funds: Map<string, CatalogFund>;
  histories: Record<string, Point[]>;
  bench: BenchSpec | null;
  today: string;
}) {
  const [years, setYears] = useState<"12" | "36" | "60">("36");
  const [picked, setPicked] = useState<{ i: number; j: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const window = Number(years) as CorrWindow;

  // De mayor a menor peso, como en los informes
  const rows = useMemo(
    () =>
      items
        .map((i) => ({ fund: funds.get(i.fundId)!, weightBp: i.weightBp, series: histories[i.fundId] ?? [] }))
        .sort((a, b) => b.weightBp - a.weightBp),
    [items, funds, histories],
  );
  const result = useMemo(
    () =>
      correlationMatrix(
        rows.map((r) => r.series),
        rows.map((r) => r.weightBp),
        today,
        window,
      ),
    [rows, today, window],
  );
  if (rows.length < 2) return null;
  const sel = picked && picked.i < rows.length ? picked : null;
  const cell = sel && result.cells[sel.i][sel.j];

  const download = async () => {
    setBusy(true);
    try {
      const [{ buildPortfolioPdf, reportFileName }, inside] = await Promise.all([
        import("@/lib/funds/report-pdf"),
        loadCompositions(rows.map((r) => r.fund.id)),
      ]);
      const bytes = await buildPortfolioPdf({
        name,
        today,
        window,
        funds: rows.map((r) => ({
          name: r.fund.name,
          isin: r.fund.isin,
          ter: r.fund.ter,
          weightBp: r.weightBp,
          series: r.series,
          composition: inside?.[r.fund.id] ?? null,
        })),
        bench,
      });
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = reportFileName(name, today);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      const known = rows.some((r) => inside?.[r.fund.id]);
      notify("Informe descargado", {
        type: "success",
        description: known ? undefined : "Sin países, sectores ni posiciones: Morningstar no ha respondido.",
      });
    } catch {
      notify("No se pudo crear el PDF", {
        type: "error",
        action: { label: "Reintentar", onClick: () => void download() },
      });
    } finally {
      setBusy(false);
    }
  };

  const pair = (p: { i: number; j: number; value: number }) => (
    <>
      {rows[p.j].fund.name} y {rows[p.i].fund.name} (<span className="tabular-nums">{num(p.value)}</span>)
    </>
  );

  return (
    <section aria-label="Correlación entre fondos">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">Correlación entre tus fondos</h3>
        <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
          <Segmented
            label="Plazo que se compara"
            size="sm"
            value={years}
            onChange={setYears}
            options={[
              { value: "12", label: "12M" },
              { value: "36", label: "3A" },
              { value: "60", label: "5A" },
            ]}
          />
          <button type="button" className={buttonClass.secondary} disabled={busy} onClick={download}>
            <FileDown size={16} aria-hidden="true" /> {busy ? "Creando…" : "Descargar PDF"}
          </button>
        </div>
      </div>

      {result.average != null && (
        <p className="mt-3 text-sm">
          Media <span className="font-semibold tabular-nums">{num(result.average)}</span>. {reading(result.average)}
        </p>
      )}

      {result.uncovered.length > 0 && (
        <p className="text-muted mt-2 text-sm">
          Vacíos por no tener {windowLabel(window)} de historia:{" "}
          {result.uncovered.map((i) => rows[i].fund.name).join(", ")}.
        </p>
      )}

      <TableScroll className="mt-3 sm:max-w-3xl">
        <THead>
          <Th className="w-6 px-0 text-center">
            <span className="sr-only">Fondo</span>
          </Th>
          {rows.map((r, j) => (
            <Th key={r.fund.id} align="center" className="px-0">
              <abbr title={r.fund.name} className="no-underline">
                {j + 1}
              </abbr>
            </Th>
          ))}
        </THead>
        <tbody>
          {rows.map((r, i) => (
            <Tr key={r.fund.id}>
              <Td rowHeader className="text-muted w-6 px-0 py-0 text-center text-xs">
                <abbr title={r.fund.name} className="no-underline">
                  {i + 1}
                </abbr>
              </Td>
              {rows.map((c, j) => {
                if (j > i) return <Td key={c.fund.id} className="p-0" />;
                const v = result.cells[i][j];
                const on = sel?.i === i && sel.j === j;
                return (
                  <Td key={c.fund.id} align="center" className="p-px">
                    <button
                      type="button"
                      onClick={() => setPicked(on ? null : { i, j })}
                      aria-pressed={on}
                      aria-label={`${r.fund.name} con ${c.fund.name}: ${v.value == null ? "sin datos en este plazo" : num(v.value)}`}
                      className={clsx(
                        "text-text focus-visible:outline-content flex h-9 w-full min-w-[27px] items-center justify-center rounded-[5px] text-[10.5px] tabular-nums focus-visible:outline-2 sm:min-w-11 sm:text-[13px]",
                        on && "outline-text outline-2",
                      )}
                      style={v.value == null ? undefined : { background: BUCKET_BG[corrBucket(v.value)] }}
                    >
                      {v.value == null ? "" : i === j ? "1" : num(v.value)}
                    </button>
                  </Td>
                );
              })}
            </Tr>
          ))}
        </tbody>
      </TableScroll>

      <p aria-live="polite" className="text-muted mt-3 min-h-10 text-sm">
        {sel && cell
          ? sel.i === sel.j
            ? `${rows[sel.i].fund.name}: ${cell.months} de ${window} meses con datos.`
            : cell.value == null
              ? `${rows[sel.j].fund.name} y ${rows[sel.i].fund.name}: solo ${cell.months} de los ${window} meses en común.`
              : `${rows[sel.j].fund.name} y ${rows[sel.i].fund.name}: ${num(cell.value)}, con ${cell.months} meses en común.`
          : "Toca una casilla para ver qué dos fondos compara."}
      </p>

      <ol className="mt-2 grid grid-cols-1 gap-x-6 text-sm sm:grid-cols-2">
        {rows.map((r, i) => (
          <li key={r.fund.id} className="flex items-baseline gap-2 py-1">
            <span className="text-muted w-5 shrink-0 text-right text-xs tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate" title={r.fund.name}>
              {r.fund.name}
            </span>
            <span className="text-muted shrink-0 text-xs tabular-nums">{num(r.weightBp / 100, 1)}&nbsp;%</span>
          </li>
        ))}
      </ol>

      <ul className="text-muted mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {CORR_BUCKETS.map((b, i) => (
          <li key={b.label} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="border-border h-3 w-3 rounded-[3px] border"
              style={{ background: BUCKET_BG[i] }}
            />
            {b.label}
          </li>
        ))}
      </ul>

      <div className="text-muted mt-3 flex flex-col gap-1 text-sm">
        {result.highest && <p>Los que más se parecen: {pair(result.highest)}.</p>}
        {result.lowest && rows.length > 2 && <p>Los que más se compensan: {pair(result.lowest)}.</p>}
        <p>
          Con las rentabilidades de cada mes completo, en euros. 1 es que suben y bajan a la vez; 0, que no tienen
          relación; -1, que hacen lo contrario.
        </p>
      </div>
    </section>
  );
}
