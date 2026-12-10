import type { Metadata } from "next";
import { TypesEditor } from "@/components/funds/types-editor";
import { BackLink, Tile, TileTitle } from "@/components/ui";
import { loadTypes } from "@/lib/funds/server";
import { typeTree } from "@/lib/funds/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tipos de fondo · Inversiones" };

export default async function FundTypesPage() {
  const supabase = await createClient();
  const [types, { data: funds }] = await Promise.all([
    loadTypes(supabase),
    supabase.from("funds").select("type_id, subtype_id"),
  ]);
  const counts: Record<string, number> = {};
  for (const f of funds ?? []) {
    counts[f.type_id] = (counts[f.type_id] ?? 0) + 1;
    if (f.subtype_id) counts[f.subtype_id] = (counts[f.subtype_id] ?? 0) + 1;
  }
  return (
    <>
      <BackLink href="/inversiones/carteras">Creador de carteras</BackLink>
      <Tile>
        <TileTitle>Tipos de fondo</TileTitle>
        <p className="text-muted mt-2 max-w-3xl text-sm">
          Cada tipo es una tabla del catálogo y una línea del reparto de la cartera. Los subtipos son opcionales:
          agrupan los fondos dentro de la tabla de su tipo. El orden de aquí es el de las tablas.
        </p>
        <div className="mt-5">
          <TypesEditor tree={typeTree(types)} counts={counts} />
        </div>
      </Tile>
    </>
  );
}
