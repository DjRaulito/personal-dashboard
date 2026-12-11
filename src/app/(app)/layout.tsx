import { AppNav } from "@/components/app-nav";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Menú elegido en Ajustes → Menú (null = el de siempre)
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("nav").maybeSingle();
  return (
    <div>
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
