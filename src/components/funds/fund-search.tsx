"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { Check, Loader2, Plus, Search, Star } from "lucide-react";
import { addSearchedFundAction, searchFundsAction, type FundSearchHit } from "@/app/(app)/inversiones/carteras/actions";
import { inputClass } from "@/components/ui";
import type { CatalogFund } from "@/lib/funds/server";
import type { TypeNode } from "@/lib/funds/types";
import { pct } from "./format";

type Option = { kind: "db"; fund: CatalogFund } | { kind: "new"; hit: FundSearchHit };

const optionKey = (o: Option) => (o.kind === "db" ? o.fund.isin : o.hit.isin);

/** Fondos de tu base que contienen todas las palabras (nombre o ISIN); favoritos primero. */
function localMatches(funds: CatalogFund[], query: string, limit = 8) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return funds
    .filter((f) => words.every((w) => f.name.toLowerCase().includes(w) || f.isin.toLowerCase().includes(w)))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, "es"))
    .slice(0, limit);
}

/**
 * Buscador del creador: busca en tu base y en Morningstar a la vez. Cada resultado dice si ya
 * está en tu base; al elegir uno que no está, se da de alta (con sus precios) y se añade a la cartera.
 */
export function FundSearch({
  funds,
  tree,
  inPortfolio,
  placeholder = "Busca un fondo por nombre o ISIN",
  addedLabel = "En la cartera",
  onPick,
}: {
  funds: CatalogFund[];
  tree: TypeNode[];
  inPortfolio: Set<string>;
  placeholder?: string;
  addedLabel?: string;
  onPick: (fund: CatalogFund, note?: string) => void;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState<{ query: string; hits: FundSearchHit[] } | null>(null);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const q = query.trim();
  const byIsin = useMemo(() => new Map(funds.map((f) => [f.isin, f])), [funds]);

  // Búsqueda en Morningstar (con una pausa para no lanzar una por tecla)
  useEffect(() => {
    if (q.length < 3) {
      setSearching(false);
      return;
    }
    let alive = true;
    setSearching(true);
    const timer = setTimeout(() => {
      searchFundsAction(q)
        .then((hits) => alive && setRemote({ query: q, hits }))
        .catch(() => alive && setRemote({ query: q, hits: [] }))
        .finally(() => alive && setSearching(false));
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);

  const options: Option[] = useMemo(() => {
    const local = localMatches(funds, q);
    const seen = new Set(local.map((f) => f.isin));
    const out: Option[] = local.map((fund) => ({ kind: "db", fund }));
    // Mientras llega la búsqueda nueva se mantienen los resultados anteriores
    for (const hit of remote && q.length >= 3 ? remote.hits : []) {
      if (seen.has(hit.isin)) continue;
      seen.add(hit.isin);
      const known = byIsin.get(hit.isin);
      out.push(known ? { kind: "db", fund: known } : { kind: "new", hit });
    }
    return out.slice(0, 14);
  }, [funds, q, remote, byIsin]);

  useEffect(() => setActive(0), [q]);

  const typeLabel = (f: CatalogFund) => {
    const t = tree.find((x) => x.id === f.typeId);
    const s = t?.children.find((c) => c.id === f.subtypeId);
    return [t?.name, s?.name].filter(Boolean).join(" · ");
  };

  const pick = async (o: Option | undefined) => {
    if (!o || adding) return;
    setError(null);
    if (o.kind === "db") {
      if (inPortfolio.has(o.fund.id)) return;
      onPick(o.fund);
      setQuery("");
      setOpen(false);
      return;
    }
    setAdding(o.hit.isin);
    try {
      const r = await addSearchedFundAction({ isin: o.hit.isin, name: o.hit.name, category: o.hit.category });
      if (!r.ok || !r.fund) {
        setError(r.message ?? "No se pudo añadir el fondo.");
        return;
      }
      onPick(
        r.fund,
        `${r.fund.name} se ha añadido a tu base de fondos${r.typeName ? ` como ${r.typeName}` : ""}.` +
          (r.fund.status === "ok" ? "" : " Aún no tiene precios: se volverán a buscar."),
      );
      setQuery("");
      setOpen(false);
    } catch {
      setError("No se pudo añadir el fondo. Inténtalo de nuevo.");
    } finally {
      setAdding(null);
    }
  };

  const showList = open && q.length > 0;
  const status =
    q.length < 3 && options.length === 0
      ? "Escribe al menos 3 letras para buscar también fuera de tu base."
      : searching
        ? "Buscando en Morningstar…"
        : options.length === 0
          ? "Ningún fondo coincide. Prueba con el ISIN."
          : null;

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="sr-only">
        {placeholder}
      </label>
      <span className="relative flex items-center">
        <Search size={16} aria-hidden="true" className="text-muted pointer-events-none absolute left-3" />
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && options[active] ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          className={clsx(inputClass, "pl-9")}
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setError(null);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(options.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Enter" && showList) {
              e.preventDefault();
              void pick(options[active]);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        {(searching || adding) && (
          <Loader2 size={16} aria-hidden="true" className="text-muted absolute right-3 animate-spin" />
        )}
      </span>

      {error && (
        <p role="alert" className="text-attention mt-2 text-sm">
          ! {error}
        </p>
      )}

      {showList && (
        <div className="bg-bg border-border-strong rounded-inner absolute inset-x-0 top-full z-20 mt-1.5 max-h-[60vh] overflow-y-auto border shadow-xl">
          <ul id={listId} role="listbox" aria-label="Fondos encontrados">
            {options.map((o, k) => {
              const isDb = o.kind === "db";
              const already = isDb && inPortfolio.has(o.fund.id);
              const name = isDb ? o.fund.name : o.hit.name;
              const isin = optionKey(o);
              const detail = isDb ? typeLabel(o.fund) : o.hit.category;
              const ter = isDb ? o.fund.ter : o.hit.ter;
              return (
                <li
                  key={isin}
                  id={`${id}-opt-${k}`}
                  role="option"
                  aria-selected={k === active}
                  aria-disabled={already || undefined}
                  // mousedown: elegir antes de que el campo pierda el foco
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void pick(o);
                  }}
                  onMouseEnter={() => setActive(k)}
                  className={clsx(
                    "border-border flex cursor-pointer items-center gap-3 border-t px-3 py-2.5 first:border-t-0",
                    k === active && "bg-surface-2",
                    already && "cursor-default opacity-60",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium" title={name}>
                      {isDb && o.fund.favorite && (
                        <Star size={12} aria-label="Favorito" className="fill-attention text-attention mr-1 inline" />
                      )}
                      {name}
                    </span>
                    <span className="text-muted block truncate text-xs">
                      {[isin, detail, ter != null ? `gastos ${pct(ter, false, 2)}` : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {adding === isin ? (
                    <span className="text-muted shrink-0 text-xs">Añadiendo…</span>
                  ) : already ? (
                    <span className="text-muted shrink-0 text-xs">{addedLabel}</span>
                  ) : isDb ? (
                    <span className="text-finance flex shrink-0 items-center gap-1 text-xs font-medium">
                      <Check size={14} aria-hidden="true" />
                      <span>En tu base</span>
                    </span>
                  ) : (
                    <span className="text-muted flex shrink-0 items-center gap-1 text-xs">
                      <Plus size={14} aria-hidden="true" />
                      <span>
                        No está<span className="hidden sm:inline"> en tu base</span>
                      </span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {status && <p className="text-muted px-3 py-3 text-sm">{status}</p>}
        </div>
      )}
    </div>
  );
}
