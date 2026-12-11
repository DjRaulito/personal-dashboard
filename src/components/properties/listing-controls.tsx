"use client";

import { useActionState, useState, useTransition } from "react";
import { deleteListing, saveNotes, setStatus } from "@/app/(app)/tareas/inmuebles/actions";
import { buttonClass, Field, FormMessage, inputClass } from "@/components/ui";
import { STATUS_LABELS, STATUSES, type Status } from "@/lib/realestate/schemas";
import { Select } from "@/components/kit/select";
import { ask, settle } from "@/components/kit/feedback";

export function StatusSelect({ id, status }: { id: string; status: Status }) {
  const [pending, start] = useTransition();
  return (
    <Field label="Tu decisión">
      <Select
        defaultValue={status}
        disabled={pending}
        className={inputClass}
        onChange={(e) => {
          const value = e.target.value;
          start(() => setStatus(id, value));
        }}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABELS[s]}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export function NotesForm({ id, notes, discardReason }: { id: string; notes: string; discardReason: string }) {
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
      <Field label="Motivo de descarte (si lo descartas)" error={state.errors?.discard_reason}>
        <input name="discard_reason" maxLength={300} defaultValue={discardReason} className={inputClass} />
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
