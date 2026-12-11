import type { Metadata } from "next";
import { FUND_BASE, FundList, fundRows, Stat, signTone } from "@/components/tasks/fund-views";
import { ReadBar } from "@/components/tasks/read-state";
import { Tile } from "@/components/ui";
import { average, formatPct, FUND_SLUG, sinceBuy, upside } from "@/lib/tasks/fund";
import { getTask } from "@/lib/tasks/server";

export const metadata: Metadata = { title: "Cartera · Fondo value" };

export default async function FundPortfolioPage({ searchParams }: { searchParams: Promise<{ sinver?: string }> }) {
  const onlyUnread = (await searchParams).sinver === "1";
  const task = await getTask(FUND_SLUG);
  const all = fundRows((task?.items ?? []).filter((i) => !i.removedAt)).filter((r) => r.p.state === "cartera");
  const unread = all.filter((r) => r.item.status === "new").length;
  const rows = onlyUnread ? all.filter((r) => r.item.status === "new") : all;
  // Más peso primero; a igualdad, más recorrido
  rows.sort((a, b) => (b.p.weight ?? 0) - (a.p.weight ?? 0) || (upside(b.p) ?? 0) - (upside(a.p) ?? 0));
  // El resumen es de toda la cartera, aunque se filtre por «sin leer»
  const ret = average(all.map((r) => sinceBuy(r.p)));
  const up = average(all.map((r) => upside(r.p)));
  const ev = average(all.map((r) => r.p.ev));
  const invested = all.reduce((s, r) => s + (r.p.weight ?? 0), 0);
  const now = Date.now();
  return (
    <>
      {all.length > 0 && (
        <Tile>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Empresas" value={String(all.length)} big hint={`${formatPct(invested, false)} invertido`} />
            <Stat label="Rentabilidad media" value={formatPct(ret)} tone={signTone(ret)} big hint="desde la compra" />
            <Stat label="Revalorización media" value={formatPct(up)} tone={signTone(up)} big hint="hasta la salida" />
            <Stat label="EV medio" value={formatPct(ev)} big hint="valor esperado a 12-24 meses" />
          </dl>
        </Tile>
      )}
      <ReadBar
        count={unread}
        active={onlyUnread}
        base={FUND_BASE}
        slug={FUND_SLUG}
        taskUnread={(task?.items ?? []).filter((i) => i.status === "new").length}
      />
      <FundList rows={rows} kind="cartera" now={now} />
    </>
  );
}
