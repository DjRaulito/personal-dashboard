"use client";

import { useEffect, useRef } from "react";

/**
 * Mantiene un campo propio en sincronía con su formulario: si otro código cambia el input oculto
 * (y dispara «input») o el formulario se reinicia, avisa para actualizar lo que se ve.
 */
export function useFormSync(
  input: React.RefObject<HTMLInputElement | null>,
  onExternal: (value: string) => void,
  onReset: () => void,
) {
  const handlers = useRef({ onExternal, onReset });
  handlers.current = { onExternal, onReset };
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const changed = (e: Event) => {
      if (e.isTrusted) return;
      handlers.current.onExternal(el.value);
    };
    const form = el.form;
    const reset = () => handlers.current.onReset();
    el.addEventListener("input", changed);
    form?.addEventListener("reset", reset);
    return () => {
      el.removeEventListener("input", changed);
      form?.removeEventListener("reset", reset);
    };
  }, [input]);
}

/** Cambia el valor de un campo del formulario desde código, también en los campos propios. */
export function setFieldValue(el: Element | RadioNodeList | null, value: string) {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
