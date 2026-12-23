import type { Metadata } from "next";
import { CalculatorModeSwitch } from "@/components/nutrition/calculator-mode";
import { FreeCalculator } from "@/components/nutrition/free-calculator";
import { PortionCalculator } from "@/components/nutrition/portion-calculator";
import { EmptyState, Tile } from "@/components/ui";
import { dayKey } from "@/lib/datetime";
import { getActivePlan, getDay, getFoods } from "@/lib/nutrition/server";

export const metadata: Metadata = { title: "Calculadora · Nutrición" };

// Estados del checklist del día que cuentan como comida ya hecha
const EATEN = new Set(["done", "less", "more", "cheat"]);

export default async function CalculatorPage({ searchParams }: { searchParams: Promise<{ modo?: string }> }) {
  const { modo } = await searchParams;
  const mode = modo === "libre" ? "libre" : "grupo";
  const [plan, foods, day] = await Promise.all([
    getActivePlan(),
    getFoods(),
    mode === "libre" ? getDay(dayKey(new Date())) : null,
  ]);
  if (!plan) {
    return (
      <Tile>
        <EmptyState>Crea primero tu plan en la pestaña Plan.</EmptyState>
      </Tile>
    );
  }
  const doneMealIds = day ? [...day.checks].filter(([, c]) => EATEN.has(c.status)).map(([id]) => id) : [];
  return (
    <>
      <CalculatorModeSwitch mode={mode} />
      {mode === "libre" ? (
        <FreeCalculator meals={plan.meals} foodList={foods} doneMealIds={doneMealIds} />
      ) : (
        <PortionCalculator meals={plan.meals} foodList={foods} />
      )}
    </>
  );
}
