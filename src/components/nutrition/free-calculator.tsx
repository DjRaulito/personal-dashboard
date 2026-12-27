"use client";

import { useMemo, useState } from "react";
import { clsx } from "clsx";
import { Check, Minus, Plus, RotateCcw, X } from "lucide-react";
import { buttonClass, inputClass, Tile, TileTitle } from "@/components/ui";
import { Select } from "@/components/kit/select";
import {
  CELL_LABELS,
  closers,
  FREE_MACRO_LABELS,
  FREE_MACRO_SHORT,
  FREE_MACROS,
  freeProgress,
  gramsFor,
  hasMacro,
  initialCells,
  mealMacros,
  nextCellState,
  planFoods,
  type Cells,
  type CellState,
  type FreeMacro,
  type FreeMeal,
  type MacroProgress,
} from "@/lib/nutrition/free";
import { dominantMacro, macroIn, roundGrams, type Food } from "@/lib/nutrition/portions";

// Un color por macro (Okabe-Ito); nunca informa solo: siempre va con su nombre o letra
const TONE: Record<FreeMacro, { text: string; bar: string }> = {
  protein_g: { text: "text-finance", bar: "bg-finance" },
  carbs_g: { text: "text-expense", bar: "bg-expense" },
  fat_g: { text: "text-wardrobe", bar: "bg-wardrobe" },
};

const num = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 1 });
const whole = (v: number) => Math.round(v).toLocaleString("es-ES");
const compact = inputClass.replace("w-full ", "");

interface Entry {
  id: string;
  food_id: string;
  grams: number;
}

/** Macros de unos gramos de un alimento, solo los que pesan: «46 P · 3 G». */
function macroLine(food: Food | undefined, grams: number) {
  if (!food) return "";
  return FREE_MACROS.map((m) => [m, macroIn(food, grams, m)] as const)
    .filter(([, v]) => v >= 0.5)
    .map(([m, v]) => `${whole(v)} ${FREE_MACRO_SHORT[m]}`)
    .join(" · ");
}

function amountText(food: Food | undefined, grams: number) {
  if (food?.unit_label && food.unit_grams) {
    const units = Math.round((grams / food.unit_grams) * 2) / 2;
    if (units > 0) return `${num(grams)} g · ${num(units)} ${food.unit_label}`;
  }
  return `${num(grams)} g`;
}

function Scoreboard({
  macros,
  remainingKcal,
  open,
  onToggle,
  entries,
  foods,
}: {
  macros: MacroProgress[];
  remainingKcal: number;
  open: FreeMacro | null;
  onToggle: (m: FreeMacro) => void;
  entries: Entry[];
  foods: Map<string, Food>;
}) {
  const anyTarget = macros.some((m) => m.target > 0);
  const detail = macros.find((m) => m.macro === open);
  return (
    <section
      aria-label="Lo que te falta"
      className="rounded-tile border-border-strong bg-surface-solid sticky top-2 z-10 flex flex-col gap-3 border p-(--pad) [backdrop-filter:var(--glass-blur)] md:top-24"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold">Te falta para cerrar esta comida</h2>
        {anyTarget && <span className="text-muted text-xs tabular-nums">≈ {whole(remainingKcal)} kcal</span>}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {macros.map((m) => {
          const ratio = m.target > 0 ? m.eaten / m.target : 0;
          const over = m.over >= 0.5;
          return (
            <button
              key={m.macro}
              type="button"
              aria-expanded={open === m.macro}
              aria-controls="free-detail"
              disabled={m.target <= 0 && m.eaten <= 0}
              onClick={() => onToggle(m.macro)}
              className={clsx(
                "flex min-w-0 flex-col gap-1 rounded-[14px] p-1 text-left transition-colors disabled:cursor-default",
                open === m.macro ? "bg-surface-2" : "hover:bg-surface-2",
              )}
            >
              <span className={clsx("text-xs font-semibold", TONE[m.macro].text)}>{FREE_MACRO_LABELS[m.macro]}</span>
              <span
                className={clsx(
                  "text-4xl leading-none font-bold tracking-tight tabular-nums sm:text-5xl",
                  over && "text-attention",
                )}
              >
                {m.target <= 0 && m.eaten <= 0 ? "—" : over ? `+${whole(m.over)}` : whole(m.remaining)}
                <span className="text-base font-semibold"> g</span>
              </span>
              <span className="text-muted text-[11px] tabular-nums">
                {over ? "te pasas · " : ""}
                {whole(m.eaten)} de {whole(m.target)} g
              </span>
              <span className="bg-surface-2 block h-1.5 overflow-hidden rounded-full" aria-hidden="true">
                <span
                  className={clsx(
                    "block h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none",
                    over ? "bg-attention" : TONE[m.macro].bar,
                  )}
                  style={{ width: `${Math.min(ratio, 1) * 100}%` }}
                />
              </span>
            </button>
          );
        })}
      </div>
      {!anyTarget && <p className="text-muted text-xs">Marca abajo qué raciones juntas en esta comida.</p>}
      {detail && (
        <div id="free-detail" className="border-border flex flex-col gap-2 border-t pt-3 text-sm">
          <p className="font-semibold">
            {FREE_MACRO_LABELS[detail.macro]}: {whole(detail.target)} g que salen de
          </p>
          {detail.origins.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {detail.origins.map((o) => (
                <li key={o.mealId} className="bg-surface-2 rounded-full px-3 py-1 text-xs tabular-nums">
                  {o.share < 1 ? "½ " : ""}
                  {o.name} · {whole(o.grams)} g
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted text-xs">Ninguna comida: no has juntado este macro.</p>
          )}
          {entries.length > 0 && (
            <p className="text-muted text-xs tabular-nums">
              Llevas {whole(detail.eaten)} g:{" "}
              {entries
                .map((e) => {
                  const food = foods.get(e.food_id);
                  const v = food ? macroIn(food, e.grams, detail.macro) : 0;
                  return v >= 0.5 ? `${food!.name} ${whole(v)}` : null;
                })
                .filter(Boolean)
                .join(" · ") || "nada de este macro"}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function CellButton({
  meal,
  macro,
  state,
  onClick,
}: {
  meal: string;
  macro: FreeMacro;
  state: CellState;
  onClick: () => void;
}) {
  const letter = FREE_MACRO_SHORT[macro];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${FREE_MACRO_LABELS[macro]} de ${meal}: ${CELL_LABELS[state]}. Toca para cambiar.`}
      className={clsx(
        "flex h-11 w-13 shrink-0 items-center justify-center gap-0.5 rounded-[14px] border text-sm font-semibold tabular-nums transition-[background-color,transform] duration-150 active:scale-95 motion-reduce:active:scale-100",
        state === "pending" && "border-border text-muted hover:text-text",
        state === "join" && "bg-selected text-on-selected border-transparent",
        state === "half" && "border-text text-text border-dashed",
        state === "done" && "bg-nutrition/20 text-text border-transparent",
      )}
    >
      {letter}
      {state === "half" && " ½"}
      {state === "done" && <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} />}
    </button>
  );
}

/**
 * Calculadora libre: marcas qué raciones de las comidas que te quedan juntas en una sola
 * (enteras o medias) y un marcador fijo arriba va bajando lo que falta según añades alimentos.
 * No guarda nada.
 */
export function FreeCalculator({
  meals,
  foodList,
  doneMealIds,
}: {
  meals: FreeMeal[];
  foodList: Food[];
  doneMealIds: string[];
}) {
  const foods = useMemo(() => new Map(foodList.map((f) => [f.id, f])), [foodList]);
  const mm = useMemo(
    () => mealMacros(meals, foods).filter((m) => FREE_MACROS.some((k) => hasMacro(m, k))),
    [meals, foods],
  );
  const usableMeals = useMemo(() => meals.filter((m) => mm.some((x) => x.id === m.id)), [meals, mm]);
  const [cells, setCells] = useState<Cells>(() => initialCells(mm, doneMealIds));
  const [entries, setEntries] = useState<Entry[]>([]);
  const [open, setOpen] = useState<FreeMacro | null>(null);
  const [foodId, setFoodId] = useState("");
  const [amount, setAmount] = useState("");

  if (mm.length === 0) return <p className="text-muted text-sm">Tu plan aún no tiene comidas con raciones.</p>;

  const { macros, targetKcal, eatenKcal } = freeProgress(mm, cells, entries, foods);
  const remaining = Object.fromEntries(macros.map((m) => [m.macro, m.remaining])) as Record<FreeMacro, number>;
  const suggestions = closers(macros, usableMeals, cells, foods);
  const fromPlan = planFoods(usableMeals, cells, foods);
  const planIds = new Set(fromPlan.map((f) => f.id));
  const others = foodList.filter((f) => !planIds.has(f.id));

  const selected = foods.get(foodId);
  const grams = Number(amount.replace(",", "."));
  const step = selected?.unit_grams && selected.unit_grams >= 20 ? selected.unit_grams : grams >= 50 ? 10 : 5;

  const pick = (id: string) => {
    const food = foods.get(id);
    setFoodId(id);
    if (!food) return;
    // Por defecto, lo que cubre lo que falta de su macro principal
    const dom = dominantMacro(food);
    const g = dom && remaining[dom] > 0.5 ? gramsFor(food, dom, remaining[dom]) : 0;
    setAmount(String(g || food.unit_grams || 100));
  };
  const add = (food_id: string, g: number) => {
    if (!(g > 0)) return;
    setEntries((list) => [...list, { id: crypto.randomUUID(), food_id, grams: Math.round(g * 10) / 10 }]);
  };
  const toggleCell = (mealId: string, macro: FreeMacro) =>
    setCells((c) => ({ ...c, [mealId]: { ...c[mealId], [macro]: nextCellState(c[mealId][macro]) } }));
  const reset = () => {
    setCells(initialCells(mm, doneMealIds));
    setEntries([]);
    setOpen(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <Scoreboard
        macros={macros}
        remainingKcal={Math.max(0, targetKcal - eatenKcal)}
        open={open}
        onToggle={(m) => setOpen((o) => (o === m ? null : m))}
        entries={entries}
        foods={foods}
      />

      <Tile>
        <TileTitle dot="bg-nutrition">Comidas de hoy</TileTitle>
        <ul className="flex flex-col gap-2">
          {mm.map((m) => {
            const allDone = FREE_MACROS.every((k) => !hasMacro(m, k) || cells[m.id][k] === "done");
            return (
              <li key={m.id} className="flex items-center gap-1.5">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {m.name}
                  {allDone && <span className="text-text text-xs font-normal"> · hecha</span>}
                </span>
                {FREE_MACROS.map((k) =>
                  hasMacro(m, k) ? (
                    <CellButton
                      key={k}
                      meal={m.name}
                      macro={k}
                      state={cells[m.id][k]}
                      onClick={() => toggleCell(m.id, k)}
                    />
                  ) : (
                    <span key={k} className="text-muted w-13 shrink-0 text-center text-sm" aria-hidden="true">
                      —
                    </span>
                  ),
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-muted text-xs leading-relaxed">
          Cada toque pasa al siguiente estado: pendiente → la juntas (blanco) → media ración (punteado) → ya comida
          (verde). Las comidas que ya marcaste hoy en el plan salen como comidas.
        </p>
      </Tile>

      <Tile>
        <TileTitle dot="bg-nutrition">Lo que vas a comer</TileTitle>
        <label className="sr-only" htmlFor="free-food">
          Alimento
        </label>
        <Select id="free-food" value={foodId} onValueChange={pick} searchable placeholder="Buscar alimento">
          <optgroup label="Del plan">
            {fromPlan.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Otros">
            {others.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </optgroup>
        </Select>
        {fromPlan.length > 0 && (
          <div role="group" aria-label="Alimentos del plan" className="flex flex-wrap gap-1.5">
            {fromPlan.slice(0, 12).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={f.id === foodId}
                onClick={() => pick(f.id)}
                className={clsx(
                  "rounded-full border px-3.5 py-2 text-sm font-medium transition-[background-color,transform] duration-150 active:scale-95 motion-reduce:active:scale-100",
                  f.id === foodId
                    ? "bg-selected text-on-selected border-transparent"
                    : "border-border hover:bg-surface-2",
                )}
              >
                {f.name}
              </button>
            ))}
          </div>
        )}

        {selected && (
          <form
            className="bg-surface-2 rounded-inner flex flex-col gap-2.5 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              add(selected.id, grams);
              setFoodId("");
              setAmount("");
            }}
          >
            <span className="text-sm font-semibold">{selected.name}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={`Quitar ${num(step)} g`}
                className={clsx(buttonClass.secondary, "h-11 w-11 shrink-0 p-0")}
                onClick={() => setAmount(String(Math.max(0, roundGrams((grams || 0) - step))))}
              >
                <Minus aria-hidden="true" className="h-4 w-4" />
              </button>
              <label className="sr-only" htmlFor="free-grams">
                Gramos
              </label>
              <input
                id="free-grams"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={`${compact} w-20 text-center text-lg font-bold tabular-nums`}
              />
              <span className="text-muted text-sm">g</span>
              <button
                type="button"
                aria-label={`Sumar ${num(step)} g`}
                className={clsx(buttonClass.secondary, "h-11 w-11 shrink-0 p-0")}
                onClick={() => setAmount(String(roundGrams((grams || 0) + step)))}
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
              </button>
              <button type="submit" disabled={!(grams > 0)} className={clsx(buttonClass.primary, "ml-auto")}>
                Añadir
              </button>
            </div>
            {grams > 0 && (
              <span className="text-muted text-xs tabular-nums">
                {amountText(selected, grams)} → {macroLine(selected, grams) || "casi sin macros"}
              </span>
            )}
          </form>
        )}

        {entries.length > 0 && (
          <ul className="flex flex-col">
            {entries.map((e) => {
              const food = foods.get(e.food_id);
              return (
                <li
                  key={e.id}
                  className="border-border flex min-h-11 items-center gap-2 border-b text-sm last:border-b-0"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {food?.name ?? "?"} <span className="text-muted">{amountText(food, e.grams)}</span>
                  </span>
                  <span className="text-muted text-xs tabular-nums">{macroLine(food, e.grams)}</span>
                  <button
                    type="button"
                    aria-label={`Quitar ${food?.name ?? "alimento"}`}
                    className="text-muted hover:text-text -mr-2 flex h-11 w-11 items-center justify-center rounded-full"
                    onClick={() => setEntries((list) => list.filter((x) => x.id !== e.id))}
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {(entries.length > 0 ||
          Object.values(cells).some((c) => Object.values(c).some((s) => s !== "pending" && s !== "done"))) && (
          <button type="button" onClick={reset} className={clsx(buttonClass.danger, "self-start")}>
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            Empezar de nuevo
          </button>
        )}
      </Tile>

      {suggestions.length > 0 && (
        <Tile>
          <TileTitle dot="bg-nutrition">Para cerrarla</TileTitle>
          <p className="text-muted text-sm">Cada uno cubre por sí solo lo que te falta de su macro:</p>
          <ul className="flex flex-col gap-2">
            {suggestions.map((s) => (
              <li key={`${s.macro}-${s.food.id}`} className="bg-surface-2 rounded-inner flex items-center gap-3 p-3">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-sm font-semibold">
                    {s.food.name} · {s.units !== null ? `${num(s.units)} ${s.food.unit_label}` : `${num(s.grams)} g`}
                  </span>
                  <span className="text-muted text-xs tabular-nums">
                    <span className={TONE[s.macro].text}>{FREE_MACRO_LABELS[s.macro]}</span> ·{" "}
                    {macroLine(s.food, s.grams)}
                  </span>
                </div>
                <button
                  type="button"
                  className={buttonClass.secondary}
                  onClick={() =>
                    add(s.food.id, s.units !== null && s.food.unit_grams ? s.units * s.food.unit_grams : s.grams)
                  }
                >
                  Añadir
                </button>
              </li>
            ))}
          </ul>
        </Tile>
      )}

      <p className="text-muted text-sm">
        Toca un número del marcador para ver de qué comidas sale. Los pesos del plan son en crudo. Aquí no se guarda
        nada: es solo para hacer cuentas.
      </p>
    </div>
  );
}
