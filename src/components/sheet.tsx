"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Drawer } from "@base-ui/react/drawer";
import { X } from "lucide-react";
import { cn } from "@/components/kit/cn";

const CLOSE_EVENT = "sheet:close";

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

const backdropClass =
  "fixed inset-0 min-h-dvh bg-black/55 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none supports-[-webkit-touch-callout:none]:absolute";

/**
 * Ventana modal (Base UI). `side`: panel lateral a la derecha en escritorio y hoja que sube desde
 * abajo en el móvil, que se cierra deslizando; si no, diálogo centrado. Se monta abierta: el padre
 * la quita en `onClose`, que llega cuando termina la animación de cierre.
 */
export function Sheet({
  title,
  onClose,
  side = false,
  children,
}: {
  title: string;
  onClose: () => void;
  side?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const desktop = useMediaQuery("(min-width: 768px)");
  // closeSheet(el) cierra la hoja que contiene al elemento
  const popupRef = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    const close = () => setOpen(false);
    node.addEventListener(CLOSE_EVENT, close);
    return () => node.removeEventListener(CLOSE_EVENT, close);
  }, []);
  const closed = useRef(false);
  const finish = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    onClose();
  }, [onClose]);
  useEffect(() => {
    if (open) return;
    // Por si la animación no llega a avisar (reducir movimiento)
    const t = setTimeout(finish, 600);
    return () => clearTimeout(t);
  }, [open, finish]);
  const done = (isOpen: boolean) => {
    if (!isOpen) finish();
  };

  const header = (Title: typeof Dialog.Title, Close: typeof Dialog.Close) => (
    <div className="flex items-center gap-3 px-(--pad) pt-5 pb-3">
      <Title className="min-w-0 flex-1 truncate text-lg font-bold">{title}</Title>
      <Close
        aria-label="Cerrar"
        className="hover:bg-surface-2 focus-visible:outline-content rounded-full p-2 focus-visible:outline-2"
      >
        <X aria-hidden="true" className="h-5 w-5" />
      </Close>
    </div>
  );

  if (!side) {
    return (
      <Dialog.Root open={open} onOpenChange={setOpen} onOpenChangeComplete={done}>
        <Dialog.Portal>
          <Dialog.Backdrop className={backdropClass} />
          <Dialog.Viewport className="fixed inset-0 z-40 grid place-items-center p-3">
            <Dialog.Popup
              ref={popupRef}
              data-sheet=""
              className={cn(
                "bg-surface-solid text-text border-border rounded-tile flex max-h-[90dvh] w-[min(32rem,calc(100vw-1.5rem))] flex-col overflow-y-auto overscroll-contain border shadow-2xl [backdrop-filter:var(--glass-blur)] outline-none",
                "transition-[scale,opacity] duration-200 ease-out data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0 motion-reduce:transition-none",
              )}
            >
              {header(Dialog.Title, Dialog.Close)}
              <div className="px-(--pad) pb-6">{children}</div>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <Drawer.Root
      open={open}
      onOpenChange={setOpen}
      onOpenChangeComplete={done}
      swipeDirection={desktop ? "right" : "down"}
    >
      <Drawer.Portal>
        <Drawer.Backdrop
          className={cn(backdropClass, "opacity-[calc(1-var(--drawer-swipe-progress,0))] data-swiping:duration-0")}
        />
        <Drawer.Viewport
          className={cn("fixed inset-0 z-40 flex", desktop ? "items-stretch justify-end" : "items-end justify-center")}
        >
          <Drawer.Popup
            ref={popupRef}
            data-sheet=""
            className={cn(
              "bg-surface-solid text-text border-border flex flex-col overflow-y-auto overscroll-contain border shadow-2xl [backdrop-filter:var(--glass-blur)] outline-none",
              "transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-swiping:duration-0 data-swiping:select-none motion-reduce:transition-none",
              desktop
                ? "rounded-l-tile h-dvh w-[32rem] max-w-[calc(100vw-2rem)] [transform:translateX(var(--drawer-swipe-movement-x))] border-r-0 data-ending-style:[transform:translateX(100%)] data-starting-style:[transform:translateX(100%)]"
                : "rounded-t-tile max-h-[88dvh] w-full [transform:translateY(var(--drawer-swipe-movement-y))] border-b-0 pb-[env(safe-area-inset-bottom)] data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)]",
            )}
          >
            {!desktop && <div aria-hidden="true" className="bg-border-strong mx-auto mt-2.5 h-1.5 w-10 rounded-full" />}
            <Drawer.Content className="flex min-h-0 flex-col">
              {header(Drawer.Title as typeof Dialog.Title, Drawer.Close as typeof Dialog.Close)}
              <div className="px-(--pad) pb-6">{children}</div>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** Cierra el Sheet que contiene al elemento (dispara su onClose tras la animación). */
export function closeSheet(el: Element | null) {
  el?.closest("[data-sheet]")?.dispatchEvent(new Event(CLOSE_EVENT));
}
