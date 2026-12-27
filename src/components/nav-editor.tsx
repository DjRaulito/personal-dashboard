"use client";

import { useState, useTransition } from "react";
import { clsx } from "clsx";
import { ArrowDown, ArrowUp, MoreHorizontal, RotateCcw } from "lucide-react";
import { saveNav } from "@/app/(app)/ajustes/actions";
import { buttonClass } from "@/components/ui";
import { notify } from "@/components/kit/feedback";
import { Segmented } from "@/components/kit/segmented";
import { DEFAULT_NAV, MAX_BAR, navItem, normalizeNav, type NavPlace, type NavPref } from "@/lib/navigation";
import { NAV_ICONS } from "./nav-icons";

const PLACES: { value: NavPlace; label: string }[] = [
  { value: "bar", label: "Barra" },
  { value: "more", label: "Más" },
  { value: "hidden", label: "Oculta" },
];

/** Ajustes → Menú: dónde va cada sección (barra, «Más» u oculta) y en qué orden. */
export function NavEditor({ initial }: { initial: unknown }) {
  const [prefs, setPrefs] = useState<NavPref[]>(() => normalizeNav(initial));
  const [pending, start] = useTransition();
  const inBar = prefs.filter((p) => p.place === "bar").length;
  const dirty = JSON.stringify(prefs) !== JSON.stringify(normalizeNav(initial));

  const move = (i: number, by: -1 | 1) =>
    setPrefs((list) => {
      const next = [...list];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });
  const place = (i: number, value: NavPlace) =>
    setPrefs((list) => list.map((p, k) => (k === i ? { ...p, place: value } : p)));
  const save = (value: NavPref[] | null) =>
    start(async () => {
      const r = await saveNav(value);
      notify(r.message, r.ok ? {} : { type: "error" });
      if (r.ok && value === null) setPrefs(DEFAULT_NAV);
    });

  const bar = prefs.filter((p) => p.place === "bar");
  return (
    <div className="flex flex-col gap-5">
      {/* Así se verá la barra del móvil */}
      <div>
        <p className="text-muted mb-2 text-sm">Barra del móvil</p>
        <ul
          aria-label="Vista previa de la barra"
          className="glass rounded-inner grid max-w-sm px-1"
          style={{ gridTemplateColumns: `repeat(${bar.length + 1}, minmax(0, 1fr))` }}
        >
          {bar.map((p) => {
            const Icon = NAV_ICONS[p.key];
            return (
              <li
                key={p.key}
                className="text-muted my-1.5 flex flex-col items-center py-1.5"
                title={navItem(p.key).label}
              >
                <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
                <span className="sr-only">{navItem(p.key).label}</span>
              </li>
            );
          })}
          <li className="text-muted my-1.5 flex flex-col items-center py-1.5" title="Más">
            <MoreHorizontal aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
            <span className="sr-only">Más</span>
          </li>
        </ul>
        <p className="text-muted mt-2 text-xs">
          Caben {MAX_BAR} en la barra. Las de «Más» salen en su menú; las ocultas solo con el buscador (⌘K). En
          escritorio se ven las de la barra y las de «Más», en este orden.
        </p>
      </div>

      <ol className="flex flex-col">
        {prefs.map((p, i) => {
          const item = navItem(p.key);
          const Icon = NAV_ICONS[p.key];
          return (
            <li
              key={p.key}
              className="border-border grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-t py-3 first:border-t-0 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
            >
              <Icon aria-hidden="true" className={clsx("h-5 w-5 shrink-0", p.place === "hidden" && "opacity-40")} />
              <span className={clsx("truncate font-semibold", p.place === "hidden" && "text-muted")}>{item.label}</span>
              <Segmented
                className="order-last col-span-3 sm:order-none sm:col-span-1"
                label={`Dónde va ${item.label}`}
                size="sm"
                value={p.place}
                onChange={(v) => place(i, v)}
                options={PLACES.map((o) => ({
                  ...o,
                  disabled: o.value === "bar" && p.place !== "bar" && inBar >= MAX_BAR,
                  title: o.value === "bar" && p.place !== "bar" && inBar >= MAX_BAR ? `Caben ${MAX_BAR}` : undefined,
                }))}
              />
              <span className="flex gap-1">
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={`Subir ${item.label}`}
                  className="hover:bg-surface-2 border-border flex h-9 w-9 items-center justify-center rounded-full border disabled:opacity-30"
                >
                  <ArrowUp aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === prefs.length - 1}
                  aria-label={`Bajar ${item.label}`}
                  className="hover:bg-surface-2 border-border flex h-9 w-9 items-center justify-center rounded-full border disabled:opacity-30"
                >
                  <ArrowDown aria-hidden="true" className="h-4 w-4" />
                </button>
              </span>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending || !dirty} onClick={() => save(prefs)} className={buttonClass.primary}>
          {pending ? "Guardando…" : "Guardar menú"}
        </button>
        <button type="button" disabled={pending} onClick={() => save(null)} className={buttonClass.secondary}>
          <RotateCcw aria-hidden="true" className="h-4 w-4" /> Restablecer
        </button>
      </div>
    </div>
  );
}
