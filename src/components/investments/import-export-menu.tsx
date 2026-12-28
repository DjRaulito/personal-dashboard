"use client";

import { ArrowDownUp, ChevronDown, Download, Upload } from "lucide-react";
import { Menu } from "@/components/kit/menu";
import { cn } from "@/components/kit/cn";
import { buttonClass } from "@/components/ui";

/** Botón «Importar / exportar» de Posiciones. */
export function ImportExportMenu({ className }: { className?: string }) {
  return (
    <Menu
      label="Importar o exportar un archivo"
      trigger={
        <>
          <ArrowDownUp aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="sm:hidden">Archivo</span>
          <span className="max-sm:hidden">Importar / exportar</span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 max-sm:hidden" />
        </>
      }
      triggerClassName={cn(buttonClass.secondary, "data-popup-open:bg-white/15", className)}
      popupClassName="w-72"
      items={[
        {
          kind: "link",
          href: "/inversiones/importar",
          label: "Importar (Investing, MyInvestor, MEXEM)",
          icon: <Upload className="h-4 w-4" />,
        },
        {
          kind: "link",
          href: "/api/investments/export",
          external: true,
          label: "Exportar a Investing (CSV)",
          icon: <Download className="h-4 w-4" />,
        },
      ]}
    />
  );
}
