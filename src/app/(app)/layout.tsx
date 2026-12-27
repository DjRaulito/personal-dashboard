import type { Viewport } from "next";
import { AppNav } from "@/components/app-nav";
import { appearanceCss, parseAppearance, themeColor } from "@/lib/appearance/theme";
import { getProfileUi } from "@/lib/supabase/profile-ui";

export async function generateViewport(): Promise<Viewport> {
  const profile = await getProfileUi();
  return { themeColor: themeColor(parseAppearance(profile?.appearance)) };
}

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Menú y apariencia elegidos en Ajustes (null = los de siempre)
  const profile = await getProfileUi();
  const css = appearanceCss(parseAppearance(profile?.appearance));
  return (
    <div>
      {/* Solo colores calculados a partir de identificadores conocidos: nunca texto del usuario */}
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <a
        href="#contenido"
        className="bg-selected text-on-selected sr-only z-50 rounded-full px-4 py-2 text-sm font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>
      <AppNav nav={profile?.nav ?? null} />
      <div id="contenido" tabIndex={-1} className="min-w-0 pb-28 outline-none md:pb-0">
        {children}
      </div>
    </div>
  );
}
