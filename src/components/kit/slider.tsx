"use client";

import { Slider as BaseSlider } from "@base-ui/react/slider";
import { cn } from "./cn";

/** Deslizador (Base UI) con el estilo de la app. */
export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  className?: string;
}) {
  return (
    <BaseSlider.Root
      value={value}
      onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
      min={min}
      max={max}
      step={step}
      className={cn("w-28", className)}
    >
      <BaseSlider.Control className="flex w-full touch-none items-center py-3 select-none">
        <BaseSlider.Track className="bg-border-strong h-1.5 w-full rounded-full select-none">
          <BaseSlider.Indicator className="bg-text rounded-full select-none" />
          <BaseSlider.Thumb
            aria-label={label}
            className="bg-selected has-[:focus-visible]:outline-content h-5 w-5 rounded-full shadow-md select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
          />
        </BaseSlider.Track>
      </BaseSlider.Control>
    </BaseSlider.Root>
  );
}
