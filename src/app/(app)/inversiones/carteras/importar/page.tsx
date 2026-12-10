import type { Metadata } from "next";
import { FundImporter } from "@/components/funds/importer";
import { BackLink, Tile, TileTitle } from "@/components/ui";
import { loadTypes } from "@/lib/funds/server";
import { typeTree } from "@/lib/funds/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Importar fondos · Inversiones" };
export const maxDuration = 60;

export default async function ImportFundsPage() {
  const supabase = await createClient();
  const [types, { data }] = await Promise.all([loadTypes(supabase), supabase.from("funds").select("isin")]);
  return (
    <>
      <BackLink href="/inversiones/carteras">Creador de carteras</BackLink>
      <Tile>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TileTitle>Importar fondos</TileTitle>
          <a href="/inversiones/carteras/exportar" className="text-muted hover:text-text text-sm underline">
            Exportar tu catálogo (CSV)
          </a>
        </div>
        <p className="text-muted mt-2 max-w-3xl text-sm">
          Antes de importar verás cada ISIN con su tipo para corregirlo. Los que ya estén en tu catálogo no se duplican.
        </p>
        <div className="mt-5">
          <FundImporter tree={typeTree(types)} types={types} existing={(data ?? []).map((f) => f.isin)} />
        </div>
      </Tile>
    </>
  );
}
