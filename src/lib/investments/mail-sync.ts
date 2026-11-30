import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMessage, searchMessageIds } from "@/lib/google/gmail";
import type { Database } from "@/lib/supabase/database.types";
import { parseMyInvestorMail, splitNew, type KnownOperation, type MailOperation } from "./myinvestor-mail";

/** Etiqueta de Gmail donde están los correos de MyInvestor. */
export const MYINVESTOR_LABEL = "MYINVESTOR";

const EXTERNAL_PREFIX = "gmail:";
/** Margen hacia atrás desde la última operación de MyInvestor que ya está en la cartera. */
const LOOKBACK_DAYS = 45;

export interface MailSyncResult {
  added: MailOperation[];
  alreadyThere: number;
  unreadable: string[];
  since: string;
}

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Lee los correos de MyInvestor recientes y guarda las compras y ventas que faltan en la cartera. */
export async function syncMyInvestorMail(supabase: SupabaseClient<Database>, token: string): Promise<MailSyncResult> {
  // Desde dónde mirar: la última operación de MyInvestor menos un margen (o un año, si no hay ninguna)
  const { data: last } = await supabase
    .from("investment_operations")
    .select("trade_date, assets!inner(broker)")
    .eq("assets.broker", "myinvestor")
    .in("type", ["buy", "sell"])
    .order("trade_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  const from = last
    ? new Date(Date.parse(last.trade_date) - LOOKBACK_DAYS * 86_400_000)
    : new Date(Date.now() - 365 * 86_400_000);
  const since = day(from);

  const ids = await searchMessageIds(token, `label:${MYINVESTOR_LABEL} after:${since.replace(/-/g, "/")}`);

  // Correos ya guardados antes desde aquí
  const { data: done } = await supabase
    .from("investment_operations")
    .select("external_id")
    .like("external_id", `${EXTERNAL_PREFIX}%`);
  const seen = new Set((done ?? []).map((d) => d.external_id));
  const pending = ids.filter((id) => !seen.has(EXTERNAL_PREFIX + id));

  const ops: MailOperation[] = [];
  const unreadable: string[] = [];
  for (let i = 0; i < pending.length; i += 6) {
    const batch = await Promise.all(pending.slice(i, i + 6).map((id) => getMessage(token, id)));
    for (const m of batch) {
      const r = parseMyInvestorMail(m.id, m.subject, m.body);
      if (r.status === "ok") ops.push(r.op);
      else if (r.status === "error") unreadable.push(`${m.subject.slice(0, 80)} (${r.reason})`);
    }
  }
  if (!ops.length) return { added: [], alreadyThere: 0, unreadable, since };

  // Operaciones que ya hay en la cartera (de cualquier origen) alrededor de esas fechas
  const minDate = ops.reduce((m, o) => (o.date < m ? o.date : m), ops[0].date);
  const { data: known } = await supabase
    .from("investment_operations")
    .select("id, type, trade_date, quantity, assets!inner(isin)")
    .in("type", ["buy", "sell"])
    .gte("trade_date", day(new Date(Date.parse(minDate) - 10 * 86_400_000)));
  const knownOps: KnownOperation[] = (known ?? []).map((k) => ({
    id: k.id,
    isin: (k.assets as { isin: string | null } | null)?.isin ?? null,
    type: k.type,
    date: k.trade_date,
    quantity: Number(k.quantity),
  }));
  ops.sort((a, b) => a.date.localeCompare(b.date));
  const { fresh, existing } = splitNew(ops, knownOps);
  if (!fresh.length) return { added: [], alreadyThere: existing.length, unreadable, since };

  // Activos: por ISIN; los que no existen se crean (el precio se resuelve solo por ISIN)
  const isins = [...new Set(fresh.map((o) => o.isin))];
  const { data: assets } = await supabase.from("assets").select("id, isin").in("isin", isins);
  const idByIsin = new Map((assets ?? []).map((a) => [a.isin!, a.id]));
  const missing = isins.filter((isin) => !idByIsin.has(isin));
  if (missing.length) {
    const rows = missing.map((isin) => {
      const o = fresh.find((f) => f.isin === isin)!;
      return {
        name: o.name,
        isin,
        market: o.market,
        kind: o.kind,
        currency: o.currency,
        broker: "myinvestor",
        price_source: "yahoo",
      };
    });
    const { data: created, error } = await supabase.from("assets").insert(rows).select("id, isin");
    if (error) throw new Error(`No se pudieron crear los activos: ${error.message}`);
    for (const a of created ?? []) idByIsin.set(a.isin!, a.id);
  }

  const rows = fresh.map((o) => {
    const sign = o.type === "buy" ? 1 : -1;
    return {
      asset_id: idByIsin.get(o.isin)!,
      type: o.type,
      trade_date: o.date,
      quantity: o.quantity,
      price: o.price,
      // Efectivo neto en euros (con comisiones) si el correo lo da; si no, el bruto en su moneda
      cash_eur_cents: o.netEur != null ? Math.round(o.netEur * 100) * sign : null,
      gross_local: o.netEur != null && o.currency === "EUR" ? null : o.grossLocal * sign,
      source: "myinvestor",
      external_id: EXTERNAL_PREFIX + o.messageId,
      notes: o.transfer ? "Traspaso (correo de MyInvestor)" : "Correo de MyInvestor",
    };
  });
  const { data: inserted, error } = await supabase
    .from("investment_operations")
    .upsert(rows, { onConflict: "user_id,external_id", ignoreDuplicates: true })
    .select("external_id");
  if (error) throw new Error(`No se pudieron guardar las operaciones: ${error.message}`);
  const saved = new Set((inserted ?? []).map((r) => r.external_id));
  return {
    added: fresh.filter((o) => saved.has(EXTERNAL_PREFIX + o.messageId)),
    alreadyThere: existing.length,
    unreadable,
    since,
  };
}
