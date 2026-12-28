import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { loadHistories } from "@/lib/funds/server";
import { createClient } from "@/lib/supabase/server";

// Históricos en EUR de los fondos de una cartera (?ids=a,b,c), para simular en el navegador.
// Es una ruta y no una acción de servidor: las acciones van en fila y se pierden al navegar.
export const dynamic = "force-dynamic";

const idsSchema = z.array(z.string().uuid()).min(1).max(60);

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });
  const ids = idsSchema.safeParse((request.nextUrl.searchParams.get("ids") ?? "").split(","));
  if (!ids.success) return NextResponse.json({ error: "Fondos no válidos" }, { status: 400 });
  try {
    return NextResponse.json(await loadHistories(supabase, ids.data), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudieron leer los precios" }, { status: 500 });
  }
}
