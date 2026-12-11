"use client";

import { useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { FileSpreadsheet, Plus, Settings2 } from "lucide-react";
import { buttonClass, inputClass, Tile } from "@/components/ui";
import type { FundPeriod } from "@/lib/funds/metrics";
import type { CatalogFund, SavedPortfolio } from "@/lib/funds/server";
import type { TypeNode } from "@/lib/funds/types";
import { Catalog } from "./catalog";
import { AddFundSheet, FundSheet } from "./fund-sheet";
import { PeriodTabs } from "./period-tabs";
import { FundsRefresher } from "./refresher";
import { Checkbox } from "@/components/kit/checkbox";

/** Tu base de fondos: una tabla por tipo con sus métricas, alta por ISIN, importación y tipos. */
export function FundsLibrary({
  today,
  tree,
  funds,
  portfolios,
  pending,
}: {
  today: string;
  tree: TypeNode[];
  funds: CatalogFund[];
  portfolios: SavedPortfolio[];
  pending: number;
}) {
  const [period, setPeriod] = useState<FundPeriod>("3A");
  const [query, setQuery] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [openFund, setOpenFund] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [runToken, setRunToken] = useState(0);

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const visible = funds.filter(
    (f) =>
      (!onlyFavorites || f.favorite) &&
      words.every((w) => f.name.toLowerCase().includes(w) || f.isin.toLowerCase().includes(w)),
  );
  const open = openFund ? funds.find((f) => f.id === openFund) : null;
  const usedIn = open ? portfolios.filter((p) => p.items.some((i) => i.fundId === open.id)).map((p) => p.name) : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <PeriodTabs period={period} today={today} onChange={setPeriod} />
        <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
          <button type="button" className={buttonClass.primary} onClick={() => setAdding(true)}>
            <Plus size={16} aria-hidden="true" /> Añadir fondo
          </button>
          <Link href="/inversiones/fondos/importar" className={buttonClass.secondary}>
            <FileSpreadsheet size={16} aria-hidden="true" /> Importar
          </Link>
          <Link href="/inversiones/fondos/tipos" className={buttonClass.secondary}>
            <Settings2 size={16} aria-hidden="true" /> Tipos
          </Link>
        </div>
      </div>

      <FundsRefresher pending={pending} runToken={runToken} />

      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-bold">Tu base de fondos</h2>
        <span className="text-muted text-sm">{funds.length} fondos</span>
        <input
          type="search"
          className={clsx(inputClass, "py-2 sm:ml-auto sm:!w-64")}
          placeholder="Buscar por nombre o ISIN"
          aria-label="Buscar en tu base de fondos"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={onlyFavorites} onChange={(e) => setOnlyFavorites(e.target.checked)} /> Solo favoritos
        </label>
      </div>

      {funds.length === 0 ? (
        <Tile>
          <p className="text-muted py-6 text-center text-sm">
            Aún no tienes fondos. Añade uno por ISIN, importa un Excel o búscalos desde el creador de carteras.
          </p>
        </Tile>
      ) : visible.length === 0 ? (
        <Tile>
          <p className="text-muted py-6 text-center text-sm">Ningún fondo coincide con la búsqueda.</p>
        </Tile>
      ) : (
        <Catalog tree={tree} funds={visible} period={period} onOpen={(f) => setOpenFund(f.id)} />
      )}

      {adding && (
        <AddFundSheet tree={tree} onClose={() => setAdding(false)} onAdded={() => setRunToken((t) => t + 1)} />
      )}
      {open && <FundSheet key={open.id} fund={open} tree={tree} usedIn={usedIn} onClose={() => setOpenFund(null)} />}
    </div>
  );
}
