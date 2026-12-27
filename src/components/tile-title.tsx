"use client";

import { useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { ChevronDown } from "lucide-react";

const storageKey = (h: HTMLElement) => `tile:${window.location.pathname}:${(h.textContent ?? "").trim().slice(0, 80)}`;

/**
 * Título de un apartado (Tile). Al tocarlo se pliega o despliega el apartado: se marca la
 * `section` con `data-collapsed` y el CSS oculta todo menos la fila del título (ver globals.css).
 * Se recuerda por página en este navegador.
 */
export function TileTitle({ children, dot }: { children: React.ReactNode; dot?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [collapsed, setCollapsed] = useState(false);

  const apply = (value: boolean) => {
    setCollapsed(value);
    const section = ref.current?.closest("section");
    if (!section) return;
    if (value) section.setAttribute("data-collapsed", "true");
    else section.removeAttribute("data-collapsed");
  };

  useEffect(() => {
    if (!ref.current) return;
    try {
      if (localStorage.getItem(storageKey(ref.current)) === "1") apply(true);
    } catch {
      // sin almacenamiento: siempre desplegado
    }
  }, []);

  const toggle = () => {
    const next = !collapsed;
    apply(next);
    if (!ref.current) return;
    try {
      if (next) localStorage.setItem(storageKey(ref.current), "1");
      else localStorage.removeItem(storageKey(ref.current));
    } catch {
      // no se recuerda, pero funciona
    }
  };

  return (
    <h2 ref={ref} data-tile-title="" className="min-w-0 text-xl leading-tight font-bold tracking-[-0.01em]">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        title={collapsed ? "Desplegar" : "Plegar"}
        className="focus-visible:outline-content tap group -mx-1 flex max-w-[calc(100%+0.5rem)] items-center gap-3 rounded-lg px-1 py-0.5 text-left focus-visible:outline-2"
      >
        {dot && <span aria-hidden="true" className={clsx("h-2.5 w-2.5 shrink-0 rounded-full", dot)} />}
        <span className="min-w-0">{children}</span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={clsx(
            "text-muted group-hover:text-text shrink-0 transition-transform duration-150 motion-reduce:transition-none",
            collapsed && "-rotate-90",
          )}
        />
      </button>
    </h2>
  );
}
