"use client";

import { useOptimistic, useTransition } from "react";
import { setItemStatus } from "@/app/(app)/tareas/actions";
import { StatusButtons } from "@/components/tasks/task-items";
import type { ItemStatus } from "@/lib/tasks/fields";
import type { TaskItem } from "@/lib/tasks/server";

/** Leído / Favorito / Descartar en la ficha de un resultado. */
export function ItemActions({ item }: { item: TaskItem }) {
  const [pending, start] = useTransition();
  // Abrir la ficha ya lo marca como leído (MarkSeen), así que «nuevo» se muestra como leído
  const [status, setStatus] = useOptimistic<ItemStatus>(item.status === "new" ? "seen" : item.status);
  return (
    <StatusButtons
      item={{ ...item, status }}
      pending={pending}
      big
      onStatus={(id: string, next: ItemStatus) =>
        start(async () => {
          setStatus(next);
          await setItemStatus(id, next);
        })
      }
    />
  );
}
