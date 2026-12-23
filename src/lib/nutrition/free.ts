// Calculadora libre: juntar en una comida las raciones que quedan de otras.
// Cada comida del plan aporta sus macros (suma de las raciones de sus grupos, sin verdura).
// Por comida y macro se marca si esa parte se junta ahora (entera o media), si ya se comió
// o si queda pendiente. El objetivo es la suma de lo que se junta; lo que se come lo va cubriendo.

import { groupPortionTotals, macroIn, roundGrams, roundUnits, totalsOf, type Food, type PlanGroup } from "./portions";

export const FREE_MACROS = ["protein_g", "carbs_g", "fat_g"] as const;
export type FreeMacro = (typeof FREE_MACROS)[number];

export const FREE_MACRO_LABELS: Record<FreeMacro, string> = {
  protein_g: "Proteína",
  carbs_g: "Carbos",
  fat_g: "Grasa",
};
export const FREE_MACRO_SHORT: Record<FreeMacro, string> = { protein_g: "P", carbs_g: "C", fat_g: "G" };

/** Estado de una comida para un macro: pendiente, la juntas entera, media ración o ya comida. */
export type CellState = "pending" | "join" | "half" | "done";
const CYCLE: CellState[] = ["pending", "join", "half", "done"];
export const nextCellState = (s: CellState): CellState => CYCLE[(CYCLE.indexOf(s) + 1) % CYCLE.length];
const SHARE: Record<CellState, number> = { pending: 0, join: 1, half: 0.5, done: 0 };

export const CELL_LABELS: Record<CellState, string> = {
  pending: "pendiente",
  join: "la juntas",
  half: "media ración",
  done: "ya comida",
};

/** Por debajo de esto una comida no aporta ese macro y no se puede marcar. */
const MIN_GRAMS = 1;

export interface FreeMeal {
  id: string;
  name: string;
  groups: PlanGroup[];
}

export interface MealMacros {
  id: string;
  name: string;
  totals: Record<FreeMacro, number>;
  kcal: number;
}

/** Macros de una comida entera del plan (mediana de las opciones de cada grupo, sin verdura). */
export function mealMacros(meals: FreeMeal[], foods: Map<string, Food>): MealMacros[] {
  return meals.map((m) => {
    const t = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
    for (const g of m.groups) {
      if (g.kind === "veg" || g.options.length === 0) continue;
      const p = groupPortionTotals(g, foods);
      t.kcal += p.kcal;
      t.protein_g += p.protein_g;
      t.carbs_g += p.carbs_g;
      t.fat_g += p.fat_g;
    }
    return {
      id: m.id,
      name: m.name,
      kcal: t.kcal,
      totals: { protein_g: t.protein_g, carbs_g: t.carbs_g, fat_g: t.fat_g },
    };
  });
}

export const hasMacro = (meal: MealMacros, macro: FreeMacro) => meal.totals[macro] >= MIN_GRAMS;

export type Cells = Record<string, Record<FreeMacro, CellState>>;

/** Punto de partida: las comidas ya hechas hoy salen como comidas; el resto, pendientes. */
export function initialCells(meals: MealMacros[], doneIds: Iterable<string>): Cells {
  const done = new Set(doneIds);
  return Object.fromEntries(
    meals.map((m) => {
      const s: CellState = done.has(m.id) ? "done" : "pending";
      return [m.id, { protein_g: s, carbs_g: s, fat_g: s }];
    }),
  );
}

export interface Origin {
  mealId: string;
  name: string;
  /** 1 entera, 0,5 media. */
  share: number;
  grams: number;
}

export interface MacroProgress {
  macro: FreeMacro;
  target: number;
  eaten: number;
  /** Lo que falta (0 si se ha llegado o pasado). */
  remaining: number;
  /** Lo que se ha pasado (0 si no). */
  over: number;
  origins: Origin[];
}

/** Objetivo de cada macro (de qué comidas sale) y cuánto cubre lo que se va a comer. */
export function freeProgress(
  meals: MealMacros[],
  cells: Cells,
  entries: { food_id: string; grams: number }[],
  foods: Map<string, Food>,
): { macros: MacroProgress[]; targetKcal: number; eatenKcal: number } {
  const eaten = totalsOf(entries, foods);
  const macros = FREE_MACROS.map((macro) => {
    const origins: Origin[] = [];
    for (const m of meals) {
      const share = hasMacro(m, macro) ? SHARE[cells[m.id]?.[macro] ?? "pending"] : 0;
      if (share > 0) origins.push({ mealId: m.id, name: m.name, share, grams: m.totals[macro] * share });
    }
    const target = origins.reduce((s, o) => s + o.grams, 0);
    const got = eaten[macro];
    return {
      macro,
      target,
      eaten: got,
      remaining: Math.max(0, target - got),
      over: target > 0 ? Math.max(0, got - target) : 0,
      origins,
    };
  });
  const kcalOf = (p: number, c: number, f: number) => p * 4 + c * 4 + f * 9;
  const [p, c, f] = macros;
  return { macros, targetKcal: kcalOf(p.target, c.target, f.target), eatenKcal: eaten.kcal };
}

/** Macro con el que cuadra cada tipo de grupo en la calculadora libre. */
const KIND_MACRO: Partial<Record<PlanGroup["kind"], FreeMacro>> = {
  protein: "protein_g",
  carbs: "carbs_g",
  fruit: "carbs_g",
  fat: "fat_g",
};

/** Alimentos del plan, primero los de las comidas que se juntan, sin repetir. */
export function planFoods(meals: FreeMeal[], cells: Cells, foods: Map<string, Food>): Food[] {
  const joined = (m: FreeMeal) => FREE_MACROS.some((k) => SHARE[cells[m.id]?.[k] ?? "pending"] > 0);
  const ordered = [...meals.filter(joined), ...meals.filter((m) => !joined(m))];
  const seen = new Set<string>();
  const out: Food[] = [];
  for (const m of ordered)
    for (const g of m.groups) {
      if (g.kind === "veg") continue;
      for (const o of g.options) {
        const f = foods.get(o.food_id);
        if (f && !seen.has(f.id)) {
          seen.add(f.id);
          out.push(f);
        }
      }
    }
  return out;
}

export interface Closer {
  macro: FreeMacro;
  food: Food;
  grams: number;
  /** Lo mismo en unidades, si el alimento se cuenta por unidades (1,5 huevos). */
  units: number | null;
}

/** Gramos de un alimento para cubrir una cantidad de un macro. */
export function gramsFor(food: Food, macro: FreeMacro, amount: number): number {
  const per = macroIn(food, 100, macro);
  return per > 0 ? roundGrams((amount / per) * 100) : 0;
}

/**
 * Con qué cerrar lo que falta: por cada macro pendiente, hasta `perMacro` alimentos del plan
 * de los grupos de ese macro (los de las comidas que se juntan primero).
 */
export function closers(
  progress: MacroProgress[],
  meals: FreeMeal[],
  cells: Cells,
  foods: Map<string, Food>,
  perMacro = 2,
): Closer[] {
  const joined = (m: FreeMeal) => FREE_MACROS.some((k) => SHARE[cells[m.id]?.[k] ?? "pending"] > 0);
  const ordered = [...meals.filter(joined), ...meals.filter((m) => !joined(m))];
  const out: Closer[] = [];
  for (const p of progress) {
    if (p.remaining < MIN_GRAMS) continue;
    const seen = new Set<string>();
    for (const m of ordered)
      for (const g of m.groups) {
        if (KIND_MACRO[g.kind] !== p.macro) continue;
        for (const o of g.options) {
          const food = foods.get(o.food_id);
          if (!food || seen.has(food.id) || seen.size >= perMacro) continue;
          const grams = gramsFor(food, p.macro, p.remaining);
          if (grams <= 0) continue;
          seen.add(food.id);
          const units = food.unit_grams ? roundUnits(grams / food.unit_grams) : null;
          out.push({ macro: p.macro, food, grams, units: units && units > 0 ? units : null });
        }
      }
  }
  return out;
}
