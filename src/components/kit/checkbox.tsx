"use client";

import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Check, Minus } from "lucide-react";
import { cn } from "./cn";

type ChangeEvent = { target: { checked: boolean }; currentTarget: { checked: boolean } };

/**
 * Casilla con el estilo de la app (Base UI). Se usa como un <input type="checkbox">: `checked` o
 * `defaultChecked`, `onChange(e)` con `e.target.checked`, y `name`/`value` en formularios.
 */
export function Checkbox({
  checked,
  defaultChecked,
  onChange,
  onCheckedChange,
  onClick,
  name,
  value,
  disabled,
  required,
  indeterminate,
  className,
  id,
  "aria-label": ariaLabel,
}: {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (e: ChangeEvent) => void;
  onCheckedChange?: (checked: boolean) => void;
  onClick?: (e: React.MouseEvent) => void;
  name?: string;
  value?: string;
  disabled?: boolean;
  required?: boolean;
  indeterminate?: boolean;
  className?: string;
  id?: string;
  "aria-label"?: string;
}) {
  return (
    <BaseCheckbox.Root
      id={id}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={(c) => {
        onCheckedChange?.(c);
        onChange?.({ target: { checked: c }, currentTarget: { checked: c } });
      }}
      onClick={onClick}
      name={name}
      // Como un checkbox nativo: si no hay valor, envía «on»
      value={value ?? (name ? "on" : undefined)}
      disabled={disabled}
      required={required}
      indeterminate={indeterminate}
      aria-label={ariaLabel}
      className={cn(
        "border-border-strong bg-surface-2 text-on-selected focus-visible:outline-content data-checked:bg-selected data-checked:border-selected data-indeterminate:bg-selected data-indeterminate:border-selected inline-grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 data-disabled:opacity-45",
        // Lo que viniera del input nativo (accent-*, h-4 w-4) no aplica aquí, salvo márgenes
        className
          ?.split(/\s+/)
          .filter((c) => /^-?m[trblxy]?-/.test(c))
          .join(" "),
      )}
    >
      <BaseCheckbox.Indicator className="data-unchecked:hidden">
        {indeterminate ? (
          <Minus aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} />
        ) : (
          <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} />
        )}
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  );
}
