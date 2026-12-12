"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { Ban, Handshake, Hourglass, Search, Star, type LucideIcon } from "lucide-react";
import {
  deleteListing,
  saveNotes,
  setDiscardReason,
  setListingFavorite,
  setStatus,
} from "@/app/(app)/tareas/inmuebles/actions";
import { buttonClass, Field, FormMessage, inputClass } from "@/components/ui";
import { STATUS_LABELS, type Status } from "@/lib/realestate/schemas";
import { Select } from "@/components/kit/select";
import { ask, notify, settle } from "@/components/kit/feedback";

/** Decisiones con su icono; «nuevo» es «sin decidir» (tocar la activa otra vez la quita). */
const DECISIONS: { value: Exclude<Status, "nuevo">; icon: LucideIcon; tone: string }[] = [
  { value: "investigar", icon: Search, tone: "text-content" },
  { value: "negociar", icon: Handshake, tone: "text-finance" },
  { value: "esperar", icon: Hourglass, tone: "text-attention" },
  { value: "descartado", icon: Ban, tone: "text-expense" },
];

const QUICK_REASONS = ["Precio alto", "Rentabilidad baja", "Zona", "Estado", "Comunidad o derramas", "Ya vendido"];

/**
 * «Tu decisión» con iconos: un toque la guarda (con «Deshacer» en el aviso). Al descartar se
 * puede elegir un motivo rápido o escribir otro.
 */
/** Guarda la decisión al momento, con «Deshacer» en el aviso. */
function useDecision(id: string, status: Status) {
  const router = useRouter();
  const [current, setCurrent] = useState<Status>(status);
  const [pending, start] = useTransition();
  const save = (next: Status, previous: Status) => {
    setCurrent(next);
    start(async () => {
      try {
        await setStatus(id, next);
      } catch {
        setCurrent(previous);
        notify("No se ha podido guardar la decisión", { type: "error" });
        return;
      }
      router.refresh();
      notify(next === "nuevo" ? "Decisión quitada" : `Decisión: ${STATUS_LABELS[next]}`, {
        action: { label: "Deshacer", onClick: () => save(previous, next) },
      });
    });
  };
  /** Tocar la decisión activa la quita. */
  const toggle = (value: Status) => save(current === value ? "nuevo" : value, current);
  return { current, pending, toggle, start };
}

/** Estrella de favorito: se guarda al tocarla. */
export function FavoriteToggle({ id, favorite, withLabel }: { id: string; favorite: boolean; withLabel?: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(favorite);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={withLabel ? undefined : on ? "Quitar de favoritos" : "Añadir a favoritos"}
      title={on ? "Quitar de favoritos" : "Añadir a favoritos"}
      disabled={pending}
      onClick={() => {
        const next = !on;
        setOn(next);
        start(async () => {
          try {
            await setListingFavorite(id, next);
          } catch {
            setOn(!next);
            notify("No se ha podido guardar", { type: "error" });
            return;
          }
          router.refresh();
          notify(next ? "Añadido a favoritos" : "Quitado de favoritos");
        });
      }}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-full transition-colors disabled:cursor-wait",
        withLabel
          ? "bg-surface-2 border-border hover:bg-surface border px-3.5 py-2 text-sm font-medium"
          : "hover:bg-surface-2 h-9 w-9",
        on ? "text-attention" : "text-muted hover:text-text",
      )}
    >
      <Star aria-hidden="true" className="h-[18px] w-[18px]" fill={on ? "currentColor" : "none"} />
      {withLabel && (on ? "En favoritos" : "Añadir a favoritos")}
    </button>
  );
}

/**
 * Acciones rápidas de la lista (tarjetas y tabla): favorito y decisión con iconos, sin abrir
 * la ficha. Las mismas decisiones que en la ficha.
 */
export function QuickActions({ id, status, favorite }: { id: string; status: Status; favorite: boolean }) {
  const { current, pending, toggle } = useDecision(id, status);
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label="Acciones rápidas">
      <FavoriteToggle id={id} favorite={favorite} />
      <span aria-hidden="true" className="bg-border mx-1 h-5 w-px" />
      {DECISIONS.map(({ value, icon: Icon, tone }) => {
        const active = current === value;
        const label = active ? `Quitar «${STATUS_LABELS[value]}»` : STATUS_LABELS[value];
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            aria-label={label}
            title={label}
            disabled={pending}
            onClick={() => toggle(value)}
            className={clsx(
              "inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors disabled:cursor-wait",
              active ? "bg-selected text-on-selected" : clsx("hover:bg-surface-2", tone),
            )}
          >
            <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
          </button>
        );
      })}
    </div>
  );
}

/**
 * «Tu decisión» con iconos: un toque la guarda (con «Deshacer» en el aviso). Al descartar se
 * puede elegir un motivo rápido o escribir otro.
 */
export function DecisionPicker({ id, status, discardReason }: { id: string; status: Status; discardReason: string }) {
  const { current, pending, toggle, start } = useDecision(id, status);
  const [reason, setReason] = useState(discardReason);

  const saveReason = (value: string) => {
    const clean = value.trim();
    setReason(clean);
    if (clean === discardReason.trim()) return;
    start(() => settle(() => setDiscardReason(id, clean), clean ? "Motivo guardado" : "Motivo quitado"));
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Tu decisión" className="grid grid-cols-4 gap-2">
        {DECISIONS.map(({ value, icon: Icon, tone }) => {
          const active = current === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={pending}
              onClick={() => toggle(value)}
              className={clsx(
                "rounded-inner flex min-h-18 flex-col items-center justify-center gap-1.5 border px-1 py-2.5 text-center text-xs font-medium transition-colors disabled:cursor-wait",
                active
                  ? "bg-selected text-on-selected border-transparent font-semibold"
                  : "bg-surface-2 border-border hover:border-border-strong text-muted hover:text-text",
              )}
            >
              <Icon
                aria-hidden="true"
                className={clsx("h-6 w-6", !active && tone)}
                strokeWidth={active ? 2.25 : 1.75}
              />
              <span className="leading-tight">{STATUS_LABELS[value]}</span>
            </button>
          );
        })}
      </div>
      <p className="text-muted text-xs" aria-live="polite">
        {current === "nuevo" ? "Sin decidir. Toca una opción para guardarla." : "Toca la opción marcada para quitarla."}
      </p>

      {current === "descartado" && (
        <div className="bg-surface-2 rounded-inner flex flex-col gap-2.5 p-3">
          <p className="text-sm font-medium">¿Por qué lo descartas?</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REASONS.map((r) => {
              const on = reason === r;
              return (
                <button
                  key={r}
                  type="button"
                  aria-pressed={on}
                  disabled={pending}
                  onClick={() => saveReason(on ? "" : r)}
                  className={clsx(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    on
                      ? "bg-selected text-on-selected border-transparent"
                      : "border-border hover:border-border-strong bg-surface",
                  )}
                >
                  {r}
                </button>
              );
            })}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              saveReason(String(new FormData(e.currentTarget).get("reason") ?? ""));
            }}
          >
            <input
              key={reason}
              name="reason"
              aria-label="Otro motivo"
              placeholder="Otro motivo…"
              maxLength={300}
              defaultValue={QUICK_REASONS.includes(reason) ? "" : reason}
              onBlur={(e) => e.currentTarget.value.trim() && saveReason(e.currentTarget.value)}
              className={clsx(inputClass, "h-9 py-0 text-sm")}
            />
            <button type="submit" disabled={pending} className={clsx(buttonClass.secondary, "h-9 shrink-0 py-0")}>
              Guardar
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export function NotesForm({ id, notes }: { id: string; notes: string }) {
  const [state, action, pending] = useActionState(saveNotes, { ok: false });
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Notas" error={state.errors?.user_notes}>
        <textarea
          name="user_notes"
          rows={4}
          maxLength={4000}
          defaultValue={notes}
          placeholder="Llamada a la agencia, visita, dudas…"
          className={inputClass}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass.secondary}>
          {pending ? "Guardando…" : "Guardar notas"}
        </button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function DeleteListingButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className={buttonClass.danger}
      onClick={async () => {
        if (await ask("¿Borrar este anuncio y su historial? Si la tarea lo vuelve a encontrar, aparecerá como nuevo."))
          start(() => settle(() => deleteListing(id), "Anuncio borrado"));
      }}
    >
      {pending ? "Borrando…" : "Borrar anuncio"}
    </button>
  );
}

export function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={buttonClass.secondary}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      <span aria-live="polite">{copied ? "Copiado" : label}</span>
    </button>
  );
}

/** Selector de orden de la lista: aplica al cambiar y vuelve a la dirección por defecto de cada columna. */
export function SortSelect({
  id,
  value,
  options,
  className,
}: {
  id?: string;
  value: string;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <Select
      id={id}
      name="orden"
      defaultValue={value}
      className={className}
      onChange={(e) => {
        const form = e.currentTarget.form;
        if (!form) return;
        const dir = form.elements.namedItem("dir");
        if (dir instanceof HTMLInputElement) dir.value = "";
        form.requestSubmit();
      }}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}
