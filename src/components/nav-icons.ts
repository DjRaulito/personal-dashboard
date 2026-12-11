import { Apple, Brain, ChartLine, House, ListChecks, Settings, Shirt, Wallet, type LucideIcon } from "lucide-react";
import type { NavIcon } from "@/lib/navigation";

/** Icono de cada sección (barra, «Más» y Ajustes → Menú). */
export const NAV_ICONS: Record<NavIcon, LucideIcon> = {
  home: House,
  finance: Wallet,
  investments: ChartLine,
  nutrition: Apple,
  wardrobe: Shirt,
  brain: Brain,
  tasks: ListChecks,
  settings: Settings,
};
