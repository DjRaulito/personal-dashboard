import type { Metadata } from "next";
import { FUND_BASE, FundList, fundRows } from "@/components/tasks/fund-views";
import { ReadBar } from "@/components/tasks/read-state";
import { FUND_SLUG, toEntry } from "@/lib/tasks/fund";
import { getTask } from "@/lib/tasks/server";

export const metadata: Metadata = { title: "Vigilancia · Fondo value" };

export default async function FundWatchPage({ searchParams }: { searchParams: Promise<{ sinver?: string }> }) {
  const onlyUnread = (await searchParams).sinver === "1";
  const task = await getTask(FUND_SLUG);
  const all = fundRows((task?.items ?? []).filter((i) => !i.removedAt)).filter((r) => r.p.state === "vigilancia");
  const unread = all.filter((r) => r.item.status === "new").length;
  const rows = onlyUnread ? all.filter((r) => r.item.status === "new") : all;
  // Las más cerca de su precio de entrada primero
  rows.sort((a, b) => (toEntry(b.p) ?? -Infinity) - (toEntry(a.p) ?? -Infinity));
  const now = Date.now();
  return (
    <>
      <ReadBar
        count={unread}
        active={onlyUnread}
        base={`${FUND_BASE}/vigilancia`}
        slug={FUND_SLUG}
        taskUnread={(task?.items ?? []).filter((i) => i.status === "new").length}
      />
      <FundList rows={rows} kind="vigilancia" now={now} />
    </>
  );
}
