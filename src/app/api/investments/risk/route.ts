import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { dayKey } from "@/lib/datetime";
import { longCloses } from "@/lib/investments/long-history";
import { riskByPeriod } from "@/lib/investments/risk";
import { createClient } from "@/lib/supabase/server";

/** Rentabilidad, volatilidad y máxima caída de un activo a 1, 3 y 5 años, con su propio histórico. */
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });

  const id = z.string().uuid().safeParse(req.nextUrl.searchParams.get("activo"));
  if (!id.success) return NextResponse.json({ error: "Activo no válido" }, { status: 400 });
  const today = dayKey(new Date());

  const { data: asset } = await supabase
    .from("assets")
    .select("price_source, price_symbol")
    .eq("id", id.data)
    .maybeSingle();
  if (!asset) return NextResponse.json({ error: "No existe" }, { status: 404 });

  let points: { date: string; value: number }[] = [];
  if (asset.price_source !== "manual" && asset.price_symbol) points = await longCloses(asset.price_symbol, today);
  if (points.length === 0) {
    // Sin fuente: los precios guardados (suelen cubrir solo desde la compra)
    const { data } = await supabase
      .from("asset_prices")
      .select("price_date, close")
      .eq("asset_id", id.data)
      .order("price_date")
      .limit(3000);
    points = (data ?? []).map((p) => ({ date: p.price_date, value: Number(p.close) }));
  }
  return NextResponse.json(riskByPeriod(points, today), { headers: { "Cache-Control": "private, max-age=3600" } });
}
