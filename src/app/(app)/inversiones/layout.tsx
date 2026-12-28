import { PageShell, SectionHead } from "@/components/page-header";
import { SectionChrome } from "@/components/investments/section-chrome";
import { SectionTabs } from "@/components/section-tabs";

const TABS = [
  { href: "/inversiones", label: "Resumen", exact: true },
  { href: "/inversiones/posiciones", label: "Posiciones", also: ["/inversiones/importar"] },
  { href: "/inversiones/rentabilidad", label: "Rentabilidad" },
  { href: "/inversiones/fondos", label: "Fondos" },
  { href: "/inversiones/carteras", label: "Carteras" },
];

export default function InvestmentsLayout({ children }: { children: React.ReactNode }) {
  return (
    <PageShell>
      <SectionChrome>
        <SectionHead title="Inversiones" tabs={<SectionTabs label="Inversiones" tabs={TABS} />} />
      </SectionChrome>
      {children}
    </PageShell>
  );
}
