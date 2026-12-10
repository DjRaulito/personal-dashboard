"use client";

import { useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { DayPicker } from "react-day-picker";
import { es } from "react-day-picker/locale";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { inputClass } from "@/components/ui";
import { cn, popupClass, popupMotion } from "./cn";
import { useFormSync } from "./form-sync";

/** «2026-12-10» → Date local (sin desfase horario). */
function parseIso(value: string | undefined | null): Date | undefined {
  const m = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}
const pad = (n: number) => String(n).padStart(2, "0");
function toIso(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const longDate = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

type ChangeEvent = { target: { value: string }; currentTarget: { value: string; form: HTMLFormElement | null } };

const triggerExtras = "inline-flex min-w-0 cursor-default items-center gap-2 text-left data-popup-open:border-text/60";

/**
 * Campo de fecha con calendario propio (lunes primero, en español). Envía «AAAA-MM-DD» en los
 * formularios, igual que un <input type="date">.
 */
export function DateInput({
  name,
  id,
  value,
  defaultValue,
  onChange,
  required,
  disabled,
  min,
  max,
  className,
  placeholder = "Elegir fecha",
  "aria-label": ariaLabel,
}: {
  name?: string;
  id?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (e: ChangeEvent) => void;
  required?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
  className?: string;
  placeholder?: string;
  "aria-label"?: string;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const current = value ?? inner;
  const selected = parseIso(current);
  const hidden = useRef<HTMLInputElement>(null);
  useFormSync(
    hidden,
    (v) => {
      if (value === undefined && (v === "" || parseIso(v))) setInner(v);
    },
    () => {
      if (value === undefined) setInner(defaultValue ?? "");
    },
  );
  const [month, setMonth] = useState<Date>(selected ?? parseIso(max) ?? new Date());

  const pick = (d: Date | undefined) => {
    const v = d ? toIso(d) : "";
    if (value === undefined) setInner(v);
    if (hidden.current) hidden.current.value = v;
    onChange?.({ target: { value: v }, currentTarget: { value: v, form: hidden.current?.form ?? null } });
    setOpen(false);
  };
  const today = new Date();
  const fromDate = parseIso(min);
  const toDate = parseIso(max);

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setMonth(selected ?? toDate ?? new Date());
      }}
    >
      <Popover.Trigger
        id={id}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel}: ${selected ? longDate.format(selected) : "sin fecha"}` : undefined}
        className={cn(triggerExtras, className ?? inputClass)}
      >
        <CalendarDays aria-hidden="true" className="text-muted h-4 w-4 shrink-0" />
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-muted")}>
          {selected ? longDate.format(selected) : placeholder}
        </span>
      </Popover.Trigger>
      {/* Input real para el formulario y la validación «required» */}
      <input
        ref={hidden}
        name={name}
        value={current}
        required={required}
        onChange={() => {}}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute h-px w-px opacity-0"
        onInvalid={() => setOpen(true)}
      />
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} align="start" className="z-50">
          <Popover.Popup aria-label="Calendario" className={cn(popupClass, popupMotion, "p-3")}>
            <DayPicker
              mode="single"
              locale={es}
              weekStartsOn={1}
              selected={selected}
              onSelect={(d) => pick(d ?? selected)}
              month={month}
              onMonthChange={setMonth}
              disabled={[...(fromDate ? [{ before: fromDate }] : []), ...(toDate ? [{ after: toDate }] : [])]}
              startMonth={fromDate}
              endMonth={toDate}
              showOutsideDays
              autoFocus
              classNames={{
                root: "text-sm",
                months: "relative",
                month_caption: "flex h-9 items-center px-1 font-semibold capitalize",
                nav: "absolute top-0 right-0 flex gap-1",
                button_previous: "hover:bg-surface-2 grid h-9 w-9 place-items-center rounded-full disabled:opacity-30",
                button_next: "hover:bg-surface-2 grid h-9 w-9 place-items-center rounded-full disabled:opacity-30",
                month_grid: "mt-1 border-collapse",
                weekday: "text-muted h-8 w-10 text-xs font-medium uppercase",
                day: "h-10 w-10 p-0.5 text-center",
                day_button:
                  "hover:bg-surface-2 focus-visible:outline-content h-full w-full rounded-full tabular-nums focus-visible:outline-2",
                selected: "[&>button]:bg-selected [&>button]:text-on-selected [&>button]:font-semibold",
                today: "[&>button]:ring-border-strong [&>button]:ring-1 font-semibold",
                outside: "text-muted/50",
                disabled: "opacity-30 [&>button]:pointer-events-none",
              }}
              components={{
                Chevron: ({ orientation }) =>
                  orientation === "left" ? (
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  ),
              }}
            />
            <div className="border-border mt-2 flex items-center justify-between gap-2 border-t pt-2">
              {!required && current ? (
                <button
                  type="button"
                  onClick={() => pick(undefined)}
                  className="text-muted hover:text-text rounded-full px-3 py-1.5 text-sm"
                >
                  Borrar
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={(toDate && toIso(today) > toIso(toDate)) || (fromDate && toIso(today) < toIso(fromDate))}
                onClick={() => pick(today)}
                className="bg-surface-2 rounded-full px-3 py-1.5 text-sm font-medium hover:bg-white/15 disabled:opacity-40"
              >
                Hoy
              </button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
const monthLong = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" });

/** Selector de mes («AAAA-MM»), como <input type="month">. */
export function MonthInput({
  name,
  defaultValue,
  value,
  onChange,
  className,
  "aria-label": ariaLabel,
  placeholder = "Todos los meses",
}: {
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  className?: string;
  "aria-label"?: string;
  placeholder?: string;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const current = value ?? inner;
  const m = /^(\d{4})-(\d{2})$/.exec(current);
  const now = new Date();
  const [year, setYear] = useState(m ? Number(m[1]) : now.getFullYear());
  const pick = (v: string) => {
    if (value === undefined) setInner(v);
    onChange?.(v);
    setOpen(false);
  };
  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setYear(m ? Number(m[1]) : now.getFullYear());
      }}
    >
      <Popover.Trigger aria-label={ariaLabel} className={cn(triggerExtras, className ?? inputClass)}>
        <CalendarDays aria-hidden="true" className="text-muted h-4 w-4 shrink-0" />
        <span className={cn("min-w-0 flex-1 truncate first-letter:uppercase", !m && "text-muted")}>
          {m ? monthLong.format(new Date(Number(m[1]), Number(m[2]) - 1, 1)) : placeholder}
        </span>
      </Popover.Trigger>
      <input type="hidden" name={name} value={current} />
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} align="start" className="z-50">
          <Popover.Popup aria-label="Elegir mes" className={cn(popupClass, popupMotion, "w-72 p-3")}>
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                aria-label="Año anterior"
                onClick={() => setYear(year - 1)}
                className="hover:bg-surface-2 grid h-9 w-9 place-items-center rounded-full"
              >
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              </button>
              <span className="font-semibold tabular-nums">{year}</span>
              <button
                type="button"
                aria-label="Año siguiente"
                onClick={() => setYear(year + 1)}
                className="hover:bg-surface-2 grid h-9 w-9 place-items-center rounded-full"
              >
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {MONTHS.map((label, i) => {
                const v = `${year}-${pad(i + 1)}`;
                const active = v === current;
                return (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={active}
                    onClick={() => pick(v)}
                    className={cn(
                      "rounded-full py-2 text-sm capitalize",
                      active ? "bg-selected text-on-selected font-semibold" : "hover:bg-surface-2",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {current && (
              <div className="border-border mt-2 border-t pt-2">
                <button
                  type="button"
                  onClick={() => pick("")}
                  className="text-muted hover:text-text rounded-full px-3 py-1.5 text-sm"
                >
                  {placeholder}
                </button>
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
