import type { Metadata } from "next";
import { NavEditor } from "@/components/nav-editor";
import { Tile, TileTitle } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Menú · Ajustes" };

export default async function MenuSettingsPage() {
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("nav").maybeSingle();
  return (
    <Tile>
      <TileTitle>Menú</TileTitle>
      <p className="text-muted mt-1 text-sm">Elige qué secciones salen en la barra y en qué orden.</p>
      <div className="mt-5">
        <NavEditor initial={profile?.nav ?? null} />
      </div>
    </Tile>
  );
}
