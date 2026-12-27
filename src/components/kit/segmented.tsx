"use client";

import { ToggleGroup } from "@base-ui/react/toggle-group";
import { Toggle } from "@base-ui/react/toggle";
import { cn } from "./cn";

export type SegmentedOption<T extends string> = {
  value: T;
  label: React.ReactNode;
  title?: string;
  disabled?: boolean;
};

/**
 * Control segmentado (Base UI ToggleGroup): una sola opción elegida, flechas para moverse.
 * `variant="pills"` deja las opciones sueltas (para listas largas que pasan de línea).
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "md",
  variant = "track",
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  label: string;
  size?: "sm" | "md";
  variant?: "track" | "pills";
  className?: string;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      value={[value]}
      onValueChange={(v) => {
        const next = v[0] as T | undefined;
        if (next !== undefined && next !== value) onChange(next);
      }}
      className={cn(
        variant === "track"
          ? "bg-surface-2 rounded-inner flex w-max max-w-full [scrollbar-width:none] overflow-x-auto p-1"
          : "flex flex-wrap gap-1.5",
        className,
      )}
    >
      {options.map((o) => (
        <Toggle
          key={o.value}
          value={o.value}
          title={o.title}
          disabled={o.disabled}
          className={cn(
            "disabled:pointer-events-none disabled:opacity-40",
            "focus-visible:outline-content inline-flex items-center justify-center font-medium whitespace-nowrap transition-[background-color,color,transform] duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 active:scale-95 motion-reduce:active:scale-100 pointer-coarse:min-h-10",
            size === "sm" ? "px-3 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
            variant === "pills" ? "rounded-full" : "rounded-[9px]",
            variant === "pills" && "border-border border data-pressed:border-transparent",
            "data-pressed:bg-selected data-pressed:text-on-selected text-muted hover:text-text data-pressed:font-semibold",
          )}
        >
          {o.label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
