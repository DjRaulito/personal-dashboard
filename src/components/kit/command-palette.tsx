"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { Dialog } from "@base-ui/react/dialog";
import { CornerDownLeft, Search } from "lucide-react";
import { COMMAND_PAGES, type CommandPage } from "@/lib/command-pages";
import { cn, itemClass } from "./cn";
import { matchesQuery } from "./select";

let open = false;
const listeners = new Set<() => void>();
function setOpen(v: boolean) {
  open = v;
  listeners.forEach((l) => l());
}
/** Abre el buscador global. */
export function openCommandPalette() {
  setOpen(true);
}

type Group = { value: string; items: CommandPage[] };

/** Buscador global: ⌘K / Ctrl+K salta a cualquier página escribiendo. */
export function CommandPalette() {
  const router = useRouter();
  const isOpen = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => open,
    () => false,
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const groups = useMemo<Group[]>(() => {
    const by = new Map<string, CommandPage[]>();
    for (const p of COMMAND_PAGES) by.set(p.section, [...(by.get(p.section) ?? []), p]);
    return [...by].map(([value, items]) => ({ value, items }));
  }, []);
  const go = (p: CommandPage) => {
    setOpen(false);
    router.push(p.href);
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 min-h-dvh bg-black/55 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-[-webkit-touch-callout:none]:absolute motion-reduce:transition-none" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[12dvh]">
          <Dialog.Popup
            aria-label="Buscar en la app"
            className="bg-surface-solid text-text border-border-strong rounded-tile flex max-h-[min(34rem,76dvh)] w-full max-w-lg flex-col overflow-hidden border shadow-2xl [backdrop-filter:var(--glass-blur)] transition-[scale,opacity] duration-150 ease-out outline-none data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            <Autocomplete.Root
              open
              inline
              items={groups}
              autoHighlight="always"
              keepHighlight
              itemToStringValue={(p: CommandPage) => p.label}
              filter={(p: CommandPage, q: string) => matchesQuery(`${p.label} ${p.section} ${p.keywords ?? ""}`, q)}
            >
              <div className="border-border flex items-center gap-2.5 border-b px-4">
                <Search aria-hidden="true" className="text-muted h-5 w-5 shrink-0" />
                <Autocomplete.Input
                  aria-label="Buscar páginas"
                  placeholder="Ir a… (movimientos, fondos, pisos…)"
                  className="placeholder:text-muted h-14 min-w-0 flex-1 bg-transparent text-base outline-none"
                />
                <Dialog.Close className="text-muted border-border hidden rounded-md border px-1.5 py-0.5 text-[11px] sm:block">
                  Esc
                </Dialog.Close>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
                <Autocomplete.Empty className="text-muted px-3 py-8 text-center text-sm empty:hidden">
                  No hay ninguna página con ese nombre
                </Autocomplete.Empty>
                <Autocomplete.List>
                  {(g: Group) => (
                    <Autocomplete.Group key={g.value} items={g.items} className="not-first:mt-2">
                      <Autocomplete.GroupLabel className="text-muted px-2.5 pt-1 pb-1 text-xs font-semibold tracking-wide uppercase">
                        {g.value}
                      </Autocomplete.GroupLabel>
                      <Autocomplete.Collection>
                        {(p: CommandPage) => (
                          <Autocomplete.Item
                            key={p.href}
                            value={p}
                            onClick={() => go(p)}
                            className={cn(itemClass, "group")}
                          >
                            <span className="min-w-0 flex-1 truncate">{p.label}</span>
                            <CornerDownLeft
                              aria-hidden="true"
                              className="text-muted h-4 w-4 opacity-0 group-data-highlighted:opacity-100"
                            />
                          </Autocomplete.Item>
                        )}
                      </Autocomplete.Collection>
                    </Autocomplete.Group>
                  )}
                </Autocomplete.List>
              </div>
            </Autocomplete.Root>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
