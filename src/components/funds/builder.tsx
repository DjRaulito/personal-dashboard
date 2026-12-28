"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { Database } from "lucide-react";
import {
  deletePortfolioAction,
  loadMyFundsAction,
  loadHistoriesAction,
  savePortfolioAction,
} from "@/app/(app)/inversiones/carteras/actions";
import { notify } from "@/components/kit/feedback";
import { buttonClass, inputClass, Tile, TileTitle } from "@/components/ui";
import type { FundPeriod, Point } from "@/lib/funds/metrics";
import type { CatalogFund, SavedPortfolio } from "@/lib/funds/server";
import type { TypeNode } from "@/lib/funds/types";
import { FundSearch } from "./fund-search";
import { PeriodTabs } from "./period-tabs";
import { BenchmarkEditor } from "./benchmark-editor";
import { equalSplit, PortfolioTable, type BenchSpec, type Draft, type Holding } from "./portfolio";
import { FundsRefresher } from "./refresher";
import { Select } from "@/components/kit/select";

const NEW_DRAFT: Draft = {
  id: null,
  name: "",
  mode: "unica",
  amount: 10_000,
  monthly: 500,
  items: [],
  benchmark: [],
};

function fromSaved(p: SavedPortfolio): Draft {
  return {
    id: p.id,
    name: p.name,
    mode: p.mode,
    amount: p.amountCents / 100,
    monthly: p.monthlyCents / 100,
    items: p.items.map((i) => ({ ...i })),
    benchmark: p.benchmark.map((i) => ({ ...i })),
  };
}

/** Opción de «Abrir» que carga los fondos que tienes de verdad. */
const MINE = "mis-fondos";

const snapshot = (d: Draft, period: FundPeriod) => JSON.stringify({ ...d, period });

export function FundBuilder({
  today,
  tree,
  funds,
  portfolios,
  initialPortfolioId,
  pending,
  benchmark,
  holdings,
}: {
  today: string;
  tree: TypeNode[];
  funds: CatalogFund[];
  portfolios: SavedPortfolio[];
  initialPortfolioId: string | null;
  pending: number;
  benchmark: Point[];
  holdings: Holding[];
}) {
  const initial = portfolios.find((p) => p.id === initialPortfolioId) ?? null;
  const [period, setPeriod] = useState<FundPeriod>(initial?.period ?? "3A");
  const [draft, setDraftState] = useState<Draft>(initial ? fromSaved(initial) : NEW_DRAFT);
  const [savedSnapshot, setSavedSnapshot] = useState(initial ? snapshot(fromSaved(initial), initial.period) : "");
  const [histories, setHistories] = useState<Record<string, Point[]>>({});
  const [loadingHistories, setLoadingHistories] = useState(false);
  // Fondos dados de alta desde el buscador mientras llega la página actualizada
  const [extra, setExtra] = useState<CatalogFund[]>([]);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, startSaving] = useTransition();

  const allFunds = useMemo(() => [...funds, ...extra.filter((e) => !funds.some((f) => f.id === e.id))], [funds, extra]);
  const byId = useMemo(() => new Map(allFunds.map((f) => [f.id, f])), [allFunds]);
  const setDraft = useCallback((fn: (d: Draft) => Draft) => setDraftState(fn), []);
  const dirty = draft.items.length > 0 && snapshot(draft, period) !== savedSnapshot;

  // La cartera abierta queda en la dirección (para volver a ella)
  useEffect(() => {
    const url = new URL(window.location.href);
    if (draft.id) url.searchParams.set("cartera", draft.id);
    else url.searchParams.delete("cartera");
    window.history.replaceState(null, "", url);
  }, [draft.id]);

  // Históricos de los fondos de la cartera (para simular en el navegador)
  const ids = [...draft.items, ...draft.benchmark].map((i) => i.fundId).filter((id) => byId.get(id)?.historyEnd);
  const missingKey = ids.filter((id) => !histories[id]).join(",");
  const historyKey = allFunds.map((f) => `${f.id}:${f.historyEnd}`).join(",");
  useEffect(() => {
    if (!missingKey) return;
    let alive = true;
    setLoadingHistories(true);
    loadHistoriesAction(missingKey.split(","))
      .then((h) => alive && setHistories((prev) => ({ ...prev, ...h })))
      .catch(() => {})
      .finally(() => alive && setLoadingHistories(false));
    return () => {
      alive = false;
    };
  }, [missingKey]);
  // Si se actualizan los precios, se vuelven a pedir
  useEffect(() => setHistories({}), [historyKey]);

  const addExtra = useCallback(
    (list: CatalogFund[]) =>
      setExtra((e) => [
        ...e.filter((x) => !list.some((f) => f.id === x.id)),
        ...list.filter((f) => !funds.some((x) => x.id === f.id)),
      ]),
    [funds],
  );

  // Con qué se compara: tu benchmark (si sus pesos suman 100 % y hay precios) o el MSCI World
  const benchKey = JSON.stringify(draft.benchmark);
  const bench: BenchSpec | null = useMemo(() => {
    const own = draft.benchmark.filter((i) => byId.has(i.fundId));
    if (own.length === 0)
      return benchmark.length > 3 ? { name: "MSCI World", series: [benchmark], weights: [1] } : null;
    const sum = own.reduce((s, i) => s + i.weightBp, 0);
    const series = own.map((i) => histories[i.fundId] ?? []);
    if (sum !== 10_000 || series.some((s) => s.length < 3)) return null;
    return { name: "tu benchmark", series, weights: own.map((i) => i.weightBp / 10_000) };
    // draft.benchmark se sigue con benchKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [benchKey, byId, histories, benchmark]);

  // El fondo elegido entra con peso 0: el peso lo pones tú (el campo queda listo para escribir)
  const addFund = (f: CatalogFund, note?: string) => {
    addExtra([f]);
    setDraft((d) =>
      d.items.some((i) => i.fundId === f.id) ? d : { ...d, items: [...d.items, { fundId: f.id, weightBp: 0 }] },
    );
    setLastAdded(f.id);
    setNotice(note ?? null);
    setMessage(null);
  };

  const [loadingMine, startMine] = useTransition();
  const openMine = useCallback(
    () =>
      startMine(async () => {
        const r = await loadMyFundsAction().catch(() => null);
        if (!r?.ok || !r.items || !r.funds) {
          notify(r?.message ?? "No se pudieron cargar tus fondos", { type: "error" });
          return;
        }
        addExtra(r.funds);
        const next: Draft = { ...NEW_DRAFT, name: "Mis fondos", items: r.items };
        setDraftState(next);
        setSavedSnapshot("");
        setMessage(null);
        if (r.added?.length)
          notify(r.added.length === 1 ? "Un fondo añadido a tu base" : `${r.added.length} fondos añadidos a tu base`, {
            description: r.added.join(", "),
          });
      }),
    [addExtra],
  );

  const openPortfolio = (id: string) => {
    if (id === MINE) return openMine();
    if (id === "") {
      setDraftState(NEW_DRAFT);
      setSavedSnapshot("");
      return;
    }
    const p = portfolios.find((x) => x.id === id);
    if (!p) return;
    setDraftState(fromSaved(p));
    setPeriod(p.period);
    setSavedSnapshot(snapshot(fromSaved(p), p.period));
    setConfirmDelete(false);
    setMessage(null);
  };

  const save = (asCopy = false) =>
    startSaving(async () => {
      const name = (asCopy ? `${draft.name || "Cartera"} (copia)` : draft.name).trim();
      if (!name) {
        setMessage({ ok: false, text: "Ponle un nombre a la cartera para guardarla." });
        return;
      }
      const toSave = { ...draft, id: asCopy ? null : draft.id, name };
      const r = await savePortfolioAction({
        id: toSave.id,
        name,
        mode: toSave.mode,
        amountCents: Math.round(toSave.amount * 100),
        monthlyCents: Math.round(toSave.monthly * 100),
        period,
        items: toSave.items.filter((i) => byId.has(i.fundId)),
        benchmark: toSave.benchmark.filter((i) => byId.has(i.fundId)),
      });
      if (!r.ok || !r.id) {
        setMessage({ ok: false, text: r.message ?? "No se pudo guardar." });
        return;
      }
      const next = { ...toSave, id: r.id };
      setDraftState(next);
      setSavedSnapshot(snapshot(next, period));
      setMessage({ ok: true, text: asCopy ? "Copia guardada." : "Cartera guardada." });
    });

  const remove = () =>
    startSaving(async () => {
      if (!draft.id) return;
      const r = await deletePortfolioAction(draft.id);
      if (!r.ok) {
        setMessage({ ok: false, text: r.message ?? "No se pudo borrar." });
        return;
      }
      setDraftState(NEW_DRAFT);
      setSavedSnapshot("");
      setConfirmDelete(false);
      setMessage({ ok: true, text: "Cartera borrada." });
    });

  const selected = new Set(draft.items.map((i) => i.fundId));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <PeriodTabs period={period} today={today} onChange={setPeriod} />
        <Link href="/inversiones/fondos" className={clsx(buttonClass.secondary, "sm:ml-auto")}>
          <Database size={16} aria-hidden="true" /> Base de fondos
        </Link>
      </div>

      <FundsRefresher pending={pending} runToken={0} />

      <Tile>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TileTitle>Tu cartera</TileTitle>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">{loadingMine ? "Cargando…" : "Abrir"}</span>
            <Select
              className={clsx(inputClass, "!w-auto py-1.5")}
              value={draft.id ?? ""}
              onChange={(e) => openPortfolio(e.target.value)}
            >
              <option value="">Nueva cartera</option>
              <option value={MINE}>Mis fondos de verdad</option>
              {portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 basis-full flex-col gap-1.5 text-sm sm:max-w-xs sm:flex-1 sm:basis-auto">
            <span className="text-muted">Nombre</span>
            <input
              className={inputClass}
              value={draft.name}
              maxLength={80}
              placeholder="Mi cartera"
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            />
          </label>
          <div role="radiogroup" aria-label="Cómo inviertes" className="bg-surface-2 rounded-inner flex p-1">
            {(
              [
                ["unica", "De una vez"],
                ["dca", "Cada mes (DCA)"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={draft.mode === mode}
                onClick={() => setDraft((d) => ({ ...d, mode }))}
                className={clsx(
                  "rounded-[9px] px-3 py-1.5 text-sm font-medium transition-colors duration-150",
                  draft.mode === mode ? "bg-selected text-on-selected" : "text-muted hover:text-text",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <MoneyField draft={draft} setDraft={setDraft} />
        </div>
        <p className="text-muted mt-2 text-xs">
          {draft.mode === "unica"
            ? "Todo el dinero entra el primer día del periodo según los pesos y no se toca: los pesos se mueven con los precios."
            : "Cada mes entra la misma cantidad, repartida según los pesos y sin vender nunca."}
        </p>

        <div className="mt-5">
          <FundSearch funds={allFunds} tree={tree} inPortfolio={selected} onPick={addFund} />
          {notice && (
            <p role="status" className="text-muted mt-2 text-sm">
              {notice}{" "}
              <Link href="/inversiones/fondos" className="hover:text-text underline">
                Cambiar el tipo en la base
              </Link>
            </p>
          )}
        </div>

        <div className="mt-5">
          <PortfolioTable
            focusId={lastAdded}
            draft={draft}
            setDraft={setDraft}
            funds={byId}
            tree={tree}
            period={period}
            today={today}
            histories={histories}
            loadingHistories={loadingHistories}
            bench={bench}
            holdings={holdings}
          />
        </div>

        {draft.items.length > 0 && (
          <div className="mt-5">
            <BenchmarkEditor
              draft={draft}
              setDraft={setDraft}
              funds={byId}
              allFunds={allFunds}
              tree={tree}
              onFundsAdded={addExtra}
            />
          </div>
        )}

        <div className="border-border mt-5 flex flex-wrap items-center gap-2 border-t pt-4">
          <button
            type="button"
            className={buttonClass.primary}
            disabled={saving || draft.items.length === 0}
            onClick={() => save(false)}
          >
            {draft.id ? "Guardar cambios" : "Guardar cartera"}
          </button>
          {draft.id && (
            <button type="button" className={buttonClass.secondary} disabled={saving} onClick={() => save(true)}>
              Duplicar
            </button>
          )}
          {draft.items.length > 0 && (
            <button
              type="button"
              className={buttonClass.secondary}
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  items: d.items.map((i, k, all) => ({ ...i, weightBp: equalSplit(all.length)[k] })),
                }))
              }
            >
              Pesos iguales
            </button>
          )}
          {draft.id &&
            (confirmDelete ? (
              <span className="flex items-center gap-2 text-sm">
                ¿Borrar «{draft.name}»?
                <button type="button" className={buttonClass.danger} disabled={saving} onClick={remove}>
                  Sí, borrar
                </button>
                <button type="button" className={buttonClass.secondary} onClick={() => setConfirmDelete(false)}>
                  No
                </button>
              </span>
            ) : (
              <button type="button" className={buttonClass.danger} onClick={() => setConfirmDelete(true)}>
                Borrar
              </button>
            ))}
          {dirty && !message && <span className="text-muted text-sm">Cambios sin guardar</span>}
          {message && (
            <span
              role={message.ok ? "status" : "alert"}
              className={message.ok ? "text-finance text-sm" : "text-attention text-sm"}
            >
              {message.ok ? message.text : `! ${message.text}`}
            </span>
          )}
        </div>
      </Tile>
    </div>
  );
}

function MoneyField({ draft, setDraft }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void }) {
  const isDca = draft.mode === "dca";
  const value = isDca ? draft.monthly : draft.amount;
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(isDca ? draft.monthly : draft.amount)), [isDca, draft.monthly, draft.amount]);
  const commit = () => {
    const v = Number(text.replace(/\./g, "").replace(",", ".").replace(/[€\s]/g, ""));
    if (Number.isFinite(v) && v >= 0 && v <= 1e9)
      setDraft((d) => (isDca ? { ...d, monthly: Math.round(v) } : { ...d, amount: Math.round(v) }));
    else setText(String(value));
  };
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="text-muted">{isDca ? "Aportación mensual" : "Importe"}</span>
      <span className="relative inline-flex items-center">
        <input
          inputMode="decimal"
          className={clsx(inputClass, "!w-36 pr-7 text-right tabular-nums")}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
        />
        <span aria-hidden="true" className="text-muted pointer-events-none absolute right-3 text-sm">
          €
        </span>
      </span>
    </label>
  );
}
