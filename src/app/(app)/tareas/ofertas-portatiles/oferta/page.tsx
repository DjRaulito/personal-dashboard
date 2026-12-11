import type { Metadata } from "next";
import { LAPTOP_BASE, LaptopGrid, laptopRows } from "@/components/tasks/laptop-views";
import { ReadBar } from "@/components/tasks/read-state";
import { LAPTOP_SLUG } from "@/lib/tasks/laptops";
import { getTask } from "@/lib/tasks/server";

export const metadata: Metadata = { title: "En oferta · Portátiles" };

export default async function LaptopDealsPage({ searchParams }: { searchParams: Promise<{ sinver?: string }> }) {
  const onlyUnread = (await searchParams).sinver === "1";
  const task = await getTask(LAPTOP_SLUG);
  const now = Date.now();
  const all = laptopRows(
    (task?.items ?? []).filter((i) => !i.removedAt && i.status !== "discarded"),
    now,
  ).filter((r) => r.onSale);
  const unread = all.filter((r) => r.item.status === "new").length;
  const rows = onlyUnread ? all.filter((r) => r.item.status === "new") : all;
  return (
    <>
      <p className="text-muted text-sm">
        Los que la tarea marca como oferta, los que están por debajo de su precio de referencia y los que han bajado
        esta semana.
      </p>
      <ReadBar
        count={unread}
        active={onlyUnread}
        base={`${LAPTOP_BASE}/oferta`}
        slug={LAPTOP_SLUG}
        taskUnread={(task?.items ?? []).filter((i) => i.status === "new").length}
      />
      <LaptopGrid rows={rows} now={now} empty={onlyUnread ? "Ya has leído todos." : "Hoy no hay ninguno en oferta."} />
    </>
  );
}
