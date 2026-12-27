import type { Metadata } from "next";
import { AllocationBar } from "@/components/investments/charts";
import { PositionsBoard } from "@/components/investments/positions-board";
import { MailSync } from "@/components/investments/mail-sync";
import { PriceRefresher } from "@/components/investments/price-refresher";
import { Tile, TileTitle } from "@/components/ui";
import { boardAssets } from "@/lib/investments/board-assets";
import { getPortfolio } from "@/lib/investments/server";
import { KIND_LABELS } from "@/lib/investments/view";
import { ImportExportMenu } from "@/components/investments/import-export-menu";

export const metadata: Metadata = { title: "Posiciones · Inversiones" };

const KIND_COLORS: Record<string, string> = {
  fund: "bg-finance",
  stock: "bg-content",
  etf: "bg-nutrition",
  pension: "bg-attention",
  other: "bg-extra",
};

export default async function PositionsPage({ searchParams }: { searchParams: Promise<{ activo?: string }> }) {
  const params = await searchParams;
  const pf = await getPortfolio();
  const board = boardAssets(pf);
  const byKind = new Map<string, number>();
  for (const a of board) if (a.open) byKind.set(a.kind, (byKind.get(a.kind) ?? 0) + a.valueEur);

  return (
    <PositionsBoard assets={board} today={pf.today} initialAssetId={params.activo ?? null}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="grow self-center sm:grow-0">
          <PriceRefresher stale={!pf.lastPriceDate || pf.lastPriceDate < pf.today} />
        </div>
        <div className="order-last max-w-sm sm:order-none sm:ml-auto">
          <MailSync />
        </div>
        <ImportExportMenu />
      </div>

      {byKind.size > 0 && (
        <Tile>
          <TileTitle>Reparto por tipo</TileTitle>
          <div className="mt-4">
            <AllocationBar
              parts={[...byKind.entries()].map(([kind, v]) => ({
                label: KIND_LABELS[kind as keyof typeof KIND_LABELS],
                value: v,
                className: KIND_COLORS[kind] ?? "bg-extra",
              }))}
            />
          </div>
        </Tile>
      )}
    </PositionsBoard>
  );
}
