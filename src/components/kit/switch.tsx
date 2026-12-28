"use client";

import type { ReactNode } from "react";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { cn } from "./cn";

/** Interruptor con su nombre al lado; se toca entero (44 px de alto). */
export function Switch({
  checked,
  onChange,
  children,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] font-semibold", className)}>
      {children}
      <BaseSwitch.Root
        checked={checked}
        onCheckedChange={(v) => onChange(v)}
        className="bg-border-strong data-checked:bg-selected focus-visible:outline-content flex h-7 w-12 shrink-0 items-center rounded-full p-[3px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
      >
        <BaseSwitch.Thumb className="bg-text data-checked:bg-on-selected block h-[22px] w-[22px] rounded-full transition-transform duration-150 data-checked:translate-x-5 motion-reduce:transition-none" />
      </BaseSwitch.Root>
    </label>
  );
}
