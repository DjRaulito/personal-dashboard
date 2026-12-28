"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isValidIsin } from "@/lib/funds/isin";
import { FUND_PERIODS, type Point } from "@/lib/funds/metrics";
import {
  loadCatalog,
  loadHistories,
  linkMorningstar,
  loadTypes,
  refreshFunds,
  type CatalogFund,
  type FundsRefreshResult,
} from "@/lib/funds/server";
import { BENCHMARK_PROXIES, proposeBenchmark, type ProxyKey } from "@/lib/funds/benchmark";
import { TYPE_COLORS, typeFromCategory } from "@/lib/funds/types";
import { morningstarDetails, morningstarFind, morningstarIdFrom } from "@/lib/investments/morningstar";
import { toBasisPoints } from "@/lib/funds/correlation";
import { getPortfolio } from "@/lib/investments/server";
import { createClient } from "@/lib/supabase/server";

async function session() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

// La base de fondos (/inversiones/fondos) y el creador (/inversiones/carteras) comparten datos
const refresh = () => revalidatePath("/inversiones", "layout");

export interface ActionResult {
  ok: boolean;
  message?: string;
}

const uuid = z.string().uuid();

// ---------------------------------------------------------------------------
// Fondos
// ---------------------------------------------------------------------------

const newFund = z.object({
  isin: z.string().trim().toUpperCase().refine(isValidIsin, "ISIN no válido"),
  typeId: uuid,
  subtypeId: uuid.nullable(),
  name: z.string().trim().max(200).nullable(),
});

export interface AddFundsResult extends ActionResult {
  added: number;
  duplicates: string[];
  invalid: string[];
}

/** Da de alta fondos (quedan «pendientes» hasta descargar sus precios). */
export async function addFundsAction(items: unknown[]): Promise<AddFundsResult> {
  const { supabase } = await session();
  const invalid: string[] = [];
  const valid: z.infer<typeof newFund>[] = [];
  for (const item of items.slice(0, 500)) {
    const parsed = newFund.safeParse(item);
    if (parsed.success) valid.push(parsed.data);
    else invalid.push(String((item as { isin?: unknown })?.isin ?? "?"));
  }
  const { data: existing } = await supabase
    .from("funds")
    .select("isin")
    .in(
      "isin",
      valid.map((v) => v.isin),
    );
  const known = new Set((existing ?? []).map((f) => f.isin));
  const duplicates = valid.filter((v) => known.has(v.isin)).map((v) => v.isin);
  const seen = new Set<string>();
  const rows = valid
    .filter((v) => !known.has(v.isin) && !seen.has(v.isin) && seen.add(v.isin))
    .map((v) => ({ isin: v.isin, type_id: v.typeId, subtype_id: v.subtypeId, name: v.name ?? "" }));
  if (rows.length) {
    const { error } = await supabase.from("funds").insert(rows);
    if (error) return { ok: false, message: "No se pudieron guardar los fondos.", added: 0, duplicates, invalid };
  }
  refresh();
  return { ok: true, added: rows.length, duplicates, invalid };
}

export interface FundSearchHit {
  isin: string;
  name: string;
  category: string | null;
  ter: number | null;
}

/** Busca fondos y ETFs por nombre o ISIN en Morningstar (para los que aún no están en tu base). */
export async function searchFundsAction(term: string): Promise<FundSearchHit[]> {
  await session();
  const q = z.string().trim().max(80).parse(term);
  if (q.length < 3) return [];
  const hits: FundSearchHit[] = (await morningstarFind(q)).map((h) => ({
    isin: h.isin,
    name: h.name,
    category: null,
    ter: null,
  }));
  const isin = q.toUpperCase();
  // Un ISIN que Morningstar no conoce aún puede estar en Yahoo (ETFs): se ofrece igualmente
  if (isValidIsin(isin) && !hits.some((h) => h.isin === isin)) {
    hits.unshift({ isin, name: isin, category: null, ter: null });
  }
  return hits;
}

const searchedFund = z.object({
  isin: z.string().trim().toUpperCase().refine(isValidIsin, "ISIN no válido"),
  name: z.string().trim().max(200),
  category: z.string().trim().max(120).nullable(),
});

/**
 * Da de alta en tu base un fondo encontrado en el buscador (con el tipo que encaja con su
 * categoría) y descarga sus precios en el momento. Si ya estaba, lo devuelve sin más.
 */
export async function addSearchedFundAction(
  input: unknown,
): Promise<ActionResult & { fund?: CatalogFund; typeName?: string }> {
  const { supabase } = await session();
  const parsed = searchedFund.safeParse(input);
  if (!parsed.success) return { ok: false, message: "ISIN no válido." };
  const f = parsed.data;
  const { data: existing } = await supabase.from("funds").select("id").eq("isin", f.isin).maybeSingle();
  let id = existing?.id;
  const types = await loadTypes(supabase);
  if (!id) {
    // El buscador no da la categoría: se pide para acertar con el tipo
    const category = f.category ?? (await morningstarDetails(f.isin))?.category ?? null;
    const guess = typeFromCategory(category, f.name, types);
    if (!guess) return { ok: false, message: "Crea antes algún tipo de fondo." };
    const { data, error } = await supabase
      .from("funds")
      .insert({
        isin: f.isin,
        name: f.name === f.isin ? "" : f.name,
        category,
        type_id: guess.typeId,
        subtype_id: guess.subtypeId,
      })
      .select("id")
      .single();
    if (error || !data) return { ok: false, message: "No se pudo añadir el fondo a tu base." };
    id = data.id;
    await refreshFunds(supabase, { budgetMs: 20_000, ids: [id] });
  }
  const [fund] = await loadCatalog(supabase, [id]);
  refresh();
  if (!fund) return { ok: false, message: "No se pudo añadir el fondo a tu base." };
  const type = types.find((t) => t.id === fund.typeId);
  const sub = types.find((t) => t.id === fund.subtypeId);
  return { ok: true, fund, typeName: [type?.name, sub?.name].filter(Boolean).join(" · ") };
}

/**
 * Tus fondos de verdad con su peso según lo que valen hoy. Los que aún no están en la base se dan
 * de alta (hacen falta sus históricos para compararlos).
 */
export async function loadMyFundsAction(): Promise<
  ActionResult & { items?: { fundId: string; weightBp: number }[]; funds?: CatalogFund[]; added?: string[] }
> {
  const { supabase } = await session();
  const pf = await getPortfolio();
  const value = new Map<string, { name: string; eur: number }>();
  for (const a of pf.assets) {
    const eur = pf.positions.get(a.id)?.valueEur ?? 0;
    if (a.kind !== "fund" || !a.isin || eur < 0.5) continue;
    value.set(a.isin, { name: a.name, eur: (value.get(a.isin)?.eur ?? 0) + eur });
  }
  if (value.size === 0) return { ok: false, message: "No tienes fondos con ISIN en tus posiciones." };
  const isins = [...value.keys()];
  const { data: existing } = await supabase.from("funds").select("id, isin").in("isin", isins);
  const known = new Set((existing ?? []).map((f) => f.isin));
  const missing = isins.filter((i) => !known.has(i));
  if (missing.length) {
    const types = await loadTypes(supabase);
    const rows = await Promise.all(
      missing.map(async (isin) => {
        const d = await morningstarDetails(isin);
        const name = d?.name ?? value.get(isin)!.name;
        const guess = typeFromCategory(d?.category ?? null, name, types);
        return guess
          ? [{ isin, name, category: d?.category ?? null, type_id: guess.typeId, subtype_id: guess.subtypeId }]
          : [];
      }),
    );
    if (rows.flat().length === 0) return { ok: false, message: "Crea antes algún tipo de fondo." };
    const { data: inserted, error } = await supabase.from("funds").insert(rows.flat()).select("id");
    if (error) return { ok: false, message: "No se pudieron añadir tus fondos a la base." };
    await refreshFunds(supabase, { budgetMs: 30_000, ids: (inserted ?? []).map((f) => f.id) });
  }
  const { data: all } = await supabase.from("funds").select("id").in("isin", isins);
  const funds = await loadCatalog(
    supabase,
    (all ?? []).map((f) => f.id),
  );
  const items = funds.map((f) => ({ fundId: f.id, eur: value.get(f.isin)!.eur })).sort((a, b) => b.eur - a.eur);
  const bps = toBasisPoints(items.map((i) => i.eur));
  refresh();
  return {
    ok: true,
    funds,
    items: items.map((i, k) => ({ fundId: i.fundId, weightBp: bps[k] })),
    added: funds.filter((f) => missing.includes(f.isin)).map((f) => f.name),
  };
}

/** Busca o actualiza una tanda de fondos (se llama en bucle desde la página). */
export async function refreshFundsAction(ids?: string[]): Promise<FundsRefreshResult> {
  const { supabase } = await session();
  const list = ids ? z.array(uuid).max(60).parse(ids) : undefined;
  const result = await refreshFunds(supabase, { budgetMs: 25_000, ids: list });
  refresh();
  return result;
}

const fundPatch = z.object({
  typeId: uuid.optional(),
  subtypeId: uuid.nullable().optional(),
  favorite: z.boolean().optional(),
  distributing: z.boolean().optional(),
  note: z.string().trim().max(500).optional(),
});

export async function updateFundAction(id: string, patch: unknown): Promise<ActionResult> {
  const { supabase } = await session();
  const p = fundPatch.parse(patch);
  const { error } = await supabase
    .from("funds")
    .update({
      ...(p.typeId !== undefined && { type_id: p.typeId }),
      ...(p.subtypeId !== undefined && { subtype_id: p.subtypeId }),
      ...(p.favorite !== undefined && { favorite: p.favorite }),
      ...(p.distributing !== undefined && { distributing: p.distributing }),
      ...(p.note !== undefined && { note: p.note }),
    })
    .eq("id", uuid.parse(id));
  if (error) return { ok: false, message: "No se pudo guardar el fondo." };
  refresh();
  return { ok: true };
}

/** Olvida la cotización encontrada y lo vuelve a buscar por ISIN. */
export async function retryFundAction(id: string): Promise<ActionResult> {
  const { supabase } = await session();
  await supabase
    .from("funds")
    .update({ price_symbol: null, status: "pendiente", status_detail: "", refreshed_at: null })
    .eq("id", uuid.parse(id));
  await refreshFunds(supabase, { budgetMs: 25_000, ids: [id] });
  refresh();
  return { ok: true };
}

/** Precios desde la ficha de Morningstar que has pegado (para los que no salen por ISIN). */
export async function linkMorningstarAction(id: string, link: string, name: string): Promise<ActionResult> {
  const { supabase } = await session();
  const code = morningstarIdFrom(z.string().max(500).parse(link));
  if (!code) {
    return { ok: false, message: "En ese enlace no hay un código de Morningstar (empieza por 0P o por F)." };
  }
  const cleanName = z.string().trim().max(200).parse(name) || null;
  try {
    if (!(await linkMorningstar(supabase, uuid.parse(id), code, cleanName))) {
      return { ok: false, message: `Morningstar no da valores recientes para ${code}.` };
    }
  } catch {
    return { ok: false, message: `No se pudieron leer los precios de ${code} en Morningstar.` };
  }
  refresh();
  return { ok: true };
}

export async function deleteFundAction(id: string): Promise<ActionResult> {
  const { supabase } = await session();
  const { error } = await supabase.from("funds").delete().eq("id", uuid.parse(id));
  if (error) return { ok: false, message: "No se pudo borrar el fondo." };
  refresh();
  return { ok: true };
}

/** Históricos en EUR para simular la cartera. */
export async function loadHistoriesAction(ids: string[]): Promise<Record<string, Point[]>> {
  const { supabase } = await session();
  return loadHistories(supabase, z.array(uuid).max(60).parse(ids));
}

// ---------------------------------------------------------------------------
// Carteras
// ---------------------------------------------------------------------------

const portfolioDraft = z.object({
  id: uuid.nullable(),
  name: z.string().trim().min(1, "Ponle un nombre").max(80),
  mode: z.enum(["unica", "dca"]),
  amountCents: z.number().int().min(0).max(100_000_000_000),
  monthlyCents: z.number().int().min(0).max(10_000_000_000),
  period: z.enum(FUND_PERIODS),
  items: z.array(z.object({ fundId: uuid, weightBp: z.number().int().min(0).max(10_000) })).max(60),
  benchmark: z
    .array(z.object({ fundId: uuid, weightBp: z.number().int().min(0).max(10_000) }))
    .max(20)
    .default([]),
});

export async function savePortfolioAction(draft: unknown): Promise<ActionResult & { id?: string }> {
  const { supabase } = await session();
  const parsed = portfolioDraft.safeParse(draft);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  const d = parsed.data;
  const values = {
    name: d.name,
    mode: d.mode,
    amount_cents: d.amountCents,
    monthly_cents: d.monthlyCents,
    period: d.period,
    benchmark: d.benchmark,
    updated_at: new Date().toISOString(),
  };
  const res = d.id
    ? await supabase.from("fund_portfolios").update(values).eq("id", d.id).select("id").single()
    : await supabase.from("fund_portfolios").insert(values).select("id").single();
  if (res.error || !res.data) {
    return {
      ok: false,
      message: res.error?.code === "23505" ? "Ya tienes una cartera con ese nombre." : "No se pudo guardar la cartera.",
    };
  }
  const id = res.data.id;
  await supabase.from("fund_portfolio_items").delete().eq("portfolio_id", id);
  if (d.items.length) {
    const { error } = await supabase
      .from("fund_portfolio_items")
      .insert(d.items.map((it, i) => ({ portfolio_id: id, fund_id: it.fundId, weight_bp: it.weightBp, position: i })));
    if (error) return { ok: false, message: "No se pudieron guardar los fondos de la cartera.", id };
  }
  refresh();
  return { ok: true, id, message: "Cartera guardada." };
}

export async function deletePortfolioAction(id: string): Promise<ActionResult> {
  const { supabase } = await session();
  const { error } = await supabase.from("fund_portfolios").delete().eq("id", uuid.parse(id));
  if (error) return { ok: false, message: "No se pudo borrar la cartera." };
  refresh();
  return { ok: true };
}

/**
 * Propone un benchmark para una cartera: el índice de cada fondo (MSCI World, Small Cap,
 * emergentes, deuda euro a 1-3 años…) con su peso. Los ETF de índice que falten se dan de alta.
 */
export async function proposeBenchmarkAction(
  items: unknown,
): Promise<ActionResult & { items?: { fund: CatalogFund; weightBp: number; label: string }[] }> {
  const { supabase } = await session();
  const list = z
    .array(z.object({ fundId: uuid, weightBp: z.number().int().min(0).max(10_000) }))
    .max(60)
    .parse(items);
  const [types, funds] = await Promise.all([
    loadTypes(supabase),
    loadCatalog(
      supabase,
      list.map((i) => i.fundId),
    ),
  ]);
  const byId = new Map(funds.map((f) => [f.id, f]));
  const proposal = proposeBenchmark(
    list.flatMap((i) => {
      const f = byId.get(i.fundId);
      if (!f) return [];
      return [
        {
          weightBp: i.weightBp,
          name: f.name,
          category: f.category,
          typeName: types.find((t) => t.id === f.typeId)?.name ?? "",
          subtypeName: types.find((t) => t.id === f.subtypeId)?.name ?? null,
        },
      ];
    }),
  );
  if (proposal.length === 0) return { ok: false, message: "Pon antes algún peso a los fondos de la cartera." };

  // ETF de índice: los que ya están en tu base y los que hay que dar de alta
  const isins = proposal.map((p) => BENCHMARK_PROXIES[p.key].isin);
  const { data: existing } = await supabase.from("funds").select("id, isin").in("isin", isins);
  const idByIsin = new Map((existing ?? []).map((f) => [f.isin, f.id]));
  const missing = proposal.map((p) => p.key).filter((k) => !idByIsin.has(BENCHMARK_PROXIES[k].isin));
  if (missing.length) {
    const rows = missing.flatMap((k: ProxyKey) => {
      const proxy = BENCHMARK_PROXIES[k];
      const guess = typeFromCategory(proxy.category, proxy.name, types);
      return guess
        ? [
            {
              isin: proxy.isin,
              name: proxy.name,
              category: proxy.category,
              type_id: guess.typeId,
              subtype_id: guess.subtypeId,
              note: `Índice de referencia (benchmark): ${proxy.label}.`,
            },
          ]
        : [];
    });
    const { data: inserted, error } = await supabase.from("funds").insert(rows).select("id, isin");
    if (error) return { ok: false, message: "No se pudieron añadir los índices de referencia." };
    for (const f of inserted ?? []) idByIsin.set(f.isin, f.id);
    await refreshFunds(supabase, { budgetMs: 30_000, ids: (inserted ?? []).map((f) => f.id) });
  }
  const proxies = await loadCatalog(supabase, [...idByIsin.values()]);
  const proxyById = new Map(proxies.map((f) => [f.isin, f]));
  refresh();
  return {
    ok: true,
    items: proposal.flatMap((p) => {
      const fund = proxyById.get(BENCHMARK_PROXIES[p.key].isin);
      return fund ? [{ fund, weightBp: p.weightBp, label: BENCHMARK_PROXIES[p.key].label }] : [];
    }),
  };
}

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

const pctField = z.preprocess(
  (v) => (typeof v === "string" ? (v.trim() === "" ? null : Number(v.replace(",", ".").replace("%", "").trim())) : v),
  z.number().min(-100).max(100).nullable(),
);

const typeForm = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(60),
  parentId: z.preprocess((v) => (v ? v : null), uuid.nullable()),
  expected: pctField,
  color: z.preprocess((v) => (v ? v : null), z.enum(TYPE_COLORS).nullable()),
});

export async function saveTypeAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { supabase } = await session();
  const parsed = typeForm.safeParse({
    name: form.get("name"),
    parentId: form.get("parentId"),
    expected: form.get("expected"),
    color: form.get("color"),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  const t = parsed.data;
  const id = form.get("id");
  const values = {
    name: t.name,
    expected_return: t.expected == null ? null : t.expected / 100,
    color: t.parentId ? null : t.color,
  };
  let error;
  if (typeof id === "string" && id) {
    ({ error } = await supabase.from("fund_types").update(values).eq("id", uuid.parse(id)));
  } else {
    const { count } = await supabase.from("fund_types").select("id", { count: "exact", head: true });
    ({ error } = await supabase
      .from("fund_types")
      .insert({ ...values, parent_id: t.parentId, position: (count ?? 0) + 1 }));
  }
  if (error) {
    return { ok: false, message: error.code === "23505" ? "Ya existe un tipo con ese nombre." : "No se pudo guardar." };
  }
  refresh();
  return { ok: true, message: "Guardado." };
}

/** Sube o baja un tipo (o subtipo) entre sus hermanos. */
export async function moveTypeAction(id: string, direction: "up" | "down"): Promise<void> {
  const { supabase } = await session();
  const { data: me } = await supabase.from("fund_types").select("id, parent_id").eq("id", uuid.parse(id)).single();
  if (!me) return;
  const siblings = me.parent_id
    ? await supabase.from("fund_types").select("id, position, name").eq("parent_id", me.parent_id)
    : await supabase.from("fund_types").select("id, position, name").is("parent_id", null);
  const list = (siblings.data ?? []).sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "es"));
  const i = list.findIndex((t) => t.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((t, k) => supabase.from("fund_types").update({ position: k }).eq("id", t.id)));
  refresh();
}

/** Borra un tipo. Sus fondos pasan a `moveTo` (obligatorio si tiene fondos). */
export async function deleteTypeAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { supabase } = await session();
  const id = uuid.parse(form.get("id"));
  const moveToRaw = form.get("moveTo");
  const moveTo = typeof moveToRaw === "string" && moveToRaw ? uuid.parse(moveToRaw) : null;
  const { data: me } = await supabase.from("fund_types").select("id, parent_id").eq("id", id).single();
  if (!me) return { ok: false, message: "Ese tipo ya no existe." };
  if (!me.parent_id) {
    const { count } = await supabase.from("funds").select("id", { count: "exact", head: true }).eq("type_id", id);
    if ((count ?? 0) > 0) {
      if (!moveTo || moveTo === id) return { ok: false, message: "Elige a qué tipo pasan sus fondos." };
      const { error } = await supabase.from("funds").update({ type_id: moveTo, subtype_id: null }).eq("type_id", id);
      if (error) return { ok: false, message: "No se pudieron mover sus fondos." };
    }
  }
  // Los subtipos se borran con el tipo; los fondos de un subtipo quedan «sin subtipo»
  const { error } = await supabase.from("fund_types").delete().eq("id", id);
  if (error) return { ok: false, message: "No se pudo borrar." };
  refresh();
  return { ok: true, message: "Borrado." };
}
