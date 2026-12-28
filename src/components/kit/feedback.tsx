"use client";

import { useSyncExternalStore } from "react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Toast } from "@base-ui/react/toast";
import { AlertTriangle, Check, X } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { cn } from "./cn";

// ---------- Avisos (toasts) ----------

const toastManager = Toast.createToastManager();

type NotifyOptions = {
  description?: string;
  /** "error" se anuncia con prioridad y lleva «!». */
  type?: "success" | "error" | "info";
  /** Botón de acción, por ejemplo «Deshacer». */
  action?: { label: string; onClick: () => void };
  timeout?: number;
};

/** Muestra un aviso breve abajo (encima de la barra en el móvil). Se cierra solo o deslizando. */
/**
 * Ejecuta una acción ya confirmada y avisa del resultado con un toast:
 * `done` si sale bien (y después `then`), o un aviso de error si falla, sin romper la página.
 */
export async function settle(action: () => Promise<unknown>, done: string, then?: () => void): Promise<void> {
  try {
    await action();
  } catch {
    notify("No se ha podido completar", { type: "error", description: "Inténtalo de nuevo en un momento." });
    return;
  }
  notify(done);
  then?.();
}

export function notify(title: string, options: NotifyOptions = {}) {
  const id: string = toastManager.add({
    title,
    description: options.description,
    type: options.type ?? "success",
    priority: options.type === "error" ? "high" : "low",
    timeout: options.timeout ?? (options.action ? 8000 : options.type === "error" ? 7000 : 4000),
    actionProps: options.action
      ? {
          children: options.action.label,
          onClick: () => {
            toastManager.close(id);
            options.action!.onClick();
          },
        }
      : undefined,
  });
  return id;
}

/** Cierra un aviso, por ejemplo cuando llega otro que lo sustituye. */
export const dismiss = (id: string) => toastManager.close(id);

function ToastList() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((t) => (
    <Toast.Root key={t.id} toast={t} className="app-toast" swipeDirection={["down", "right"]}>
      <Toast.Content className="app-toast-content">
        <span
          aria-hidden="true"
          className={cn(
            "grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold",
            t.type === "error" ? "bg-attention text-ink" : t.type === "info" ? "bg-surface-2" : "bg-finance text-ink",
          )}
        >
          {t.type === "error" ? "!" : t.type === "info" ? "i" : <Check className="h-3.5 w-3.5" strokeWidth={3} />}
        </span>
        <div className="min-w-0 flex-1">
          <Toast.Title className="text-sm font-semibold" />
          <Toast.Description className="text-muted text-sm" />
        </div>
        <Toast.Action className={cn(buttonClass.secondary, "shrink-0 px-3 py-1.5")} />
        <Toast.Close aria-label="Cerrar aviso" className="text-muted hover:text-text -mr-1 shrink-0 rounded-full p-1.5">
          <X aria-hidden="true" className="h-4 w-4" />
        </Toast.Close>
      </Toast.Content>
    </Toast.Root>
  ));
}

// ---------- Confirmaciones ----------

type AskOptions = {
  title: string;
  description?: string;
  /** Texto del botón que confirma. Por defecto, el verbo de la pregunta («¿Borrar…?» → «Borrar»). */
  confirmLabel?: string;
  /** Acción que destruye algo: el botón va en naranja y con icono de aviso. */
  danger?: boolean;
};

type Pending = AskOptions & { resolve: (ok: boolean) => void; open: boolean };
let pending: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Separa «¿Borrar X? No se puede deshacer.» en pregunta y explicación. */
export function splitQuestion(message: string): { title: string; description?: string } {
  const end = message.indexOf("?");
  if (end === -1 || end === message.length - 1) return { title: message };
  return { title: message.slice(0, end + 1), description: message.slice(end + 1).trim() || undefined };
}

function verbOf(title: string) {
  const m = /^¿\s*([A-Za-zÁÉÍÓÚáéíóúÑñ]+)/.exec(title);
  return m ? m[1][0].toUpperCase() + m[1].slice(1) : "Aceptar";
}

/**
 * Pregunta con una ventana propia (en lugar de `confirm()`). Devuelve una promesa: true si confirma.
 * Acepta un texto («¿Borrar X? No se puede deshacer.») u opciones.
 */
export function ask(input: string | AskOptions): Promise<boolean> {
  const options = typeof input === "string" ? { ...splitQuestion(input), danger: true } : input;
  pending?.resolve(false);
  return new Promise((resolve) => {
    pending = { danger: true, ...options, resolve, open: true };
    emit();
  });
}

function answer(ok: boolean) {
  if (!pending || !pending.open) return;
  pending.resolve(ok);
  pending = { ...pending, open: false };
  emit();
}

function ConfirmHost() {
  const state = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => pending,
    () => null,
  );
  if (!state) return null;
  const label = state.confirmLabel ?? verbOf(state.title);
  return (
    <AlertDialog.Root
      open={state.open}
      onOpenChange={(open) => {
        if (!open) answer(false);
      }}
      onOpenChangeComplete={(open) => {
        if (!open && pending === state) {
          pending = null;
          emit();
        }
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 min-h-dvh bg-black/55 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-[-webkit-touch-callout:none]:absolute motion-reduce:transition-none" />
        <AlertDialog.Viewport className="fixed inset-0 z-50 grid place-items-end p-3 sm:place-items-center">
          <AlertDialog.Popup className="bg-surface-solid text-text border-border rounded-tile flex w-full max-w-sm flex-col gap-5 border p-6 shadow-2xl [backdrop-filter:var(--glass-blur)] transition-[scale,opacity,translate] duration-200 ease-out outline-none data-ending-style:translate-y-2 data-ending-style:opacity-0 data-starting-style:translate-y-2 data-starting-style:opacity-0 motion-reduce:transition-none sm:data-ending-style:translate-y-0 sm:data-ending-style:scale-[0.97] sm:data-starting-style:translate-y-0 sm:data-starting-style:scale-[0.97]">
            <div className="flex gap-3">
              {state.danger && (
                <span
                  aria-hidden="true"
                  className="bg-expense/15 text-expense grid h-10 w-10 shrink-0 place-items-center rounded-full"
                >
                  <AlertTriangle className="h-5 w-5" />
                </span>
              )}
              <div className="flex min-w-0 flex-col gap-1.5">
                <AlertDialog.Title className="text-base font-bold">{state.title}</AlertDialog.Title>
                {state.description && (
                  <AlertDialog.Description className="text-muted text-sm">{state.description}</AlertDialog.Description>
                )}
              </div>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <AlertDialog.Close className={buttonClass.secondary}>Cancelar</AlertDialog.Close>
              <button
                type="button"
                autoFocus={!state.danger}
                onClick={() => answer(true)}
                className={cn(buttonClass.primary, state.danger && "bg-expense text-ink")}
              >
                {label}
              </button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/** Se monta una vez en el layout: pinta los avisos y las confirmaciones. */
export function FeedbackHost() {
  return (
    <Toast.Provider toastManager={toastManager} limit={3}>
      <ConfirmHost />
      <Toast.Portal>
        <Toast.Viewport className="app-toast-viewport">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
