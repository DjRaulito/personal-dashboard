import { CalendarEvents } from "@/components/calendar-events";
import { PageShell } from "@/components/page-header";
import { TodayView, type TodayRow } from "@/components/today-view";
import { daysFromToday } from "@/lib/calendar/range";
import { getCalendarEvents } from "@/lib/calendar/server";
import { dayKey, formatLongDate } from "@/lib/datetime";
import { salaryFor, sumByMonth } from "@/lib/finance/income";
import { formatCents } from "@/lib/finance/money";
import { financePeriods } from "@/lib/finance/periods";
import { getUpcomingPayments } from "@/lib/finance/planning-server";
import { getAccounts, getIncomeData } from "@/lib/finance/server";
import { getPortfolio } from "@/lib/investments/server";
import { getActivePlan, getDay } from "@/lib/nutrition/server";
import { createClient } from "@/lib/supabase/server";
import { getTasks } from "@/lib/tasks/server";
import { getWeave } from "@/lib/today/server";
import { trendClass } from "@/lib/trend";

const pct = (v: number | null) =>
  v == null ? "—" : `${v >= 0 ? "+" : ""}${(v * 100).toLocaleString("es-ES", { maximumFractionDigits: 1 })}\u00a0%`;

const STALE_MS = 3 * 86_400_000;

const shortDay = (day: string) =>
  new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );

const shortWhen = (iso: string) =>
  new Intl.DateTimeFormat("es-ES", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
  }).format(new Date(iso));

// Portada: de un vistazo lo de hoy (agenda, dinero, comidas y tareas) y la actividad reciente
export default async function Home() {
  const now = new Date();
  const range = daysFromToday(now, 2);
  const supabase = await createClient();
  const p = financePeriods(now);
  const today = dayKey(now);
  const [
    { data: profile },
    agenda,
    accounts,
    { data: cashflow },
    portfolio,
    payments,
    plan,
    nutritionDay,
    tasks,
    income,
    weave,
  ] = await Promise.all([
    supabase.from("profiles").select("display_name").maybeSingle(),
    getCalendarEvents(range),
    getAccounts(),
    supabase.rpc("monthly_cashflow", { p_from: p.monthStart, p_to: p.nextMonthStart }),
    getPortfolio(),
    getUpcomingPayments(today, 14),
    getActivePlan(),
    getDay(today),
    getTasks(),
    getIncomeData(p.monthStart),
    getWeave(today),
  ]);
  const activeTasks = tasks.filter((t) => !t.archived);
  const mealsOnPlan = plan ? plan.meals.filter((m) => nutritionDay.checks.get(m.id)?.status === "done").length : 0;
  const mealsMarked = plan ? plan.meals.filter((m) => nutritionDay.checks.has(m.id)).length : 0;
  const portfolioValue = [...portfolio.positions.values()].reduce((s, x) => s + x.valueEur, 0);
  const hasAccounts = accounts.length > 0 || portfolio.operations.length > 0;
  const hasPortfolio = portfolio.operations.length > 0;
  const netWorth = accounts.reduce((sum, a) => sum + a.balance_cents, 0) + Math.round(portfolioValue * 100);
  const expense = cashflow?.[0]?.expense_cents ?? 0;
  const salary = salaryFor(p.monthKey, sumByMonth(income.salary), income.fallbackSalaryCents, p.monthKey);
  const left = salary.cents - expense;
  const ret = (period: string) => portfolio.returns.find((r) => r.period === period);
  const day = ret("1D");
  const ytd = ret("YTD");
  const firstName = profile?.display_name?.split(" ")[0];

  // Lo que pide algo de ti: tareas con novedades, que fallaron o que llevan días sin correr, y las comidas
  const waiting: TodayRow[] = activeTasks.flatMap((t): TodayRow[] => {
    const base = { key: t.id, label: t.name, href: `/tareas/${t.slug}` };
    const unread = t.newItems > 0 ? `${t.newItems} sin leer` : undefined;
    if (t.lastRun && !t.lastRun.ok)
      return [{ ...base, attention: true, hint: `Falló el ${shortWhen(t.lastRun.ranAt)}`, value: unread }];
    if (t.lastRun && now.getTime() - Date.parse(t.lastRun.ranAt) > STALE_MS)
      return [{ ...base, attention: true, hint: "Sin ejecutar desde hace más de 3 días", value: unread }];
    return unread ? [{ ...base, hint: t.lastRun ? shortWhen(t.lastRun.ranAt) : undefined, value: unread }] : [];
  });
  if (plan && mealsMarked < plan.meals.length)
    waiting.push({
      key: "comidas",
      label: "Comidas de hoy",
      hint: "Marca cómo vas con el plan",
      value: `${plan.meals.length - mealsMarked} sin marcar`,
      href: "/nutricion",
    });

  const going: TodayRow[] = [
    {
      key: "patrimonio",
      label: "Patrimonio",
      value: hasAccounts ? formatCents(netWorth) : "—",
      hint: hasAccounts ? "Cuentas e inversiones" : "Crea tus cuentas",
      href: "/finanzas",
    },
    {
      key: "inversiones",
      label: "Inversiones",
      hint: hasPortfolio ? `${pct(ytd?.returnPct ?? null)} en el año` : "Importa tu cartera",
      value: hasPortfolio ? formatCents(Math.round((day?.pnlEur ?? 0) * 100), "EUR", { signed: true }) : "—",
      tone: hasPortfolio ? trendClass(day?.pnlEur) : undefined,
      note: hasPortfolio ? "hoy" : undefined,
      href: "/inversiones",
    },
    salary.cents > 0
      ? {
          key: "mes",
          label: "Te queda este mes",
          hint: `Gastado ${formatCents(expense)} de ${formatCents(salary.cents)}`,
          value: formatCents(left, "EUR", { signed: left < 0 }),
          tone: left < 0 ? "text-expense" : undefined,
          href: "/finanzas/gastos",
        }
      : {
          key: "mes",
          label: "Gastado este mes",
          hint: "Apunta tu salario en Ajustes",
          value: formatCents(expense),
          href: "/finanzas/gastos",
        },
    plan
      ? {
          key: "nutricion",
          label: "Nutrición de hoy",
          hint: mealsMarked ? `${mealsOnPlan} según el plan` : "Aún sin marcar",
          value: `${mealsMarked} de ${plan.meals.length} comidas`,
          href: "/nutricion",
        }
      : { key: "nutricion", label: "Nutrición", hint: "Configura tu plan nutricional", href: "/nutricion" },
  ];

  return (
    <PageShell>
      <TodayView
        title={firstName ? `Hola, ${firstName}` : "Hola"}
        date={formatLongDate(now)}
        waiting={waiting}
        agenda={
          <CalendarEvents result={agenda} range={range} emptyText="Hoy y mañana tienes la agenda libre." compact />
        }
        going={going}
        payments={{
          rows: payments.upcoming.slice(0, 4).map(({ item, date }) => ({
            key: `${item.id}-${date}`,
            label: item.name,
            hint: shortDay(date),
            value: formatCents(item.amount_cents),
            href: "/finanzas/analisis",
          })),
          empty: payments.count ? "Nada en las próximas dos semanas." : "Añade tus pagos recurrentes en Análisis.",
        }}
        weave={weave}
      />
    </PageShell>
  );
}
