"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { Trash2 } from "lucide-react";
import { deleteAsset } from "@/app/(app)/inversiones/actions";
import { closeSheet, Sheet } from "@/components/sheet";
import { buttonClass } from "@/components/ui";
import { notify } from "@/components/kit/feedback";
import type { MenuEntry } from "@/components/kit/menu";
import type { BoardAsset } from "@/lib/investments/board";
import { AssetSettings } from "./asset-settings";
import { TradeForm, tradeTitle, type TradeMode } from "./trade-form";

type Dialog =
  { kind: "trade"; mode: TradeMode } | { kind: "edit"; asset: BoardAsset } | { kind: "delete"; asset: BoardAsset };

export type PositionActions = Record<"buy" | "sell" | "close" | "operation" | "edit" | "remove", () => void>;

/** Comprar y, si queda algo en cartera, vender. */
export const tradeItems = (a: BoardAsset, actions: PositionActions): MenuEntry[] => [
  { label: "Comprar", onSelect: actions.buy },
  ...(a.open ? [{ label: "Vender", onSelect: actions.sell }] : []),
];

/** Cerrar, editar y eliminar. */
export const manageItems = (a: BoardAsset, actions: PositionActions): MenuEntry[] => [
  ...(a.open ? [{ label: "Cerrar posición", onSelect: actions.close }] : []),
  { label: "Editar", onSelect: actions.edit },
  { kind: "separator" },
  { label: "Eliminar", onSelect: actions.remove, danger: true },
];

/** Formularios de una posición (operar, editar, eliminar), iguales en la lista y en su página. */
export function usePositionDialogs({
  assets,
  today,
  onDeleted,
}: {
  assets: BoardAsset[];
  today: string;
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const actionsFor = (asset: BoardAsset): PositionActions => ({
    buy: () => setDialog({ kind: "trade", mode: { kind: "buy", asset } }),
    sell: () => setDialog({ kind: "trade", mode: { kind: "sell", asset } }),
    close: () => setDialog({ kind: "trade", mode: { kind: "close", asset } }),
    operation: () => setDialog({ kind: "trade", mode: { kind: "operation", asset } }),
    edit: () => setDialog({ kind: "edit", asset }),
    remove: () => setDialog({ kind: "delete", asset }),
  });

  const dialogs = (
    <>
      {dialog?.kind === "trade" && (
        <Sheet title={tradeTitle(dialog.mode)} onClose={close}>
          <TradeForm
            mode={dialog.mode}
            assets={assets}
            today={today}
            onDone={(assetId, message) => {
              notify(
                message,
                dialog.mode.kind === "new"
                  ? { action: { label: "Ver", onClick: () => router.push(`/inversiones/posiciones/${assetId}`) } }
                  : {},
              );
              router.refresh();
            }}
          />
        </Sheet>
      )}
      {dialog?.kind === "edit" && (
        <Sheet title={`Editar · ${dialog.asset.name}`} onClose={close}>
          <AssetSettings
            asset={{
              id: dialog.asset.id,
              name: dialog.asset.name,
              isin: dialog.asset.isin,
              kind: dialog.asset.kind,
              price_source: dialog.asset.priceSource,
              price_symbol: dialog.asset.priceSymbol,
              currency: dialog.asset.currency,
            }}
            today={today}
          />
        </Sheet>
      )}
      {dialog?.kind === "delete" && (
        <Sheet title={`Eliminar · ${dialog.asset.name}`} onClose={close}>
          <DeleteAsset
            asset={dialog.asset}
            onDone={(message) => {
              notify(message);
              if (onDeleted) onDeleted();
              else router.refresh();
            }}
          />
        </Sheet>
      )}
    </>
  );
  return { actionsFor, dialogs, newTrade: () => setDialog({ kind: "trade", mode: { kind: "new" } }) };
}

function DeleteAsset({ asset, onDone }: { asset: BoardAsset; onDone: (message: string) => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const n = asset.operations.length;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        Se borra <strong>{asset.name}</strong> con{" "}
        <strong>
          {n} {n === 1 ? "operación" : "operaciones"}
        </strong>{" "}
        y sus precios. No se puede deshacer.
      </p>
      {error && (
        <p role="alert" className="text-attention text-sm">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={(e) => {
          const el = e.currentTarget;
          start(async () => {
            const r = await deleteAsset(asset.id);
            if (!r.ok) return setError(r.message);
            onDone(r.message);
            closeSheet(el);
          });
        }}
        className={clsx(buttonClass.danger, "border-expense self-start border")}
      >
        <Trash2 aria-hidden="true" className="h-4 w-4" /> {pending ? "Borrando…" : `Eliminar y borrar ${n} operaciones`}
      </button>
    </div>
  );
}
