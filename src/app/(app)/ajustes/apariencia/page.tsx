import type { Metadata } from "next";
import { AppearanceEditor } from "@/components/appearance-editor";
import { Tile, TileTitle } from "@/components/ui";
import { parseAppearance } from "@/lib/appearance/theme";
import { getProfileUi } from "@/lib/supabase/profile-ui";

export const metadata: Metadata = { title: "Apariencia · Ajustes" };

export default async function AppearanceSettingsPage() {
  const profile = await getProfileUi();
  return (
    <Tile>
      <TileTitle>Apariencia</TileTitle>
      <p className="text-muted mt-1 text-sm">Los cambios se ven al momento y se guardan solos.</p>
      <div className="mt-5">
        <AppearanceEditor initial={parseAppearance(profile?.appearance)} />
      </div>
    </Tile>
  );
}
