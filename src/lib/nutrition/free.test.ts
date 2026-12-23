import { describe, expect, it } from "vitest";
import {
  closers,
  freeProgress,
  gramsFor,
  initialCells,
  mealMacros,
  nextCellState,
  planFoods,
  type FreeMeal,
} from "./free";
import type { Food } from "./portions";

const food = (id: string, kcal: number, p: number, c: number, f: number, unit?: [string, number]): Food => ({
  id,
  name: id,
  kcal,
  protein_g: p,
  carbs_g: c,
  fat_g: f,
  unit_label: unit?.[0] ?? null,
  unit_grams: unit?.[1] ?? null,
});

const foods = new Map(
  [
    food("pollo", 110, 23, 0, 1.5),
    food("arroz", 355, 7, 78, 0.9),
    food("aceite", 900, 0, 0, 100),
    food("huevo", 143, 12.6, 0.7, 9.5, ["huevo", 60]),
    food("tomate", 20, 1, 4, 0),
  ].map((f) => [f.id, f]),
);

const meals: FreeMeal[] = [
  {
    id: "desayuno",
    name: "Desayuno",
    groups: [
      {
        id: "d-p",
        name: "Proteína",
        kind: "protein",
        options: [{ id: "o1", food_id: "huevo", amount: 2, unit: "ud" }],
      },
    ],
  },
  {
    id: "cena",
    name: "Cena",
    groups: [
      {
        id: "c-p",
        name: "Proteína",
        kind: "protein",
        options: [{ id: "o2", food_id: "pollo", amount: 150, unit: "g" }],
      },
      { id: "c-h", name: "Hidratos", kind: "carbs", options: [{ id: "o3", food_id: "arroz", amount: 60, unit: "g" }] },
      { id: "c-g", name: "Grasa", kind: "fat", options: [{ id: "o4", food_id: "aceite", amount: 10, unit: "g" }] },
      { id: "c-v", name: "Verdura", kind: "veg", options: [{ id: "o5", food_id: "tomate", amount: 200, unit: "g" }] },
    ],
  },
];

describe("calculadora libre", () => {
  const mm = mealMacros(meals, foods);

  it("suma los macros de cada comida sin contar la verdura", () => {
    const cena = mm.find((m) => m.id === "cena")!;
    expect(cena.totals.protein_g).toBeCloseTo(34.5 + 4.2, 5);
    expect(cena.totals.carbs_g).toBeCloseTo(46.8, 5); // sin los 8 g del tomate
    expect(cena.totals.fat_g).toBeCloseTo(2.25 + 0.54 + 10, 5);
  });

  it("recorre los estados de una casilla en ciclo", () => {
    expect(nextCellState("pending")).toBe("join");
    expect(nextCellState("join")).toBe("half");
    expect(nextCellState("half")).toBe("done");
    expect(nextCellState("done")).toBe("pending");
  });

  it("parte de las comidas ya hechas hoy", () => {
    const cells = initialCells(mm, ["desayuno"]);
    expect(cells.desayuno.protein_g).toBe("done");
    expect(cells.cena.carbs_g).toBe("pending");
  });

  it("junta raciones enteras y medias y dice de dónde sale cada gramo", () => {
    const cells = initialCells(mm, []);
    cells.cena.protein_g = "join";
    cells.desayuno.protein_g = "half";
    const { macros } = freeProgress(mm, cells, [{ food_id: "pollo", grams: 100 }], foods);
    const p = macros.find((m) => m.macro === "protein_g")!;
    // huevo: 2 × 60 g × 12,6 % = 15,12 g; la mitad 7,56
    expect(p.origins.map((o) => [o.mealId, o.share])).toEqual([
      ["desayuno", 0.5],
      ["cena", 1],
    ]);
    expect(p.target).toBeCloseTo(7.56 + 38.7, 5);
    expect(p.eaten).toBeCloseTo(23, 5);
    expect(p.remaining).toBeCloseTo(7.56 + 38.7 - 23, 5);
    expect(p.over).toBe(0);
    // las casillas que no se juntan no cuentan
    expect(macros.find((m) => m.macro === "carbs_g")!.target).toBe(0);
  });

  it("marca lo que se pasa del objetivo", () => {
    const cells = initialCells(mm, []);
    cells.cena.fat_g = "join";
    const { macros } = freeProgress(mm, cells, [{ food_id: "aceite", grams: 20 }], foods);
    const g = macros.find((m) => m.macro === "fat_g")!;
    expect(g.remaining).toBe(0);
    expect(g.over).toBeCloseTo(20 - 12.79, 5);
  });

  it("propone con qué cerrar lo que falta, empezando por las comidas que se juntan", () => {
    const cells = initialCells(mm, []);
    cells.cena.protein_g = "join";
    cells.cena.carbs_g = "join";
    const { macros } = freeProgress(mm, cells, [], foods);
    const list = closers(macros, meals, cells, foods);
    expect(list.map((c) => [c.macro, c.food.id])).toEqual([
      ["protein_g", "pollo"],
      ["protein_g", "huevo"],
      ["carbs_g", "arroz"],
    ]);
    const huevo = list.find((c) => c.food.id === "huevo")!;
    expect(huevo.units).toBe(Math.round((huevo.grams / 60) * 2) / 2);
    expect(planFoods(meals, cells, foods).map((f) => f.id)).toEqual(["pollo", "arroz", "aceite", "huevo"]);
  });

  it("calcula los gramos de un alimento para un macro", () => {
    expect(gramsFor(foods.get("pollo")!, "protein_g", 23)).toBe(100);
    expect(gramsFor(foods.get("aceite")!, "protein_g", 10)).toBe(0);
  });
});
