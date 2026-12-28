import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PositionView } from "@/components/investments/position-view";
import { boardAssets } from "@/lib/investments/board-assets";
import { getPortfolio } from "@/lib/investments/server";

export const metadata: Metadata = { title: "Posición · Inversiones" };

export default async function PositionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pf = await getPortfolio();
  const asset = boardAssets(pf).find((a) => a.id === id);
  if (!asset) notFound();
  return <PositionView asset={asset} today={pf.today} />;
}
