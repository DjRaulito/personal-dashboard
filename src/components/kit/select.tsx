"use client";

import { Children, Fragment, isValidElement, useMemo, useRef, useState, type ReactNode } from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { inputClass } from "@/components/ui";
import { cn, itemClass, popupClass, popupMotion } from "./cn";
import { useFormSync } from "./form-sync";

export type SelectOption = { value: string; label: string; disabled?: boolean };
type Group = { label: string | null; options: SelectOption[] };

/** Evento parecido al de un <select> nativo, para poder sustituirlo sin tocar los manejadores. */
export type SelectChangeEvent = {
  target: { value: string };
  currentTarget: { value: string; form: HTMLFormElement | null };
};

export type SelectProps = {
  /** Opciones como en HTML: <option> y <optgroup>. */
  children?: ReactNode;
  /** O las opciones como datos. */
  options?: SelectOption[];
  name?: string;
  id?: string;
  form?: string;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (e: SelectChangeEvent) => void;
  onValueChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  /** Buscador dentro del desplegable. Por defecto, solo en listas largas. */
  searchable?: boolean;
  "aria-label"?: string;
  title?: string;
};

const SEARCH_FROM = 12;
// Base UI trata "" como «sin valor»: internamente la opción vacía usa esta clave
const EMPTY = "\u0000vacío";
const toKey = (v: string) => (v === "" ? EMPTY : v);
const fromKey = (k: string | null) => (k === null ? "" : k === EMPTY ? "" : k);

const fold = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
/** Todas las palabras buscadas, en cualquier orden y sin importar tildes. */
export function matchesQuery(label: string, query: string) {
  const text = fold(label);
  return fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => text.includes(w));
}

function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** Lee <option>/<optgroup> como datos. Una opción vacía y deshabilitada es el texto de ayuda. */
function parseChildren(children: ReactNode) {
  const groups: Group[] = [{ label: null, options: [] }];
  let placeholder: string | undefined;
  const walk = (nodes: ReactNode, into: SelectOption[]) => {
    Children.forEach(nodes, (node) => {
      if (!isValidElement<Record<string, unknown>>(node)) return;
      const props = node.props as { value?: unknown; disabled?: boolean; children?: ReactNode; label?: string };
      if (node.type === Fragment) return walk(props.children, into);
      // Componentes que solo devuelven <option> (p. ej. CategoryOptions): se expanden
      if (typeof node.type === "function") return walk((node.type as (p: unknown) => ReactNode)(node.props), into);
      if (node.type === "optgroup") {
        const group: Group = { label: String(props.label ?? ""), options: [] };
        groups.push(group);
        return walk(props.children, group.options);
      }
      if (node.type !== "option") return;
      const label = textOf(props.children).trim();
      const value = props.value === undefined ? label : String(props.value);
      if (value === "" && props.disabled) {
        placeholder = label;
        return;
      }
      into.push({ value: toKey(value), label, disabled: props.disabled });
    });
  };
  walk(children, groups[0].options);
  return { groups: groups.filter((g) => g.options.length > 0), placeholder };
}

const triggerExtras =
  "inline-flex min-w-0 cursor-default items-center justify-between gap-2 text-left data-popup-open:border-text/60";

/**
 * Desplegable con el estilo de la app (Base UI). Acepta <option> como un <select> nativo y envía su
 * valor en los formularios (`name`). Con muchas opciones lleva un buscador dentro.
 */
export function Select(props: SelectProps) {
  const { children, options, value, defaultValue, onChange, onValueChange, placeholder: placeholderProp } = props;
  const parsed = useMemo(
    () =>
      options
        ? {
            groups: [{ label: null, options: options.map((o) => ({ ...o, value: toKey(o.value) })) }],
            placeholder: undefined,
          }
        : parseChildren(children),
    [children, options],
  );
  const flat = useMemo(() => parsed.groups.flatMap((g) => g.options), [parsed]);
  const placeholder = placeholderProp ?? parsed.placeholder;
  const has = (v: string | undefined) => v !== undefined && flat.some((o) => o.value === toKey(v));

  // Igual que un <select>: sin valor inicial válido ni texto de ayuda, se elige la primera opción
  const initial = () => {
    const d = defaultValue === undefined ? undefined : String(defaultValue);
    if (has(d)) return toKey(d!);
    if (placeholder !== undefined) return null;
    return flat.find((o) => !o.disabled)?.value ?? null;
  };
  const [inner, setInner] = useState<string | null>(initial);
  const controlled = value !== undefined;
  const current = controlled ? (has(String(value)) ? toKey(String(value)) : null) : inner;
  const hidden = useRef<HTMLInputElement>(null);
  useFormSync(
    hidden,
    (v) => {
      if (!controlled && has(v)) setInner(toKey(v));
    },
    () => {
      if (!controlled) setInner(initial());
    },
  );

  const change = (next: string | null) => {
    const v = fromKey(next);
    if (!controlled) setInner(next);
    // El input oculto se actualiza ya, por si el manejador envía el formulario
    if (hidden.current) hidden.current.value = v;
    onValueChange?.(v);
    onChange?.({ target: { value: v }, currentTarget: { value: v, form: hidden.current?.form ?? null } });
  };

  const searchable = props.searchable ?? flat.length > SEARCH_FROM;
  const triggerClass = cn(triggerExtras, props.className ?? inputClass);
  const [open, setOpen] = useState(false);
  const common = { disabled: props.disabled, open, onOpenChange: (o: boolean) => setOpen(o) };
  // Input propio para el formulario: envía el valor real y valida «required» como un <select>
  const formInput = (
    <input
      ref={hidden}
      name={props.name}
      form={props.form}
      value={fromKey(current)}
      required={props.required}
      disabled={props.disabled}
      onChange={() => {}}
      onInvalid={() => setOpen(true)}
      tabIndex={-1}
      aria-hidden="true"
      className="pointer-events-none absolute h-px w-px opacity-0"
    />
  );

  if (searchable)
    return (
      <>
        <SearchSelect {...{ props, parsed, flat, current, change, placeholder, triggerClass, common }} />
        {formInput}
      </>
    );

  return (
    <>
      <BaseSelect.Root
        {...common}
        items={flat}
        value={current}
        onValueChange={(v) => change((v as string | null) ?? null)}
        modal={false}
      >
        <BaseSelect.Trigger id={props.id} aria-label={props["aria-label"]} title={props.title} className={triggerClass}>
          <BaseSelect.Value
            placeholder={placeholder ?? "—"}
            className="data-placeholder:text-muted min-w-0 flex-1 truncate"
          />
          <BaseSelect.Icon className="text-muted shrink-0">
            <ChevronsUpDown aria-hidden="true" className="h-4 w-4" />
          </BaseSelect.Icon>
        </BaseSelect.Trigger>
        <BaseSelect.Portal>
          <BaseSelect.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50 outline-none">
            <BaseSelect.Popup
              className={cn(
                popupClass,
                popupMotion,
                "max-h-(--available-height) max-w-(--available-width) min-w-(--anchor-width) overflow-hidden",
              )}
            >
              <BaseSelect.List className="max-h-[min(24rem,var(--available-height))] overflow-y-auto overscroll-contain p-1.5">
                {parsed.groups.map((g, gi) =>
                  g.label === null ? (
                    g.options.map((o) => <SelectItem key={o.value} option={o} />)
                  ) : (
                    <BaseSelect.Group key={`${g.label}-${gi}`} className="not-first:mt-1.5">
                      <BaseSelect.GroupLabel className="text-muted px-2.5 pt-1.5 pb-1 text-xs font-semibold tracking-wide uppercase">
                        {g.label}
                      </BaseSelect.GroupLabel>
                      {g.options.map((o) => (
                        <SelectItem key={o.value} option={o} />
                      ))}
                    </BaseSelect.Group>
                  ),
                )}
              </BaseSelect.List>
            </BaseSelect.Popup>
          </BaseSelect.Positioner>
        </BaseSelect.Portal>
      </BaseSelect.Root>
      {formInput}
    </>
  );
}

function SelectItem({ option }: { option: SelectOption }) {
  return (
    <BaseSelect.Item value={option.value} disabled={option.disabled} className={itemClass}>
      <BaseSelect.ItemText className="min-w-0 flex-1">{option.label}</BaseSelect.ItemText>
      <BaseSelect.ItemIndicator className="text-text shrink-0">
        <Check aria-hidden="true" className="h-4 w-4" />
      </BaseSelect.ItemIndicator>
    </BaseSelect.Item>
  );
}

type SearchProps = {
  props: SelectProps;
  parsed: { groups: Group[] };
  flat: SelectOption[];
  current: string | null;
  change: (v: string | null) => void;
  placeholder?: string;
  triggerClass: string;
  common: { disabled?: boolean; open: boolean; onOpenChange: (open: boolean) => void };
};

/** Variante con buscador (Combobox de Base UI con el campo de búsqueda dentro del panel). */
function SearchSelect({ props, parsed, flat, current, change, placeholder, triggerClass, common }: SearchProps) {
  const grouped = parsed.groups.some((g) => g.label !== null);
  const items = useMemo(
    () =>
      grouped
        ? parsed.groups.map((g) => ({ value: g.label ?? "", items: g.options }))
        : (parsed.groups[0]?.options ?? []),
    [grouped, parsed],
  );
  const selected = flat.find((o) => o.value === current) ?? null;
  return (
    <Combobox.Root
      {...common}
      items={items}
      value={selected}
      onValueChange={(o) => change((o as SelectOption | null)?.value ?? null)}
      itemToStringLabel={(o: SelectOption) => o.label}
      filter={(o: SelectOption, query: string) => matchesQuery(o.label, query)}
      isItemEqualToValue={(a: SelectOption, b: SelectOption) => a?.value === b?.value}
      locale="es-ES"
      autoHighlight
    >
      <Combobox.Trigger id={props.id} aria-label={props["aria-label"]} title={props.title} className={triggerClass}>
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-muted")}>
          {selected?.label ?? placeholder ?? "—"}
        </span>
        <ChevronsUpDown aria-hidden="true" className="text-muted h-4 w-4 shrink-0" />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={6} align="start" className="z-50 outline-none">
          <Combobox.Popup
            aria-label={props["aria-label"] ?? placeholder ?? "Elegir una opción"}
            className={cn(
              popupClass,
              popupMotion,
              "flex max-h-[min(26rem,var(--available-height))] w-[max(var(--anchor-width),16rem)] max-w-(--available-width) flex-col overflow-hidden",
            )}
          >
            <div className="border-border flex items-center gap-2 border-b px-3">
              <Search aria-hidden="true" className="text-muted h-4 w-4 shrink-0" />
              <Combobox.Input
                placeholder="Buscar…"
                className="placeholder:text-muted text-text h-11 min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm"
              />
            </div>
            <Combobox.Empty className="text-muted px-3 py-4 text-sm empty:hidden">Sin resultados</Combobox.Empty>
            <Combobox.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 empty:p-0">
              {grouped
                ? (g: { value: string; items: SelectOption[] }) => (
                    <Combobox.Group key={g.value} items={g.items} className="not-first:mt-1.5">
                      <Combobox.GroupLabel className="text-muted px-2.5 pt-1.5 pb-1 text-xs font-semibold tracking-wide uppercase">
                        {g.value}
                      </Combobox.GroupLabel>
                      <Combobox.Collection>
                        {(o: SelectOption) => <SearchItem key={o.value} option={o} />}
                      </Combobox.Collection>
                    </Combobox.Group>
                  )
                : (o: SelectOption) => <SearchItem key={o.value} option={o} />}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

function SearchItem({ option }: { option: SelectOption }) {
  return (
    <Combobox.Item value={option} disabled={option.disabled} className={itemClass}>
      <span className="min-w-0 flex-1">{option.label}</span>
      <Combobox.ItemIndicator className="text-text shrink-0">
        <Check aria-hidden="true" className="h-4 w-4" />
      </Combobox.ItemIndicator>
    </Combobox.Item>
  );
}
