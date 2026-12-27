import type { Metadata } from "next";
import Link from "next/link";
import { trendClass } from "@/lib/trend";
import { Board, Row, Rows, Scoreboard } from "@/components/scoreboard";
import { NetWorthChart } from "@/components/finance/charts";
import { ManualBalanceForm } from "@/components/finance/manual-balance-form";
import { AllocationBar } from "@/components/investments/charts";
import { PriceRefresher } from "@/components/investments/price-refresher";
import { buttonClass, EmptyState, Tile, TileTitle } from "@/components/ui";
import { ACCOUNT_TYPE_LABELS } from "@/lib/finance/accounts";
import { formatCents } from "@/lib/finance/money";
import { freshness } from "@/lib/finance/freshness";
import { saveSnapshot } from "@/lib/finance/net-worth";
import { financePeriods, monthsBetween } from "@/lib/finance/periods";
import { getAccounts } from "@/lib/finance/server";
import { getPortfolio } from "@/lib/investments/server";
import { monthEndValues, positionRows } from "@/lib/investments/view";
import { createClient } from "@/lib/supabase/server";
import { clsx } from "clsx";

export const metadata: Metadata = { title: "Patrimonio · Finanzas" };

export default async function NetWorthPage({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const daily = (await searchParams).vista === "dias";
  const p = financePeriods(new Date(), 24);
  const supabase = await createClient();
  const [accounts, pf, accountHistory, snapshots, lastMoves] = await Promise.all([
    getAccounts(),
    getPortfolio(),
    supabase.rpc("net_worth_by_month", { p_from: p.windowStart, p_to: p.monthStart }),
    supabase.from("net_worth_snapshots").select("day, total_cents").order("day", { ascending: false }).limit(120),
    supabase.rpc("account_last_movements"),
  ]);

  if (accounts.length === 0 && pf.operations.length === 0) {
    return (
      <Tile>
        <EmptyState>Crea tus cuentas e importa tu cartera para ver tu patrimonio.</EmptyState>
        <div className="flex justify-center gap-2">
          <Link href="/ajustes/finanzas/cuentas" className={buttonClass.secondary}>
            Crear cuentas
          </Link>
          <Link href="/inversiones/importar" className={buttonClass.primary}>
            Importar cartera
          </Link>
        </div>
      </Tile>
    );
  }

  const cash = accounts.reduce((s, a) => s + a.balance_cents, 0);
  const betting = accounts.filter((a) => a.type === "betting").reduce((s, a) => s + a.balance_cents, 0);
  const rows = positionRows(pf.input, pf.positions, pf.assets);
  const invested = Math.round(rows.reduce((s, r) => s + r.valueEur, 0) * 100);
  const total = cash + invested;
  // Foto de hoy (la tarea diaria también la guarda aunque no abras la app)
  await saveSnapshot(supabase, { cashCents: cash, investmentsCents: invested, totalCents: total }, pf.today);
  const days = [...(snapshots.data ?? [])].reverse().map((r) => ({ month: r.day, cents: r.total_cents ?? 0 }));
  if (days.at(-1)?.month !== pf.today) days.push({ month: pf.today, cents: total });

  // De cuándo son los datos de cada fuente
  const lastMove = new Map((lastMoves.data ?? []).map((r) => [r.account_id, r.last_booked_on]));
  const prices = freshness(pf.lastPriceDate, pf.today);
  const activeAccounts = accounts.filter((a) => !a.archived);
  // Las casas de apuestas no tienen movimientos propios: cuenta la fecha del saldo apuntado (aviso a los 30 días)
  const staleAccounts = activeAccounts
    .map((a) => ({
      a,
      f:
        a.type === "betting"
          ? freshness(a.manual_balance_on ?? null, pf.today, 30)
          : freshness(lastMove.get(a.id) ?? null, pf.today),
    }))
    .filter((x) => x.f.stale);

  // Evolución: saldo de cuentas al cierre de mes + valor de la cartera ese día
  const accountsByMonth = new Map((accountHistory.data ?? []).map((r) => [r.month, r.net_worth_cents]));
  const portfolioByMonth = monthEndValues(pf.series);
  const firstMonth = [
    pf.series[0]?.date.slice(0, 7),
    accountHistory.data?.find((r) => r.net_worth_cents !== 0)?.month.slice(0, 7),
  ]
    .filter(Boolean)
    .sort()[0];
  const months = monthsBetween(p.windowStart, p.monthStart).filter((m) => !firstMonth || m.slice(0, 7) >= firstMonth);
  const history = [
    ...months.map((m) => ({
      month: m,
      cents: (accountsByMonth.get(m) ?? 0) + Math.round((portfolioByMonth.get(m) ?? 0) * 100),
    })),
    { month: p.monthStart, cents: total },
  ];
  const prevMonth = history.at(-2)?.cents;

  const byKind = (kind: string) =>
    Math.round(rows.filter((r) => r.kind === kind).reduce((s, r) => s + r.valueEur, 0) * 100) / 100;

  return (
    <>
      {((pf.operations.length > 0 && prices.stale) || staleAccounts.length > 0) && (
        <section
          aria-label="Datos viejos"
          className="border-attention rounded-inner flex flex-col gap-2 border p-(--pad)"
        >
          <p className="text-attention text-sm font-semibold">! Hay cifras con datos de hace más de 3 días</p>
          {pf.operations.length > 0 && prices.stale && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="min-w-0 flex-1">Precios de las inversiones: {prices.label}.</span>
              <PriceRefresher stale={false} auto={false} />
            </div>
          )}
          {staleAccounts.map(({ a, f }) => (
            <div key={a.id} className="flex flex-wrap items-center gap-3 text-sm">
              <span className="min-w-0 flex-1">
                {a.type === "betting"
                  ? `${a.name}: saldo ${f.label === "sin datos" ? "sin apuntar todavía" : f.label}.`
                  : `${a.name}: último movimiento ${f.label === "sin datos" ? "— ninguno todavía" : f.label}.`}
              </span>
              {a.type === "betting" ? (
                <ManualBalanceForm accountId={a.id} label={a.name} />
              ) : (
                <Link href="/finanzas/gastos" className={buttonClass.secondary}>
                  Sincronizar extractos
                </Link>
              )}
            </div>
          ))}
        </section>
      )}
      <Board
        aside={
          <Scoreboard
            label="Patrimonio total"
            value={formatCents(total)}
            note={
              prevMonth != null && (
                <span className={clsx("font-semibold", trendClass(total - prevMonth))}>
                  {formatCents(total - prevMonth, "EUR", { signed: true })} desde el cierre del mes pasado
                </span>
              )
            }
          >
            <Rows className="border-border mt-3 border-t" label="De qué se compone">
              <Row
                href="/inversiones"
                label="Inversiones"
                hint={`${rows.length} posiciones`}
                value={formatCents(invested)}
                note={
                  <span className={clsx(prices.stale && "text-attention")}>
                    {prices.stale ? "! " : ""}Precios {prices.label}
                  </span>
                }
              />
              <Row
                href="/ajustes/finanzas/cuentas"
                label="Liquidez"
                hint={`${activeAccounts.length} cuentas`}
                value={formatCents(cash)}
                note={
                  <span className={clsx(staleAccounts.length > 0 && "text-attention")}>
                    {staleAccounts.length ? `! ${staleAccounts.length} sin movimientos` : "Al día"}
                  </span>
                }
              />
            </Rows>
          </Scoreboard>
        }
      >
        <Tile>
          <div className="flex flex-wrap items-center gap-3">
            <TileTitle>Evolución del patrimonio</TileTitle>
            <nav aria-label="Vista" className="bg-surface-2 rounded-inner ml-auto flex p-1">
              {[
                ["Meses", "/finanzas", !daily],
                ["Días", "/finanzas?vista=dias", daily],
              ].map(([label, href, active]) => (
                <Link
                  key={String(label)}
                  href={String(href)}
                  scroll={false}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "inline-flex items-center rounded-[9px] px-3 py-1 text-xs font-medium pointer-coarse:min-h-10",
                    active ? "bg-selected text-on-selected" : "text-muted hover:text-text",
                  )}
                >
                  {label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="mt-5">
            {daily ? (
              days.length > 1 ? (
                <NetWorthChart data={days} currency="EUR" daily />
              ) : (
                <EmptyState>Cada día se guarda una foto del patrimonio: mañana verás el primer tramo.</EmptyState>
              )
            ) : history.length > 1 ? (
              <NetWorthChart data={history} currency="EUR" />
            ) : (
              <EmptyState>La evolución aparecerá cuando haya más de un mes de datos.</EmptyState>
            )}
          </div>
        </Tile>
        <Tile>
          <TileTitle>Reparto</TileTitle>
          <div className="mt-4">
            <AllocationBar
              parts={[
                { label: "Liquidez", value: (cash - betting) / 100, className: "bg-content" },
                { label: "Casas de apuestas", value: betting / 100, className: "bg-expense" },
                { label: "Fondos", value: byKind("fund") + byKind("etf"), className: "bg-finance" },
                { label: "Acciones", value: byKind("stock"), className: "bg-nutrition" },
                { label: "Planes y otros", value: byKind("pension") + byKind("other"), className: "bg-attention" },
              ]}
            />
          </div>
          <Rows className="border-border mt-5 border-t" label="Cuentas">
            {activeAccounts.map((a) => (
              <Row
                key={a.id}
                label={a.name}
                hint={
                  ACCOUNT_TYPE_LABELS[a.type] +
                  (a.type === "betting"
                    ? ` · saldo ${freshness(a.manual_balance_on ?? null, pf.today, 30).label.replace("sin datos", "sin apuntar")}`
                    : "")
                }
                value={formatCents(a.balance_cents, a.currency)}
              />
            ))}
          </Rows>
        </Tile>
      </Board>
    </>
  );
}
