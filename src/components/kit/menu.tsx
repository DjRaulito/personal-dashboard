"use client";

import Link from "next/link";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { cn, itemClass, popupClass, popupMotion } from "./cn";

export type MenuEntry =
  | {
      kind?: "item";
      label: React.ReactNode;
      icon?: React.ReactNode;
      onSelect: () => void;
      danger?: boolean;
      disabled?: boolean;
    }
  | {
      kind: "link";
      label: React.ReactNode;
      icon?: React.ReactNode;
      href: string;
      current?: boolean;
      external?: boolean;
    }
  | { kind: "separator" };

/**
 * Menú desplegable (Base UI): se abre con el botón, se navega con las flechas y se cierra al
 * elegir, al tocar fuera o con Esc. `trigger` es el contenido del botón.
 */
export function Menu({
  trigger,
  label,
  items,
  triggerClassName,
  side = "bottom",
  align = "end",
  popupClassName,
}: {
  trigger: React.ReactNode;
  /** Nombre accesible del botón (si solo lleva icono). */
  label?: string;
  items: MenuEntry[];
  triggerClassName?: string;
  side?: "top" | "bottom";
  align?: "start" | "end";
  popupClassName?: string;
}) {
  return (
    <BaseMenu.Root modal={false}>
      <BaseMenu.Trigger aria-label={label} className={triggerClassName}>
        {trigger}
      </BaseMenu.Trigger>
      <BaseMenu.Portal>
        <BaseMenu.Positioner side={side} align={align} sideOffset={8} className="z-50 outline-none">
          <BaseMenu.Popup className={cn(popupClass, popupMotion, "min-w-52 p-1.5", popupClassName)}>
            {items.map((entry, i) => {
              if (entry.kind === "separator")
                return <BaseMenu.Separator key={i} className="bg-border mx-1.5 my-1.5 h-px" />;
              const content = (
                <>
                  {entry.icon && (
                    <span aria-hidden="true" className="text-muted grid h-5 w-5 shrink-0 place-items-center">
                      {entry.icon}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">{entry.label}</span>
                </>
              );
              if (entry.kind === "link")
                return (
                  <BaseMenu.LinkItem
                    key={i}
                    closeOnClick
                    render={
                      entry.external ? (
                        <a href={entry.href} />
                      ) : (
                        <Link href={entry.href} aria-current={entry.current ? "page" : undefined} />
                      )
                    }
                    className={cn(itemClass, entry.current && "font-semibold")}
                  >
                    {content}
                  </BaseMenu.LinkItem>
                );
              return (
                <BaseMenu.Item
                  key={i}
                  disabled={entry.disabled}
                  onClick={entry.onSelect}
                  className={cn(itemClass, entry.danger && "text-expense [&_span]:text-expense")}
                >
                  {content}
                </BaseMenu.Item>
              );
            })}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}
