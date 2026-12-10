"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { FileSpreadsheet, Plus, Settings2 } from "lucide-react";
import {
  deletePortfolioAction,
  loadHistoriesAction,
  savePortfolioAction,
} from "@/app/(app)/inversiones/carteras/actions";
import { buttonClass, inputClass, Tile, TileTitle } from "@/components/ui";
import { FUND_PERIODS, FUND_PERIOD_LABELS, periodHint, type FundPeriod, type Point } from "@/lib/funds/metrics";
import type { CatalogFund, SavedPortfolio } from "@/lib/funds/server";
import type { TypeNode } from "@/lib/funds/types";
import { Catalog } from "./catalog";
import { AddFundSheet, FundSheet } from "./fund-sheet";
import { equalSplit, PortfolioTable, type Draft, type Holding } from "./portfolio";
import { FundsRefresher } from "./refresher";

const NEW_DRAFT: Draft = { id: null, name: "", mode: "unica", amount: 10_000, monthly: 500, items: [] };

function fromSaved(p: SavedPortfolio): Draft {
  return {
    id: p.id,
    name: p.name,
    mode: p.mode,
    amount: p.amountCents / 100,
    monthly: p.monthlyCents / 100,
    items: p.items.map((i) => ({ ...i })),
  };
}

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
  const [query, setQuery] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [openFund, setOpenFund] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [runToken, setRunToken] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, startSaving] = useTransition();

  const byId = useMemo(() => new Map(funds.map((f) => [f.id, f])), [funds]);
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
  const ids = draft.items.map((i) => i.fundId).filter((id) => byId.get(id)?.historyEnd);
  const missingKey = ids.filter((id) => !histories[id]).join(",");
  const historyKey = funds.map((f) => `${f.id}:${f.historyEnd}`).join(",");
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

  const toggle = (f: CatalogFund) =>
    setDraft((d) => {
      if (d.items.some((i) => i.fundId === f.id)) return { ...d, items: d.items.filter((i) => i.fundId !== f.id) };
      const used = d.items.reduce((s, i) => s + i.weightBp, 0);
      return {
        ...d,
        items: [...d.items, { fundId: f.id, weightBp: d.items.length === 0 ? 10_000 : Math.max(0, 10_000 - used) }],
      };
    });

  const openPortfolio = (id: string) => {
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

  const q = query.trim().toLowerCase();
  const visible = funds.filter(
    (f) =>
      (!onlyFavorites || f.favorite) && (!q || f.name.toLowerCase().includes(q) || f.isin.toLowerCase().includes(q)),
  );
  const selected = new Set(draft.items.map((i) => i.fundId));
  const open = openFund ? byId.get(openFund) : null;
  const usedIn = open ? portfolios.filter((p) => p.items.some((i) => i.fundId === open.id)).map((p) => p.name) : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Periodo de las métricas" className="bg-surface-2 flex rounded-full p-1">
          {FUND_PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={p === period}
              title={periodHint(p, today)}
              onClick={() => setPeriod(p)}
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
        <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
          <button type="button" className={buttonClass.primary} onClick={() => setAdding(true)}>
            <Plus size={16} aria-hidden="true" /> Añadir fondo
          </button>
          <Link href="/inversiones/carteras/importar" className={buttonClass.secondary}>
            <FileSpreadsheet size={16} aria-hidden="true" /> Importar
          </Link>
          <Link href="/inversiones/carteras/tipos" className={buttonClass.secondary}>
            <Settings2 size={16} aria-hidden="true" /> Tipos
          </Link>
        </div>
      </div>

      <FundsRefresher pending={pending} runToken={runToken} />

      <Tile>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TileTitle>Tu cartera</TileTitle>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">Abrir</span>
            <select
              className={clsx(inputClass, "!w-auto py-1.5")}
              value={draft.id ?? ""}
              onChange={(e) => openPortfolio(e.target.value)}
            >
              <option value="">Nueva cartera</option>
              {portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm sm:max-w-xs">
            <span className="text-muted">Nombre</span>
            <input
              className={inputClass}
              value={draft.name}
              maxLength={80}
              placeholder="Mi cartera"
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            />
          </label>
          <div role="radiogroup" aria-label="Cómo inviertes" className="bg-surface-2 flex rounded-full p-1">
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
                  "rounded-full px-3 py-1.5 text-sm font-medium transition-colors duration-150",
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
          <PortfolioTable
            draft={draft}
            setDraft={setDraft}
            funds={byId}
            tree={tree}
            period={period}
            today={today}
            histories={histories}
            loadingHistories={loadingHistories}
            benchmark={benchmark}
            holdings={holdings}
          />
        </div>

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

      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-bold">Catálogo</h2>
        <span className="text-muted text-sm">{funds.length} fondos</span>
        <input
          type="search"
          className={clsx(inputClass, "py-2 sm:ml-auto sm:!w-64")}
          placeholder="Buscar por nombre o ISIN"
          aria-label="Buscar en el catálogo"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyFavorites} onChange={(e) => setOnlyFavorites(e.target.checked)} /> Solo
          favoritos
        </label>
      </div>

      {funds.length === 0 ? (
        <Tile>
          <p className="text-muted py-6 text-center text-sm">
            Aún no tienes fondos. Añade uno por ISIN o importa un Excel con tu lista.
          </p>
        </Tile>
      ) : visible.length === 0 ? (
        <Tile>
          <p className="text-muted py-6 text-center text-sm">Ningún fondo coincide con la búsqueda.</p>
        </Tile>
      ) : (
        <Catalog
          tree={tree}
          funds={visible}
          period={period}
          selected={selected}
          onToggle={toggle}
          onOpen={(f) => setOpenFund(f.id)}
        />
      )}

      {adding && (
        <AddFundSheet tree={tree} onClose={() => setAdding(false)} onAdded={() => setRunToken((t) => t + 1)} />
      )}
      {open && (
        <FundSheet
          key={open.id}
          fund={open}
          tree={tree}
          usedIn={usedIn}
          onClose={() => setOpenFund(null)}
          onRemoved={() => setDraft((d) => ({ ...d, items: d.items.filter((i) => i.fundId !== open.id) }))}
        />
      )}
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
