"use client";

import { ChevronDown, Download, Upload } from "lucide-react";
import { Menu } from "@/components/kit/menu";
import { cn } from "@/components/kit/cn";
import { buttonClass } from "@/components/ui";

/** Botón «Importar / exportar» de Posiciones. */
export function ImportExportMenu() {
  return (
    <Menu
      trigger={
        <>
          Importar / exportar <ChevronDown aria-hidden="true" className="h-4 w-4" />
        </>
      }
      triggerClassName={cn(buttonClass.secondary, "data-popup-open:bg-white/15")}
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
