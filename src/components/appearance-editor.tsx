"use client";

import { useRef, useState, type CSSProperties } from "react";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Check } from "lucide-react";
import { saveAppearance } from "@/app/(app)/ajustes/actions";
import { cn } from "@/components/kit/cn";
import { notify } from "@/components/kit/feedback";
import { Segmented } from "@/components/kit/segmented";
import { buttonClass } from "@/components/ui";
import { PALETTES, type Palette, type PaletteId } from "@/lib/appearance/palettes";
import {
  appearanceVars,
  DEFAULT_APPEARANCE,
  FINISHES,
  isDefaultAppearance,
  STYLES,
  themeColor,
  type Appearance,
} from "@/lib/appearance/theme";

/** Aplica la apariencia a toda la página sin esperar al servidor. */
function paint(a: Appearance) {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(appearanceVars(a))) root.style.setProperty(name, value);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColor(a));
}

export function AppearanceEditor({ initial }: { initial: Appearance }) {
  const [value, setValue] = useState(initial);
  const saved = useRef(initial);
  const latest = useRef(initial);

  async function change(patch: Partial<Appearance>) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setValue(next);
    paint(next);
    const result = await saveAppearance(next).catch(() => ({ ok: false }));
    if (result.ok) {
      saved.current = next;
    } else if (latest.current === next) {
      // Solo se deshace si no se ha elegido otra cosa mientras tanto
      latest.current = saved.current;
      setValue(saved.current);
      paint(saved.current);
      notify("No se ha podido guardar la apariencia", { type: "error" });
    }
  }

  const style = STYLES.find((s) => s.value === value.style)!;
  const finish = FINISHES.find((f) => f.value === value.finish)!;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h3 className="font-semibold">Estilo</h3>
        <Segmented
          label="Estilo"
          variant="pills"
          value={value.style}
          onChange={(v) => change({ style: v })}
          options={STYLES.map((s) => ({ value: s.value, label: s.label }))}
        />
        <p className="text-muted text-sm" aria-live="polite">
          {style.description} Se aplica a las 12 paletas.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-semibold">Acabado</h3>
        <Segmented
          label="Acabado"
          value={value.finish}
          onChange={(v) => change({ finish: v })}
          options={FINISHES.map((f) => ({ value: f.value, label: f.label }))}
        />
        <p className="text-muted text-sm" aria-live="polite">
          {finish.description}
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="font-semibold" id="paletas">
          Paleta
        </h3>
        <RadioGroup
          aria-labelledby="paletas"
          value={value.palette}
          onValueChange={(v) => change({ palette: v as PaletteId })}
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
        >
          {PALETTES.map((p) => (
            <PaletteCard key={p.id} palette={p} look={{ ...value, palette: p.id }} on={p.id === value.palette} />
          ))}
        </RadioGroup>
      </section>

      {!isDefaultAppearance(value) && (
        <button
          type="button"
          className={cn(buttonClass.secondary, "self-start")}
          onClick={() => change(DEFAULT_APPEARANCE)}
        >
          Volver a la apariencia por defecto
        </button>
      )}
    </div>
  );
}

const MODULE_BARS = ["bg-finance", "bg-nutrition", "bg-wardrobe", "bg-attention", "bg-expense", "bg-extra"];

/** Miniatura de una pantalla con la paleta, el estilo y el acabado elegidos. */
function PaletteCard({ palette, look, on }: { palette: Palette; look: Appearance; on: boolean }) {
  const vars = appearanceVars(look);
  return (
    <Radio.Root
      value={palette.id}
      aria-label={`${palette.name}: ${palette.description}`}
      className="focus-visible:outline-content flex min-w-0 cursor-pointer flex-col gap-2 rounded-[18px] text-left focus-visible:outline-2 focus-visible:outline-offset-4"
    >
      <span
        aria-hidden="true"
        style={{ ...vars, backgroundColor: vars["--bg"], backgroundImage: vars["--lights"] } as CSSProperties}
        className={cn(
          "text-text rounded-inner border-border-strong flex flex-col gap-2 border p-2.5",
          on && "outline-text outline-2 outline-offset-2",
        )}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="text-base font-bold">4.360 €</span>
          <span className="bg-selected text-on-selected grid h-6 w-6 place-items-center rounded-full">
            {on && <Check size={14} strokeWidth={3} />}
          </span>
        </span>
        <span
          className="border-border flex flex-col gap-1.5 rounded-[10px] border p-2 text-xs"
          style={{ background: "var(--surface)" }}
        >
          <span className="flex justify-between gap-1">
            <span className="text-muted">Fondo</span>
            <span className="text-up trend-up">+2 %</span>
          </span>
          <span className="flex justify-between gap-1">
            <span className="text-muted">Acción</span>
            <span className="text-down trend-down">−1 %</span>
          </span>
        </span>
        <span className="flex gap-1">
          {MODULE_BARS.map((c) => (
            <span key={c} className={cn("h-1.5 flex-1 rounded-full", c)} />
          ))}
        </span>
      </span>
      <span className="flex flex-col px-1 leading-tight">
        <span className={cn("text-sm", on ? "font-bold" : "font-medium")}>
          {palette.name}
          {on && <span className="font-normal"> · en uso</span>}
        </span>
        <span className="text-muted text-xs">{palette.description}</span>
      </span>
    </Radio.Root>
  );
}
