import { NextResponse } from "next/server";
import { FUND_PERIODS } from "@/lib/funds/metrics";
import { loadCatalog, loadTypes } from "@/lib/funds/server";
import { createClient } from "@/lib/supabase/server";

// Catálogo de fondos en CSV (punto y coma y BOM para que Excel en español lo abra bien)
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const [types, funds] = await Promise.all([loadTypes(supabase), loadCatalog(supabase)]);
  const name = new Map(types.map((t) => [t.id, t.name]));
  const pct = (v: number | null | undefined) => (v == null ? "" : (v * 100).toFixed(2).replace(".", ","));
  const cell = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = [
    "Nombre",
    "ISIN",
    "Tipo",
    "Subtipo",
    "Gastos %",
    "Favorito",
    "Reparto",
    ...FUND_PERIODS.flatMap((p) => [`Rent. ${p} %`, `Vol. ${p} %`, `Caída ${p} %`]),
    "Nota",
  ];
  const lines = funds.map((f) =>
    [
      f.name,
      f.isin,
      name.get(f.typeId) ?? "",
      f.subtypeId ? (name.get(f.subtypeId) ?? "") : "",
      pct(f.ter),
      f.favorite ? "sí" : "",
      f.distributing ? "sí" : "",
      ...FUND_PERIODS.flatMap((p) => [pct(f.metrics[p]?.ret), pct(f.metrics[p]?.vol), pct(f.metrics[p]?.maxDrawdown)]),
      f.note,
    ]
      .map((v) => cell(String(v)))
      .join(";"),
  );
  const body = "﻿" + [header.join(";"), ...lines].join("\r\n");
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="fondos.csv"',
      "Cache-Control": "no-store",
    },
  });
}
