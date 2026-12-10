"use client";

import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { proposeBenchmarkAction } from "@/app/(app)/inversiones/carteras/actions";
import { buttonClass } from "@/components/ui";
import type { CatalogFund } from "@/lib/funds/server";
import type { TypeNode } from "@/lib/funds/types";
import { num } from "./format";
import { FundSearch } from "./fund-search";
import { normalizeWeights, WeightInput, type Draft, type DraftItem } from "./portfolio";

const FULL = 10_000;

/**
 * Benchmark propio de la cartera: una mezcla de índices (ETF de tu base) con sus pesos.
 * «Proponer» elige el índice de cada fondo según su tipo (p. ej. small caps → MSCI World Small Cap).
 */
export function BenchmarkEditor({
  draft,
  setDraft,
  funds,
  allFunds,
  tree,
  onFundsAdded,
}: {
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  funds: Map<string, CatalogFund>;
  allFunds: CatalogFund[];
  tree: TypeNode[];
  onFundsAdded: (funds: CatalogFund[]) => void;
}) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const items = draft.benchmark.filter((i) => funds.has(i.fundId));
  const sumBp = items.reduce((s, i) => s + i.weightBp, 0);
  const inBench = new Set(items.map((i) => i.fundId));

  const setItems = (fn: (items: DraftItem[]) => DraftItem[]) =>
    setDraft((d) => ({ ...d, benchmark: fn(d.benchmark.filter((i) => funds.has(i.fundId))) }));

  const propose = () =>
    start(async () => {
      setMessage(null);
      const r = await proposeBenchmarkAction(draft.items);
      if (!r.ok || !r.items) {
        setMessage({ ok: false, text: r.message ?? "No se pudo proponer un benchmark." });
        return;
      }
      onFundsAdded(r.items.map((i) => i.fund));
      setDraft((d) => ({ ...d, benchmark: r.items!.map((i) => ({ fundId: i.fund.id, weightBp: i.weightBp })) }));
      const missing = r.items.filter((i) => !i.fund.historyEnd).map((i) => i.fund.name);
      setMessage({
        ok: missing.length === 0,
        text:
          `Propuesto: ${r.items.map((i) => `${num(i.weightBp / 100, i.weightBp % 100 ? 1 : 0)} % ${i.label}`).join(" + ")}.` +
          (missing.length ? ` Aún sin precios: ${missing.join(", ")}.` : ""),
      });
    });

  return (
    <section aria-labelledby="bench-title" className="border-border border-t pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="bench-title" className="text-sm font-semibold">
          Benchmark de esta cartera
        </h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass.secondary}
            disabled={pending || draft.items.length === 0}
            onClick={propose}
          >
            {pending ? "Buscando índices…" : "Proponer según la cartera"}
          </button>
          {items.length > 0 && (
            <button
              type="button"
              className={buttonClass.secondary}
              onClick={() => {
                setItems(() => []);
                setMessage(null);
              }}
            >
              Usar MSCI World
            </button>
          )}
        </div>
      </div>
      <p className="text-muted mt-2 text-sm">
        {items.length === 0
          ? "Sin benchmark propio: la cartera se compara con el MSCI World. Propón uno según tus fondos (cada uno con su índice: small caps, emergentes, renta fija a corto…) o busca los índices que quieras."
          : "La cartera se compara con esta mezcla de índices, con el mismo dinero y en las mismas fechas."}
      </p>
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={message.ok ? "text-muted mt-2 text-sm" : "text-attention mt-2 text-sm"}
        >
          {message.ok ? message.text : `! ${message.text}`}
        </p>
      )}

      {items.length > 0 && (
        <ul className="mt-3 flex flex-col">
          {items.map((it) => {
            const f = funds.get(it.fundId)!;
            return (
              <li key={it.fundId} className="border-border flex items-center gap-2 border-t py-2 first:border-t-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm" title={f.name}>
                    {f.name}
                  </span>
                  <span className="text-muted block text-[11px]">
                    {f.isin}
                    {!f.historyEnd && " · sin precios todavía"}
                  </span>
                </span>
                <WeightInput
                  bp={it.weightBp}
                  label={f.name}
                  autoFocus={it.fundId === focusId}
                  onChange={(bp) =>
                    setItems((list) => list.map((x) => (x.fundId === it.fundId ? { ...x, weightBp: bp } : x)))
                  }
                />
                <button
                  type="button"
                  onClick={() => setItems((list) => list.filter((x) => x.fundId !== it.fundId))}
                  aria-label={`Quitar ${f.name} del benchmark`}
                  className="text-muted hover:text-text hover:bg-surface-2 rounded-full p-1.5"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {items.length > 0 && sumBp !== FULL && (
        <p className="text-attention mt-2 flex flex-wrap items-center gap-2 text-sm">
          ! Los pesos del benchmark suman {num(sumBp / 100, sumBp % 100 ? 1 : 0)} %: hasta que sumen 100 % no se
          compara.
          <button
            type="button"
            className="text-text underline"
            onClick={() =>
              setItems((list) =>
                list.map((x, k) => ({ ...x, weightBp: normalizeWeights(list.map((y) => y.weightBp))[k] })),
              )
            }
          >
            Ajustar a 100 %
          </button>
        </p>
      )}

      <div className="mt-3">
        <FundSearch
          funds={allFunds}
          tree={tree}
          inPortfolio={inBench}
          addedLabel="En el benchmark"
          placeholder="Añadir un índice (nombre o ISIN)"
          onPick={(f) => {
            onFundsAdded([f]);
            setItems((list) => (list.some((x) => x.fundId === f.id) ? list : [...list, { fundId: f.id, weightBp: 0 }]));
            setFocusId(f.id);
          }}
        />
      </div>
    </section>
  );
}
