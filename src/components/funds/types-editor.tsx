"use client";

import { useActionState, useState, useTransition } from "react";
import { clsx } from "clsx";
import { ArrowDown, ArrowUp } from "lucide-react";
import {
  deleteTypeAction,
  moveTypeAction,
  saveTypeAction,
  type ActionResult,
} from "@/app/(app)/inversiones/carteras/actions";
import { buttonClass, FormMessage, inputClass } from "@/components/ui";
import { TYPE_COLOR_BG, TYPE_COLOR_LABELS, TYPE_COLORS, type FundType, type TypeNode } from "@/lib/funds/types";
import { Select } from "@/components/kit/select";

const initial: ActionResult = { ok: true };

function TypeForm({ type, parentId, onDone }: { type?: FundType; parentId: string | null; onDone?: () => void }) {
  const [state, action, pending] = useActionState(async (prev: ActionResult, form: FormData) => {
    const r = await saveTypeAction(prev, form);
    if (r.ok) onDone?.();
    return r;
  }, initial);
  const isSub = Boolean(parentId ?? type?.parentId);
  return (
    <form action={action} className="flex flex-col gap-3">
      {type && <input type="hidden" name="id" value={type.id} />}
      <input type="hidden" name="parentId" value={parentId ?? ""} />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
          <span className="text-muted">Nombre</span>
          <input name="name" className={inputClass} defaultValue={type?.name} maxLength={60} required autoFocus />
        </label>
        <label className="flex w-36 flex-col gap-1.5 text-sm">
          <span className="text-muted">Rent. esperada</span>
          <span className="relative inline-flex items-center">
            <input
              name="expected"
              inputMode="decimal"
              className={clsx(inputClass, "pr-7 text-right")}
              defaultValue={
                type?.expectedReturn != null
                  ? (type.expectedReturn * 100).toLocaleString("es-ES", { maximumFractionDigits: 2 })
                  : ""
              }
              placeholder="Opcional"
            />
            <span aria-hidden="true" className="text-muted pointer-events-none absolute right-3">
              %
            </span>
          </span>
        </label>
        {!isSub && (
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted">Color</span>
            <Select name="color" className={clsx(inputClass, "!w-auto")} defaultValue={type?.color ?? ""}>
              <option value="">Gris</option>
              {TYPE_COLORS.map((c) => (
                <option key={c} value={c}>
                  {TYPE_COLOR_LABELS[c]}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={buttonClass.primary} disabled={pending}>
          {type ? "Guardar" : isSub ? "Añadir subtipo" : "Añadir tipo"}
        </button>
        {onDone && (
          <button type="button" className={buttonClass.secondary} onClick={onDone}>
            Cancelar
          </button>
        )}
        {!state.ok && <FormMessage state={state} />}
      </div>
    </form>
  );
}

function DeleteType({ type, tree, fundCount }: { type: FundType; tree: TypeNode[]; fundCount: number }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(deleteTypeAction, initial);
  const others = tree.filter((t) => t.id !== type.id);
  if (!open) {
    return (
      <button type="button" className={buttonClass.danger} onClick={() => setOpen(true)}>
        Borrar
      </button>
    );
  }
  return (
    <form action={action} className="bg-surface-2 rounded-inner flex w-full flex-col gap-3 p-3 text-sm">
      <input type="hidden" name="id" value={type.id} />
      {type.parentId ? (
        <p>Sus fondos se quedarán en el tipo, sin subtipo.</p>
      ) : fundCount > 0 ? (
        <label className="flex flex-col gap-1.5">
          <span>
            Tiene {fundCount} {fundCount === 1 ? "fondo" : "fondos"}. ¿A qué tipo pasan?
          </span>
          <Select name="moveTo" className={inputClass} required defaultValue="">
            <option value="" disabled>
              Elige un tipo
            </option>
            {others.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </label>
      ) : (
        <p>No tiene fondos. {type.parentId ? "" : "Sus subtipos también se borran."}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={buttonClass.danger} disabled={pending}>
          Sí, borrar
        </button>
        <button type="button" className={buttonClass.secondary} onClick={() => setOpen(false)}>
          Cancelar
        </button>
        {!state.ok && <FormMessage state={state} />}
      </div>
    </form>
  );
}

function Mover({ id, first, last }: { id: string; first: boolean; last: boolean }) {
  const [pending, start] = useTransition();
  return (
    <span className="flex gap-1">
      <button
        type="button"
        aria-label="Subir"
        disabled={first || pending}
        onClick={() => start(() => moveTypeAction(id, "up"))}
        className="hover:bg-surface-2 rounded-full p-1.5 disabled:opacity-30"
      >
        <ArrowUp size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Bajar"
        disabled={last || pending}
        onClick={() => start(() => moveTypeAction(id, "down"))}
        className="hover:bg-surface-2 rounded-full p-1.5 disabled:opacity-30"
      >
        <ArrowDown size={16} aria-hidden="true" />
      </button>
    </span>
  );
}

function Row({
  type,
  tree,
  first,
  last,
  fundCount,
}: {
  type: FundType;
  tree: TypeNode[];
  first: boolean;
  last: boolean;
  fundCount: number;
}) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <div className="bg-surface-2 rounded-inner p-3">
        <TypeForm type={type} parentId={type.parentId} onDone={() => setEditing(false)} />
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Mover id={type.id} first={first} last={last} />
      {!type.parentId && (
        <span
          aria-hidden="true"
          className={clsx("h-2.5 w-2.5 rounded-full", type.color ? TYPE_COLOR_BG[type.color] : "bg-muted")}
        />
      )}
      <span className={clsx("min-w-0 flex-1", type.parentId ? "text-sm" : "font-semibold")}>
        {type.name}
        <span className="text-muted ml-2 text-xs font-normal">
          {fundCount} {fundCount === 1 ? "fondo" : "fondos"}
          {type.expectedReturn != null &&
            ` · espera ${(type.expectedReturn * 100).toLocaleString("es-ES", { maximumFractionDigits: 2 })}\u00a0%`}
        </span>
      </span>
      <button type="button" className={buttonClass.secondary} onClick={() => setEditing(true)}>
        Editar
      </button>
      <DeleteType type={type} tree={tree} fundCount={fundCount} />
    </div>
  );
}

export function TypesEditor({ tree, counts }: { tree: TypeNode[]; counts: Record<string, number> }) {
  const [addingSub, setAddingSub] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      {tree.map((t, i) => (
        <section key={t.id} className="border-border flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0">
          <Row type={t} tree={tree} first={i === 0} last={i === tree.length - 1} fundCount={counts[t.id] ?? 0} />
          <div className="flex flex-col gap-2 pl-6 sm:pl-10">
            {t.children.map((c, j) => (
              <Row
                key={c.id}
                type={c}
                tree={tree}
                first={j === 0}
                last={j === t.children.length - 1}
                fundCount={counts[c.id] ?? 0}
              />
            ))}
            {addingSub === t.id ? (
              <div className="bg-surface-2 rounded-inner p-3">
                <TypeForm parentId={t.id} onDone={() => setAddingSub(null)} />
              </div>
            ) : (
              <button
                type="button"
                className="text-muted hover:text-text self-start text-sm underline"
                onClick={() => setAddingSub(t.id)}
              >
                + Añadir subtipo
              </button>
            )}
          </div>
        </section>
      ))}
      <div className="border-border border-t pt-4">
        <h3 className="mb-3 font-semibold">Nuevo tipo</h3>
        <TypeForm parentId={null} />
      </div>
    </div>
  );
}
