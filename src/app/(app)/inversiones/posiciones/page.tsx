import type { Metadata } from "next";
import { redirect } from "next/navigation";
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

const toolbarButton = "max-sm:min-h-11 max-sm:px-2";

export default async function PositionsPage({
  searchParams,
}: {
  searchParams: Promise<{ activo?: string; ver?: string }>;
}) {
  const params = await searchParams;
  // Enlaces antiguos, de cuando el detalle era un panel de esta pantalla
  if (params.activo) redirect(`/inversiones/posiciones/${encodeURIComponent(params.activo)}`);
  const pf = await getPortfolio();
  const board = boardAssets(pf);
  const byKind = new Map<string, number>();
  for (const a of board) if (a.open) byKind.set(a.kind, (byKind.get(a.kind) ?? 0) + a.valueEur);

  return (
    <PositionsBoard assets={board} today={pf.today} initialTab={params.ver === "cerradas" ? "closed" : "open"}>
      {/* Tres botones iguales en una línea; en el móvil, con el nombre corto */}
      <div className="grid grid-cols-3 gap-2 sm:flex sm:justify-end">
        <PriceRefresher
          stale={!pf.lastPriceDate || pf.lastPriceDate < pf.today}
          className={toolbarButton}
          label={
            <>
              <span className="sm:hidden">Precios</span>
              <span className="max-sm:hidden">Actualizar precios</span>
            </>
          }
        />
        <MailSync
          className={toolbarButton}
          label={
            <>
              <span className="sm:hidden">Correo</span>
              <span className="max-sm:hidden">Actualizar desde el correo</span>
            </>
          }
        />
        <ImportExportMenu className={toolbarButton} />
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
