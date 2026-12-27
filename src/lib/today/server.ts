import "server-only";
import { dayKey } from "@/lib/datetime";
import { createClient } from "@/lib/supabase/server";
import { buildWeave, lastDays } from "./weave";

/** Días con movimientos, operaciones, comidas marcadas y resultados nuevos de las tareas. */
export async function getWeave(today: string) {
  const from = lastDays(today)[0]!;
  const supabase = await createClient();
  const [moves, operations, meals, items, listings] = await Promise.all([
    supabase.from("transactions").select("booked_on").gte("booked_on", from).lte("booked_on", today),
    supabase.from("investment_operations").select("trade_date").gte("trade_date", from).lte("trade_date", today),
    supabase.from("nutrition_meal_checks").select("day").gte("day", from).lte("day", today),
    supabase.from("task_items").select("first_seen_at").gte("first_seen_at", from),
    supabase.from("property_listings").select("first_seen_at").gte("first_seen_at", from),
  ]);
  const found = [...(items.data ?? []), ...(listings.data ?? [])];
  return buildWeave(today, [
    {
      label: "Finanzas",
      href: "/finanzas/gastos",
      color: "bg-finance",
      active: (moves.data ?? []).map((r) => r.booked_on),
    },
    {
      label: "Inversiones",
      href: "/inversiones/posiciones",
      color: "bg-extra",
      active: (operations.data ?? []).map((r) => r.trade_date),
    },
    { label: "Nutrición", href: "/nutricion", color: "bg-nutrition", active: (meals.data ?? []).map((r) => r.day) },
    {
      label: "Tareas",
      href: "/tareas",
      color: "bg-content",
      active: found.map((r) => dayKey(new Date(r.first_seen_at))),
    },
  ]);
}
