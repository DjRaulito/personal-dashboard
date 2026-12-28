"use client";

import { useEffect, useMemo, useState } from "react";
import { TableScroll, THead, Td, Th, Tr, TFoot } from "@/components/kit/table";
import { clsx } from "clsx";
import { X } from "lucide-react";
import type { FundPeriod, Point } from "@/lib/funds/metrics";
import type { CatalogFund } from "@/lib/funds/server";
import { simulate, weightedAverage, type SimMode } from "@/lib/funds/simulate";
import { TYPE_COLOR_BG, type TypeNode } from "@/lib/funds/types";
import { trendClass } from "@/lib/trend";
import { buttonClass, inputClass } from "@/components/ui";
import { CorrelationSection } from "./correlation";
import { CompareChart, type ComparePoint } from "./compare-chart";
import { day, eur, month, num, parseNumber, pct } from "./format";
import { Disclosure } from "@/components/kit/disclosure";

export interface DraftItem {
  fundId: string;
  weightBp: number;
}

export interface Draft {
  id: string | null;
  name: string;
  mode: SimMode;
  amount: number;
  monthly: number;
  items: DraftItem[];
  /** Benchmark propio (vacío = MSCI World). */
  benchmark: DraftItem[];
}

/** Con qué se compara la cartera: series alineables y sus pesos (suman 1). */
export interface BenchSpec {
  name: string;
  series: Point[][];
  weights: number[];
}

export interface Holding {
  isin: string | null;
  name: string;
  valueEur: number;
}

const FULL = 10_000;

/** Reparte 100 % entre n partes iguales (el resto, en las primeras). */
export function equalSplit(n: number, total = FULL): number[] {
  if (n <= 0) return [];
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => base + (i < total - base * n ? 1 : 0));
}

/** Escala los pesos para que sumen 100 % (o reparte igual si todos son 0). */
export function normalizeWeights(weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (sum <= 0) return equalSplit(weights.length);
  const scaled = weights.map((w) => Math.round((w * FULL) / sum));
  const diff = FULL - scaled.reduce((s, w) => s + w, 0);
  if (diff !== 0) {
    const i = scaled.indexOf(Math.max(...scaled));
    scaled[i] += diff;
  }
  return scaled;
}

export function WeightInput({
  bp,
  label,
  autoFocus,
  onChange,
}: {
  bp: number;
  label: string;
  autoFocus?: boolean;
  onChange: (bp: number) => void;
}) {
  const shown = num(bp / 100, bp % 100 === 0 ? 0 : bp % 10 === 0 ? 1 : 2);
  const [text, setText] = useState(shown);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(shown);
  }, [shown, focused]);
  return (
    <span className="relative inline-flex items-center">
      <input
        inputMode="decimal"
        aria-label={`Peso de ${label}`}
        autoFocus={autoFocus}
        className={clsx(inputClass, "!w-[4.75rem] py-1.5 pr-6 text-right tabular-nums")}
        value={text}
        onFocus={(e) => {
          setFocused(true);
          e.target.select();
        }}
        onBlur={() => {
          setFocused(false);
          setText(shown);
        }}
        onChange={(e) => {
          setText(e.target.value);
          const v = parseNumber(e.target.value);
          if (v != null && v >= 0 && v <= 100) onChange(Math.round(v * 100));
        }}
      />
      <span aria-hidden="true" className="text-muted pointer-events-none absolute right-2.5 text-xs">
        %
      </span>
    </span>
  );
}

interface Props {
  /** Fondo recién añadido: su peso queda listo para escribir. */
  focusId?: string | null;
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  funds: Map<string, CatalogFund>;
  tree: TypeNode[];
  period: FundPeriod;
  today: string;
  histories: Record<string, Point[]>;
  loadingHistories: boolean;
  historiesFailed: boolean;
  retryHistories: () => void;
  bench: BenchSpec | null;
  holdings: Holding[];
}

export function PortfolioTable({
  focusId,
  draft,
  setDraft,
  funds,
  tree,
  period,
  today,
  histories,
  loadingHistories,
  historiesFailed,
  retryHistories,
  bench,
  holdings,
}: Props) {
  const items = draft.items.filter((i) => funds.has(i.fundId));
  const sumBp = items.reduce((s, i) => s + i.weightBp, 0);
  const weights = items.map((i) => i.weightBp / FULL);
  const money = draft.mode === "unica" ? draft.amount : draft.monthly;

  const setWeights = (bps: number[]) =>
    setDraft((d) => ({ ...d, items: items.map((it, k) => ({ ...it, weightBp: bps[k] ?? it.weightBp })) }));
  const setWeight = (fundId: string, bp: number) =>
    setDraft((d) => ({ ...d, items: d.items.map((it) => (it.fundId === fundId ? { ...it, weightBp: bp } : it)) }));
  const remove = (fundId: string) => setDraft((d) => ({ ...d, items: d.items.filter((it) => it.fundId !== fundId) }));

  // Simulación con precios reales (el benchmark, con peso 0, para alinear fechas y compararlo)
  const series = items.map((i) => histories[i.fundId] ?? []);
  const missing = items.filter((i, k) => series[k].length < 3).map((i) => funds.get(i.fundId)!);
  const canSimulate = items.length > 0 && sumBp === FULL && missing.length === 0;
  const itemsKey = JSON.stringify(items);
  const { sim, benchSim } = useMemo(() => {
    if (!canSimulate) return { sim: null, benchSim: null };
    const all = bench ? [...series, ...bench.series] : series;
    const base = { series: all, period, today, mode: draft.mode, amount: draft.amount, monthly: draft.monthly };
    return {
      sim: simulate({ ...base, weights: bench ? [...weights, ...bench.weights.map(() => 0)] : weights }),
      benchSim: bench ? simulate({ ...base, weights: [...weights.map(() => 0), ...bench.weights] }) : null,
    };
    // Las series y los pesos se derivan de itemsKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSimulate, itemsKey, histories, bench, period, today, draft.mode, draft.amount, draft.monthly]);

  const youngest = sim?.partial
    ? items
        .map((i) => funds.get(i.fundId)!)
        .reduce((a, b) => ((histories[b.id]?.[0]?.date ?? "") > (histories[a.id]?.[0]?.date ?? "") ? b : a))
    : null;

  const curve: ComparePoint[] = sim?.curve.map((p, k) => ({ ...p, bench: benchSim?.curve[k]?.value ?? null })) ?? [];

  // Reparto por tipo y subtipo
  const byType = tree
    .map((t) => {
      const own = items.filter((i) => funds.get(i.fundId)!.typeId === t.id);
      const bp = own.reduce((s, i) => s + i.weightBp, 0);
      const subs = t.children
        .map((c) => ({
          ...c,
          bp: own.filter((i) => funds.get(i.fundId)!.subtypeId === c.id).reduce((s, i) => s + i.weightBp, 0),
        }))
        .filter((c) => c.bp > 0);
      return { ...t, own, bp, subs };
    })
    .filter((t) => t.own.length > 0);
  const expected = weightedAverage(
    items.map((i) => tree.find((t) => t.id === funds.get(i.fundId)!.typeId)?.expectedReturn ?? null),
    weights,
  );
  const splitType = (typeId: string) => {
    const own = items.filter((i) => funds.get(i.fundId)!.typeId === typeId);
    const total = own.reduce((s, i) => s + i.weightBp, 0);
    const parts = equalSplit(own.length, total);
    const map = new Map(own.map((i, k) => [i.fundId, parts[k]]));
    setDraft((d) => ({
      ...d,
      items: d.items.map((it) => (map.has(it.fundId) ? { ...it, weightBp: map.get(it.fundId)! } : it)),
    }));
  };

  const footStatus = canSimulate
    ? sim
      ? `Simulada con precios reales${sim.partial ? ` desde ${day(sim.stats.from)}` : ""}`
      : "Sin datos comunes en este periodo"
    : loadingHistories
      ? "Cargando precios…"
      : sumBp !== FULL
        ? "Los pesos tienen que sumar 100 %"
        : "Faltan precios de algún fondo";

  const distributing = items.map((i) => funds.get(i.fundId)!).filter((f) => f.distributing && f.source !== "yahoo");

  if (items.length === 0) {
    return (
      <p className="text-muted py-6 text-center text-sm">
        Busca un fondo arriba y elígelo para añadirlo a la cartera. Después le pones el peso.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <MobileRows
        items={items}
        funds={funds}
        tree={tree}
        period={period}
        money={money}
        focusId={focusId}
        sumBp={sumBp}
        sim={sim}
        benchSim={benchSim}
        benchName={bench?.name ?? null}
        status={footStatus}
        setWeight={setWeight}
        remove={remove}
      />
      <TableScroll minWidth={620} className="hidden sm:block">
        <THead>
          <Th>Fondo</Th>
          <Th align="right">Peso</Th>
          <Th align="right">{draft.mode === "unica" ? "Importe" : "Al mes"}</Th>
          <Th align="right">Rent.</Th>
          <Th align="right">Vol.</Th>
          <Th align="right">Máx. caída</Th>
          <Th className="w-9">
            <span className="sr-only">Quitar</span>
          </Th>
        </THead>
        <tbody>
          {items.map((it) => {
            const f = funds.get(it.fundId)!;
            const m = f.metrics[period];
            const type = tree.find((t) => t.id === f.typeId);
            return (
              <Tr key={it.fundId}>
                <Td rowHeader className="max-w-[220px] sm:max-w-[320px]">
                  <span className="block truncate" title={f.name}>
                    {f.name}
                  </span>
                  <span className="text-muted flex items-center gap-1.5 text-[11px] font-normal">
                    <span
                      aria-hidden="true"
                      className={clsx("h-1.5 w-1.5 rounded-full", type?.color ? TYPE_COLOR_BG[type.color] : "bg-muted")}
                    />
                    {type?.name ?? "Sin tipo"}
                  </span>
                </Td>
                <Td align="right">
                  <WeightInput
                    bp={it.weightBp}
                    label={f.name}
                    autoFocus={it.fundId === focusId}
                    onChange={(bp) => setWeight(it.fundId, bp)}
                  />
                </Td>
                <Td align="right" className="text-muted">
                  {eur((money * it.weightBp) / FULL)}
                </Td>
                {m ? (
                  <>
                    <Td align="right" className={clsx("font-semibold", trendClass(m.ret))}>
                      {pct(m.ret)}
                    </Td>
                    <Td align="right">{pct(m.vol, false)}</Td>
                    <Td align="right" className={trendClass(m.maxDrawdown)}>
                      {pct(m.maxDrawdown)}
                    </Td>
                  </>
                ) : (
                  <Td align="right" colSpan={3} className="text-muted text-xs">
                    {f.historyStart ? `Datos desde ${month(f.historyStart)}` : "Sin datos"}
                  </Td>
                )}
                <Td align="right" className="pl-1">
                  <button
                    type="button"
                    onClick={() => remove(it.fundId)}
                    aria-label={`Quitar ${f.name}`}
                    className="text-muted hover:text-text hover:bg-surface-2 rounded-full p-1.5"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </Td>
              </Tr>
            );
          })}
        </tbody>
        <TFoot>
          <tr>
            <Td rowHeader className="font-semibold">
              Cartera
              <span className="text-muted block text-[11px] font-normal">{footStatus}</span>
            </Td>
            <Td align="right" className={sumBp === FULL ? "" : "text-attention"} aria-live="polite">
              {sumBp !== FULL && "! "}
              {num(sumBp / 100, sumBp % 100 ? 1 : 0)} %
            </Td>
            <Td align="right">{eur(money * Math.min(1, sumBp / FULL))}</Td>
            {sim ? (
              <>
                <Td align="right" className={clsx("font-bold", trendClass(sim.stats.ret))}>
                  {pct(sim.stats.ret)}
                </Td>
                <Td align="right">{pct(sim.stats.vol, false)}</Td>
                <Td align="right" className={trendClass(sim.stats.maxDrawdown)}>
                  {pct(sim.stats.maxDrawdown)}
                </Td>
              </>
            ) : (
              <Td align="right" colSpan={3} className="text-muted">
                —
              </Td>
            )}
            <td />
          </tr>
          {benchSim && bench && (
            <tr className="text-muted text-xs font-normal">
              <Td rowHeader className="pt-0! font-normal">
                Benchmark: {bench.name}
              </Td>
              <td colSpan={2} />
              <Td align="right" className={clsx("pt-0!", trendClass(benchSim.stats.ret))}>
                {pct(benchSim.stats.ret)}
              </Td>
              <Td align="right" className="pt-0!">
                {pct(benchSim.stats.vol, false)}
              </Td>
              <Td align="right" className={clsx("pt-0!", trendClass(benchSim.stats.maxDrawdown))}>
                {pct(benchSim.stats.maxDrawdown)}
              </Td>
              <td />
            </tr>
          )}
        </TFoot>
      </TableScroll>

      <div className="flex flex-wrap items-center gap-2">
        {sumBp !== FULL && (
          <span className="text-attention mr-1 text-sm">
            !{" "}
            {sumBp < FULL
              ? `Faltan ${num((FULL - sumBp) / 100, 1)}\u00a0%`
              : `Sobran ${num((sumBp - FULL) / 100, 1)}\u00a0%`}
          </span>
        )}
        <button type="button" className={buttonClass.secondary} onClick={() => setWeights(equalSplit(items.length))}>
          Repartir a partes iguales
        </button>
        <button
          type="button"
          className={buttonClass.secondary}
          disabled={sumBp === FULL}
          onClick={() => setWeights(normalizeWeights(items.map((i) => i.weightBp)))}
        >
          Ajustar a 100 %
        </button>
      </div>

      {historiesFailed && (
        <p role="alert" className="text-attention flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          ! No se pudieron cargar los precios de tus fondos.
          <button type="button" className={buttonClass.secondary} onClick={retryHistories}>
            Reintentar
          </button>
        </p>
      )}
      {missing.length > 0 && !loadingHistories && !historiesFailed && (
        <p className="text-attention text-sm">
          ! Sin precios para simular: {missing.map((f) => f.name).join(", ")}. Quítalos o espera a que se descarguen.
        </p>
      )}
      {sim?.partial && youngest && (
        <p className="text-muted text-sm">
          El periodo no se cubre entero: {youngest.name} solo tiene datos desde {day(histories[youngest.id]?.[0]?.date)}
          , así que la cartera se calcula desde ahí.
        </p>
      )}
      {distributing.length > 0 && (
        <p className="text-attention text-sm">
          ! {distributing.map((f) => f.name).join(", ")}{" "}
          {distributing.length === 1 ? "es una clase de reparto" : "son clases de reparto"}: su rentabilidad puede salir
          más baja de lo real porque el precio baja cada vez que reparten.
        </p>
      )}

      {sim && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [draft.mode === "unica" ? "Invertido" : "Aportado", eur(sim.invested), ""],
            ["Valor final", eur(sim.finalValue), ""],
            ["Ganancia", eur(sim.gain, true), trendClass(sim.gain)],
            draft.mode === "dca"
              ? ["TIR anual", pct(sim.irr), trendClass(sim.irr)]
              : ["Rent./vol.", num(sim.stats.ratio), ""],
          ].map(([label, value, cls]) => (
            <div key={label} className="bg-surface-2 rounded-inner px-4 py-3">
              <dt className="text-muted text-xs">{label}</dt>
              <dd className={clsx("mt-1 text-lg font-bold tabular-nums", cls)}>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {sim && curve.length > 1 && (
        <div>
          <h3 className="mb-3 text-sm font-semibold">
            Evolución {benchSim && bench ? `frente a ${bench.name} con el mismo dinero` : ""}
          </h3>
          <CompareChart points={curve} showInvested={draft.mode === "dca"} />
          {benchSim && (
            <p className="text-muted mt-3 text-sm">
              {bench?.name} en el mismo periodo: {pct(benchSim.stats.ret)} de rentabilidad
              {sim.stats.from && ` (${period === "3A" || period === "5A" ? "media anual" : "del periodo"})`},
              volatilidad {pct(benchSim.stats.vol, false)} y máxima caída {pct(benchSim.stats.maxDrawdown)}.
            </p>
          )}
        </div>
      )}

      <div>
        <h3 className="mb-2 text-sm font-semibold">Reparto por tipo</h3>
        <TableScroll>
          <THead className="sr-only">
            <Th>Tipo</Th>
            <Th align="right">Peso</Th>
            <Th align="right" hideBelow="sm">
              Importe
            </Th>
            <Th align="right">Rentabilidad esperada</Th>
            <Th align="right">Acciones</Th>
          </THead>
          <tbody>
            {byType.map((t) => (
              <TypeRows key={t.id} t={t} money={money} onSplit={() => splitType(t.id)} />
            ))}
          </tbody>
        </TableScroll>
        {expected != null && (
          <p className="text-muted mt-3 text-sm">
            Rentabilidad que esperas según tus tipos: <span className="text-text font-semibold">{pct(expected)}</span>{" "}
            al año
            {draft.mode === "unica" && ` (≈ ${eur(draft.amount * expected)} al año)`}
            {sim && period !== "YTD" && (
              <>
                {" "}
                · la cartera ha dado <span className={trendClass(sim.stats.ret)}>{pct(sim.stats.ret)}</span>
                {period === "3A" || period === "5A" ? " de media anual" : " en el periodo"}.
              </>
            )}
          </p>
        )}
      </div>

      {loadingHistories && items.length > 1 && (
        <p role="status" className="text-muted text-sm">
          Cargando los precios para la correlación…
        </p>
      )}
      {!loadingHistories && !historiesFailed && (
        <CorrelationSection
          name={draft.name.trim() || "Mi cartera"}
          items={items}
          funds={funds}
          histories={histories}
          bench={bench}
          today={today}
        />
      )}

      <RealComparison items={items} funds={funds} holdings={holdings} />
    </div>
  );
}

function TypeRows({
  t,
  money,
  onSplit,
}: {
  t: TypeNode & { own: DraftItem[]; bp: number; subs: (TypeNode["children"][number] & { bp: number })[] };
  money: number;
  onSplit: () => void;
}) {
  return (
    <>
      <Tr>
        <Td rowHeader>
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={clsx("h-2.5 w-2.5 shrink-0 rounded-full", t.color ? TYPE_COLOR_BG[t.color] : "bg-muted")}
            />
            {t.name}
          </span>
        </Td>
        <Td align="right" className="font-semibold">
          {num(t.bp / 100, t.bp % 100 ? 1 : 0)} %
        </Td>
        <Td align="right" hideBelow="sm" className="text-muted">
          {eur((money * t.bp) / FULL)}
        </Td>
        <Td align="right" className="text-muted text-xs">
          {t.expectedReturn != null ? `espera ${pct(t.expectedReturn)}` : ""}
        </Td>
        <Td align="right" className="py-1">
          {t.own.length > 1 && (
            <button type="button" onClick={onSplit} className="text-muted hover:text-text text-xs underline">
              Repartir igual
            </button>
          )}
        </Td>
      </Tr>
      {t.subs.map((s) => (
        <tr key={s.id}>
          <Td rowHeader className="text-muted py-1 pl-5 text-xs font-normal first:pl-5">
            {s.name}
          </Td>
          <Td align="right" className="text-muted py-1 text-xs">
            {num(s.bp / 100, s.bp % 100 ? 1 : 0)} %
          </Td>
          <Td hideBelow="sm" />
          <td />
          <td />
        </tr>
      ))}
    </>
  );
}

/** Qué comprar o vender para que tus posiciones reales sigan esta cartera. */
function RealComparison({
  items,
  funds,
  holdings,
}: {
  items: DraftItem[];
  funds: Map<string, CatalogFund>;
  holdings: Holding[];
}) {
  const total = holdings.reduce((s, h) => s + h.valueEur, 0);
  if (total <= 0) return null;
  const sumBp = items.reduce((s, i) => s + i.weightBp, 0);
  const inDraft = new Set(items.map((i) => funds.get(i.fundId)!.isin));
  const rows = items.map((i) => {
    const f = funds.get(i.fundId)!;
    const current = holdings.filter((h) => h.isin === f.isin).reduce((s, h) => s + h.valueEur, 0);
    const target = (total * i.weightBp) / FULL;
    return { f, current, target, diff: target - current };
  });
  const outside = holdings.filter((h) => !h.isin || !inDraft.has(h.isin)).sort((a, b) => b.valueEur - a.valueEur);
  const outsideTotal = outside.reduce((s, h) => s + h.valueEur, 0);

  return (
    <Disclosure
      className="bg-surface-2 rounded-inner group px-4 py-3"
      summaryClassName="cursor-pointer text-sm font-semibold"
      summary={<>Comparar con tu cartera real ({eur(total)})</>}
    >
      <p className="text-muted mt-2 text-sm">
        Si toda tu cartera actual siguiera estos pesos. Los fondos se emparejan por ISIN.
        {sumBp !== FULL && " Los pesos aún no suman 100 %."}
      </p>
      <TableScroll minWidth={480} className="mx-0 mt-3 px-0">
        <THead>
          <Th>Fondo</Th>
          <Th align="right">Tienes</Th>
          <Th align="right">Objetivo</Th>
          <Th align="right">Comprar / vender</Th>
        </THead>
        <tbody>
          {rows.map((r) => (
            <Tr key={r.f.id}>
              <Td rowHeader className="max-w-[220px] truncate" title={r.f.name}>
                {r.f.name}
              </Td>
              <Td align="right">{eur(r.current)}</Td>
              <Td align="right">{eur(r.target)}</Td>
              <Td align="right" className={clsx("font-semibold", trendClass(r.diff))}>
                {Math.abs(r.diff) < 1 ? "—" : `${r.diff > 0 ? "Comprar" : "Vender"} ${eur(Math.abs(r.diff))}`}
              </Td>
            </Tr>
          ))}
          {outsideTotal > 0 && (
            <Tr>
              <Td rowHeader>
                Fuera de esta cartera
                <span
                  className="text-muted block truncate text-[11px] font-normal"
                  title={outside.map((h) => h.name).join(", ")}
                >
                  {outside
                    .slice(0, 3)
                    .map((h) => h.name)
                    .join(", ")}
                  {outside.length > 3 && ` y ${outside.length - 3} más`}
                </span>
              </Td>
              <Td align="right">{eur(outsideTotal)}</Td>
              <Td align="right">{eur(0)}</Td>
              <Td align="right" className={clsx("font-semibold", trendClass(-outsideTotal))}>
                Vender {eur(outsideTotal)}
              </Td>
            </Tr>
          )}
        </tbody>
      </TableScroll>
    </Disclosure>
  );
}

/** En el móvil: una fila compacta por fondo (nombre, peso e importe, y las tres métricas debajo). */
function MobileRows({
  items,
  funds,
  tree,
  period,
  money,
  focusId,
  sumBp,
  sim,
  benchSim,
  benchName,
  status,
  setWeight,
  remove,
}: {
  items: DraftItem[];
  funds: Map<string, CatalogFund>;
  tree: TypeNode[];
  period: FundPeriod;
  money: number;
  focusId?: string | null;
  sumBp: number;
  sim: ReturnType<typeof simulate>;
  benchSim: ReturnType<typeof simulate>;
  benchName: string | null;
  status: string;
  setWeight: (fundId: string, bp: number) => void;
  remove: (fundId: string) => void;
}) {
  const metrics = (ret: number, vol: number, dd: number) => (
    <span className="flex min-w-0 gap-2 text-[11px] whitespace-nowrap">
      <span>
        <span className="text-muted">Rent. </span>
        <span className={clsx("font-semibold", trendClass(ret))}>{pct(ret)}</span>
      </span>
      <span>
        <span className="text-muted">Vol. </span>
        {pct(vol, false)}
      </span>
      <span>
        <span className="text-muted">Caída </span>
        <span className={trendClass(dd)}>{pct(dd)}</span>
      </span>
    </span>
  );
  return (
    <ul className="flex flex-col sm:hidden">
      {items.map((it) => {
        const f = funds.get(it.fundId)!;
        const m = f.metrics[period];
        const type = tree.find((t) => t.id === f.typeId);
        return (
          <li key={it.fundId} className="border-border flex flex-col gap-1.5 border-t py-2.5 first:border-t-0">
            <div className="flex items-start gap-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium" title={f.name}>
                  {f.name}
                </span>
                <span className="text-muted flex items-center gap-1.5 text-[11px]">
                  <span
                    aria-hidden="true"
                    className={clsx("h-1.5 w-1.5 rounded-full", type?.color ? TYPE_COLOR_BG[type.color] : "bg-muted")}
                  />
                  {type?.name ?? "Sin tipo"} · {eur((money * it.weightBp) / FULL)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => remove(it.fundId)}
                aria-label={`Quitar ${f.name}`}
                className="text-muted hover:text-text hover:bg-surface-2 -mt-1 -mr-1 rounded-full p-1.5"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 tabular-nums">
              {m ? (
                metrics(m.ret, m.vol, m.maxDrawdown)
              ) : (
                <span className="text-muted text-xs">
                  {f.historyStart ? `Datos desde ${month(f.historyStart)}` : "Sin datos"}
                </span>
              )}
              <span className="shrink-0">
                <WeightInput
                  bp={it.weightBp}
                  label={f.name}
                  autoFocus={it.fundId === focusId}
                  onChange={(bp) => setWeight(it.fundId, bp)}
                />
              </span>
            </div>
          </li>
        );
      })}
      <li className="border-border-strong flex flex-col gap-1.5 border-t-2 py-3 tabular-nums">
        <div className="flex items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="block text-sm font-semibold">Cartera</span>
            <span className="text-muted block text-[11px]">{status}</span>
          </span>
          <span
            className={clsx("shrink-0 text-sm font-semibold", sumBp === FULL ? "" : "text-attention")}
            aria-live="polite"
          >
            {sumBp !== FULL && "! "}
            {num(sumBp / 100, sumBp % 100 ? 1 : 0)} % · {eur(money * Math.min(1, sumBp / FULL))}
          </span>
        </div>
        {sim && metrics(sim.stats.ret, sim.stats.vol, sim.stats.maxDrawdown)}
        {benchSim && benchName && (
          <span className="text-muted mt-1 flex flex-col gap-0.5 text-[11px]">
            <span className="truncate">Benchmark: {benchName}</span>
            {metrics(benchSim.stats.ret, benchSim.stats.vol, benchSim.stats.maxDrawdown)}
          </span>
        )}
      </li>
    </ul>
  );
}
