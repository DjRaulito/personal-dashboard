import type { Metadata } from "next";
import Link from "next/link";
import { LAPTOP_BASE, LaptopGrid, laptopRows } from "@/components/tasks/laptop-views";
import { ReadBar } from "@/components/tasks/read-state";
import { LAPTOP_SLUG } from "@/lib/tasks/laptops";
import { getTask } from "@/lib/tasks/server";

export const metadata: Metadata = { title: "Posibilidades · Portátiles" };

export default async function LaptopsPage({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string; sinver?: string }>;
}) {
  const task = await getTask(LAPTOP_SLUG);
  const sp = await searchParams;
  const discarded = sp.ver === "descartados";
  const onlyUnread = !discarded && sp.sinver === "1";
  const items = task?.items ?? [];
  const now = Date.now();
  const all = laptopRows(
    items.filter((i) => (discarded ? i.status === "discarded" : i.status !== "discarded")),
    now,
  );
  const unread = all.filter((r) => r.item.status === "new").length;
  const rows = onlyUnread ? all.filter((r) => r.item.status === "new") : all;
  const hidden = items.filter((i) => i.status === "discarded").length;
  return (
    <>
      {!discarded && (
        <ReadBar
          count={unread}
          active={onlyUnread}
          base={LAPTOP_BASE}
          slug={LAPTOP_SLUG}
          taskUnread={items.filter((i) => i.status === "new").length}
        />
      )}
      <LaptopGrid
        rows={rows}
        now={now}
        empty={
          discarded
            ? "No has descartado ninguno."
            : onlyUnread
              ? "Ya has leído todos."
              : "La tarea aún no ha guardado portátiles."
        }
      />
      {(hidden > 0 || discarded) && (
        <Link
          href={discarded ? LAPTOP_BASE : `${LAPTOP_BASE}?ver=descartados`}
          className="text-muted hover:text-text self-start text-sm underline-offset-2 hover:underline"
        >
          {discarded ? "← Volver a las posibilidades" : `Ver descartados (${hidden})`}
        </Link>
      )}
    </>
  );
}
