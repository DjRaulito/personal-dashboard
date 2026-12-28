import { unstable_cache } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { Composition } from "@/lib/funds/composition";
import { morningstarComposition, MS_PREFIX } from "@/lib/investments/morningstar";
import { createClient } from "@/lib/supabase/server";

// Qué hay dentro de cada fondo (?ids=a,b,c), para el informe en PDF. Los fondos lo publican una vez
// al mes, así que se guarda unos días. null = ese fondo no lo publica o Morningstar no respondió.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const idsSchema = z.array(z.string().uuid()).min(1).max(60);
const PARALLEL = 6;

const cached = unstable_cache(morningstarComposition, ["fund-composition-v1"], { revalidate: 3 * 86_400 });

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });
  const ids = idsSchema.safeParse((request.nextUrl.searchParams.get("ids") ?? "").split(","));
  if (!ids.success) return NextResponse.json({ error: "Fondos no válidos" }, { status: 400 });
  const { data, error } = await supabase.from("funds").select("id, isin, price_symbol").in("id", ids.data);
  if (error) return NextResponse.json({ error: "No se pudieron leer los fondos" }, { status: 500 });

  const out: Record<string, Composition | null> = {};
  const queue = [...(data ?? [])];
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        const code = f.price_symbol?.startsWith(MS_PREFIX) ? f.price_symbol.slice(MS_PREFIX.length) : null;
        // Los fallos no se guardan: la próxima vez se vuelve a intentar
        out[f.id] = await cached(f.isin, code).catch(() => null);
      }
    }),
  );
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
