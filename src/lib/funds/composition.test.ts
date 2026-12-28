import { describe, expect, it } from "vitest";
import { combineCompositions, parseComposition } from "./composition";

const b = (SalePosition: string, values: Record<string, number>, Type?: string) => ({
  Type,
  SalePosition,
  BreakdownValues: Object.entries(values).map(([t, Value]) => ({ Type: t, Value })),
});
const fund = (
  stock: number,
  bond: number,
  countries: Record<string, number>,
  sectors: Record<string, number> | null,
) => [
  {
    Portfolios: [
      {
        Date: "2026-10-31T00:00:00",
        AssetAllocations: [
          b("N", { 1: stock, 3: bond, 7: 100 - stock - bond }, "MorningStarDefault"),
          b("L", { 1: stock, 3: bond }, "MorningStarDefault"),
        ],
        CountryExposure: [b("N", { ESP: 1 }, "Equity"), b("L", countries, "Equity"), b("L", { DEU: 100 }, "Bond")],
        ...(sectors && { GlobalStockSectorBreakdown: [b("L", sectors)] }),
        PortfolioHoldings: [
          {
            SecurityName: "Uno",
            DetailHoldingTypeId: "E",
            Weighting: 5,
            CountryId: "USA",
            GlobalSectorId: 311,
            PerformanceId: "P1",
          },
          { SecurityName: "Futuro", DetailHoldingTypeId: "EL", Weighting: 9 },
        ],
      },
    ],
  },
];

describe("composición de la cartera", () => {
  it("lee activos, países y sectores de las acciones y descarta derivados", () => {
    const c = parseComposition(fund(80, 10, { USA: 60, CHN: 40 }, { 311: 100 }))!;
    expect(c).toMatchObject({
      date: "2026-10-31",
      equity: 80,
      countries: { USA: 60, CHN: 40 },
      sectors: { "311": 100 },
    });
    expect(c.assets).toEqual({ stock: 80, bond: 10, cash: 10, other: 0 });
    expect(c.holdings.map((h) => h.name)).toEqual(["Uno"]);
    expect(parseComposition([])).toBeNull();
  });

  it("pesa cada fondo por lo que tiene en acciones y suma el mismo valor", () => {
    const a = parseComposition(fund(100, 0, { USA: 100 }, { 311: 100 }));
    const c = parseComposition(fund(50, 50, { CHN: 100 }, null));
    const r = combineCompositions([a, c, null], [4000, 4000, 2000])!;
    // El fondo sin datos no cuenta: los otros dos pesan la mitad cada uno
    expect(r.assets.stock).toBeCloseTo(75);
    expect(r.countries[0]).toEqual({ code: "USA", pct: expect.closeTo(66.67, 1) });
    expect(r.countries[1]).toEqual({ code: "CHN", pct: expect.closeTo(33.33, 1) });
    expect(r.unknownCountry).toBeCloseTo(0);
    expect(r.unknownSector).toBeCloseTo(33.33, 1);
    expect(r.holdings).toEqual([expect.objectContaining({ name: "Uno", weight: 5, funds: 2 })]);
    expect(r.missing).toEqual([2]);
    expect(combineCompositions([null], [1])).toBeNull();
  });
});
