"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { buttonClass } from "@/components/ui";
import { cn } from "./cn";

/*
 * Botón de la acción principal de una pantalla. En escritorio va en su sitio; en el móvil
 * flota abajo a la derecha, encima de la barra. Se pinta en <body>: dentro de un bloque de
 * cristal (backdrop-filter) un `fixed` se colocaría respecto al bloque y no a la pantalla.
 */
export function Fab({
  children,
  onClick,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <>
      <button type="button" onClick={onClick} className={cn(buttonClass.primary, "hidden md:inline-flex", className)}>
        {children}
      </button>
      {mounted &&
        createPortal(
          <button
            type="button"
            onClick={onClick}
            className={cn(
              buttonClass.primary,
              "fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 shadow-lg md:hidden",
            )}
          >
            {children}
          </button>,
          document.body,
        )}
    </>
  );
}
