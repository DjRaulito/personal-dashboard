import type { Metadata } from "next";
import { FundsLibrary } from "@/components/funds/library";
import { fundsToday, loadCatalog, loadPortfolios, loadTypes, pendingFundsCount } from "@/lib/funds/server";
import { typeTree } from "@/lib/funds/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Fondos · Inversiones" };
// Las acciones de esta página descargan precios por tandas
export const maxDuration = 60;

export default async function FundsPage() {
  const supabase = await createClient();
  const [types, funds, portfolios, pending] = await Promise.all([
    loadTypes(supabase),
    loadCatalog(supabase),
    loadPortfolios(supabase),
    pendingFundsCount(supabase),
  ]);
  return (
    <FundsLibrary today={fundsToday()} tree={typeTree(types)} funds={funds} portfolios={portfolios} pending={pending} />
  );
}
