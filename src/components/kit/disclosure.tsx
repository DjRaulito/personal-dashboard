"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight } from "lucide-react";
import { cn } from "./cn";

/**
 * Sección que se despliega (Base UI Collapsible) con animación de altura y flecha. Sustituye a
 * <details>/<summary>.
 */
export function Disclosure({
  summary,
  children,
  defaultOpen,
  className,
  summaryClassName,
  panelClassName,
}: {
  summary: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  summaryClassName?: string;
  panelClassName?: string;
}) {
  return (
    <Collapsible.Root defaultOpen={defaultOpen} className={className}>
      <Collapsible.Trigger
        className={cn(
          "tap group focus-visible:outline-content flex w-full cursor-pointer items-center gap-2 rounded-lg text-left select-none focus-visible:outline-2 focus-visible:outline-offset-2",
          summaryClassName,
        )}
      >
        <ChevronRight
          aria-hidden="true"
          className="text-muted h-4 w-4 shrink-0 transition-transform duration-200 group-data-panel-open:rotate-90 motion-reduce:transition-none"
        />
        {summary}
      </Collapsible.Trigger>
      <Collapsible.Panel
        className={cn(
          // -mx-1 px-1: que el borde de foco de los campos no quede recortado
          "-mx-1 h-(--collapsible-panel-height) overflow-hidden px-1 transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none [&[hidden]:not([hidden='until-found'])]:hidden",
          panelClassName,
        )}
      >
        {children}
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
