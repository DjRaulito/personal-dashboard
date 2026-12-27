"use client";

import { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { cn } from "@/components/kit/cn";

/** En el móvil los filtros ocupaban una pantalla entera: se abren con un botón. Desde `sm`, siempre a la vista. */
export function MobileFilters({ active, children }: { active: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="w-full min-w-0 sm:w-auto">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(buttonClass.secondary, "w-full sm:hidden pointer-coarse:min-h-11")}
      >
        <SlidersHorizontal aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
        Ordenar y filtrar{active > 0 && ` (${active})`}
      </button>
      <div className={cn("mt-3 sm:mt-0 sm:block", !open && "hidden")}>{children}</div>
    </div>
  );
}
