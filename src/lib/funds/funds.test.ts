import { describe, expect, it } from "vitest";
import { candidatesFromSheets, candidatesFromText } from "./import";
import { extractIsins, isValidIsin } from "./isin";
import { addDays, packHistory, periodStats, periodWindow, unpackHistory, type Point } from "./metrics";
import { simulate, weightedAverage, xirr } from "./simulate";
import { looksDistributing, matchType, normalizeTypeText, type FundType } from "./types";

const TYPES: FundType[] = [
  { id: "mon", parentId: null, name: "Monetario", position: 0, expectedReturn: null, color: null },
  { id: "rfc", parentId: null, name: "Renta fija corto plazo", position: 1, expectedReturn: null, color: null },
  { id: "rfm", parentId: null, name: "Renta fija medio plazo", position: 2, expectedReturn: null, color: null },
  { id: "rv", parentId: null, name: "Renta variable", position: 3, expectedReturn: null, color: null },
  { id: "rv-em", parentId: "rv", name: "Emergentes", position: 0, expectedReturn: null, color: null },
  { id: "mix", parentId: null, name: "Mixto", position: 4, expectedReturn: null, color: null },
  { id: "alt", parentId: null, name: "Alternativo", position: 5, expectedReturn: null, color: null },
  { id: "otr", parentId: null, name: "Otros", position: 6, expectedReturn: null, color: null },
  { id: "otr-mp", parentId: "otr", name: "Materias primas", position: 0, expectedReturn: null, color: null },
];

/** Serie diaria (días laborables) con crecimiento constante. */
function series(from: string, to: string, start: number, yearly: number, wiggle = 0): Point[] {
  const out: Point[] = [];
  let d = from;
  let i = 0;
  while (d <= to) {
    const day = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) {
      const t = (Date.parse(d) - Date.parse(from)) / 86_400_000 / 365.25;
      out.push({ date: d, value: start * (1 + yearly) ** t * (1 + (i % 2 ? wiggle : -wiggle)) });
      i++;
    }
    d = addDays(d, 1);
  }
  return out;
}

describe("ISIN", () => {
  it("valida la cifra de control", () => {
    expect(isValidIsin("IE00BYX5NX33")).toBe(true);
    expect(isValidIsin("FR0000989626")).toBe(true);
    expect(isValidIsin("ES0119199000")).toBe(true);
    expect(isValidIsin("IE00BYX5NX34")).toBe(false);
    expect(isValidIsin("EUNL")).toBe(false);
  });
  it("encuentra ISINs en enlaces y pegados", () => {
    expect(extractIsins("https://www.finect.com/etfs/IE00B4L5Y983-Ishares_core_msci_world")).toEqual(["IE00B4L5Y983"]);
    expect(extractIsins("LU1931536152LU1931536152")).toEqual(["LU1931536152"]);
    expect(extractIsins("XS2434891219 / FBTCG")).toEqual(["XS2434891219"]);
    expect(extractIsins("https://www.finect.com/fondos-inversion/abcdefghij12")).toEqual([]);
  });
});

describe("tipos", () => {
  it("normaliza abreviaturas y plurales", () => {
    expect(normalizeTypeText("RF corto plazo")).toBe("renta fija corto plazo");
    expect(normalizeTypeText("Monetarios")).toBe("monetario");
  });
  it("empareja pestañas con tipos y subtipos", () => {
    expect(matchType("Monetarios", TYPES)).toEqual({ typeId: "mon", subtypeId: null });
    expect(matchType("RF corto plazo", TYPES)).toEqual({ typeId: "rfc", subtypeId: null });
    expect(matchType("Renta Variable", TYPES)).toEqual({ typeId: "rv", subtypeId: null });
    expect(matchType("Alternativos", TYPES)).toEqual({ typeId: "alt", subtypeId: null });
    expect(matchType("Mixtos", TYPES)).toEqual({ typeId: "mix", subtypeId: null });
    expect(matchType("Materias primas", TYPES)).toEqual({ typeId: "otr", subtypeId: "otr-mp" });
    expect(matchType("ETFs", TYPES)).toBeNull();
    expect(matchType("RF medio", TYPES)).toEqual({ typeId: "rfm", subtypeId: null });
  });
  it("detecta clases de reparto", () => {
    expect(looksDistributing("iShares Core MSCI World UCITS ETF USD (Acc)")).toBe(false);
    expect(looksDistributing("Fidelity Global Equity Income Fund A-MINCOME(G)-EUR")).toBe(true);
    expect(looksDistributing("Vanguard FTSE All-World UCITS ETF (USD) Distributing")).toBe(true);
  });
});

describe("importar", () => {
  it("lee pestañas, prefiere el ISIN de la celda al del enlace y no duplica", () => {
    const sheets = [
      {
        sheet: "Renta Variable",
        data: [
          ["Nombre", "Isin", "Link", "Vol 12M", "R 12M"],
          [
            "Vanguard Emerging Markets Stock Index Fund",
            "IE0031786696",
            "https://www.finect.com/fondos-inversion/LU0115763970-Fidelity",
            0.11,
            0.09,
          ],
        ],
      },
      {
        sheet: "ETFs",
        data: [["iShares Core MSCI World UCITS ETF", "EUNL", "https://www.finect.com/etfs/IE00B4L5Y983-Ishares", 0.15]],
      },
      { sheet: "Cartera1", data: [["Renta Variable"], [0.2, "Vanguard EM", "IE0031786696", "https://x"]] },
    ];
    const c = candidatesFromSheets(sheets, TYPES);
    expect(c.map((x) => x.isin)).toEqual(["IE0031786696", "IE00B4L5Y983"]);
    expect(c[0]).toMatchObject({ typeId: "rv", name: "Vanguard Emerging Markets Stock Index Fund" });
    expect(c[1]).toMatchObject({ typeId: null, name: "iShares Core MSCI World UCITS ETF" });
  });
  it("acepta texto pegado con el tipo al lado", () => {
    const c = candidatesFromText("FR0000989626\tMonetario\nIE00BYX5NX33 ; Renta variable\nnada", TYPES);
    expect(c).toMatchObject([
      { isin: "FR0000989626", typeId: "mon" },
      { isin: "IE00BYX5NX33", typeId: "rv" },
    ]);
  });
});

describe("métricas por periodo", () => {
  const today = "2026-12-10";
  const pts = series("2021-06-01", today, 100, 0.1, 0.002);
  it("define 1A como el año natural anterior", () => {
    expect(periodWindow("1A", today)).toEqual({ start: "2024-12-31", end: "2025-12-31", annualize: false });
    expect(periodWindow("YTD", today).start).toBe("2025-12-31");
  });
  it("anualiza 3A y no 12M", () => {
    expect(periodStats(pts, "3A", today)!.ret).toBeCloseTo(0.1, 2);
    expect(periodStats(pts, "12M", today)!.ret).toBeCloseTo(0.1, 2);
    expect(periodStats(pts, "YTD", today)!.ret).toBeLessThan(0.1);
    expect(periodStats(pts, "5A", today)).not.toBeNull();
  });
  it("da null si el histórico no cubre el periodo", () => {
    const young = series("2025-03-01", today, 10, 0.05);
    expect(periodStats(young, "3A", today)).toBeNull();
    expect(periodStats(young, "12M", today)).not.toBeNull();
    expect(periodStats(young, "1A", today)).toBeNull();
  });
  it("calcula la máxima caída", () => {
    const p: Point[] = [
      { date: "2026-01-02", value: 100 },
      { date: "2026-03-02", value: 120 },
      { date: "2026-05-04", value: 90 },
      { date: "2026-12-09", value: 130 },
    ];
    const s = periodStats(p, "YTD", today)!;
    expect(s.maxDrawdown).toBeCloseTo(-0.25, 5);
    expect([s.peakDate, s.troughDate]).toEqual(["2026-03-02", "2026-05-04"]);
  });
  it("empaqueta y desempaqueta el histórico", () => {
    const short = pts.slice(0, 50);
    const back = unpackHistory(packHistory(short));
    expect(back.map((p) => p.date)).toEqual(short.map((p) => p.date));
    expect(back[10].value).toBeCloseTo(short[10].value, 3);
  });
});

describe("simulación", () => {
  const today = "2026-12-10";
  const a = series("2020-01-01", today, 10, 0.08);
  const b = series("2020-01-01", today, 50, 0.02);
  it("invierte una vez y deja derivar los pesos", () => {
    const r = simulate({
      series: [a, b],
      weights: [0.5, 0.5],
      period: "3A",
      today,
      mode: "unica",
      amount: 10000,
      monthly: 0,
    })!;
    expect(r.partial).toBe(false);
    expect(r.invested).toBe(10000);
    // Sin reequilibrar: algo más que la media de 8 % y 2 %
    expect(r.stats.ret).toBeGreaterThan(0.05);
    expect(r.stats.ret).toBeLessThan(0.08);
    expect(r.finalValue).toBeCloseTo(5000 * 1.08 ** 3 + 5000 * 1.02 ** 3, -1);
  });
  it("aporta cada mes en DCA y calcula la TIR", () => {
    const r = simulate({ series: [a], weights: [1], period: "3A", today, mode: "dca", amount: 0, monthly: 100 })!;
    expect(r.invested).toBeGreaterThanOrEqual(3600);
    expect(r.invested).toBeLessThanOrEqual(3700);
    expect(r.irr!).toBeCloseTo(0.08, 2);
    expect(r.gain).toBeGreaterThan(0);
  });
  it("avisa cuando un fondo es más joven que el periodo", () => {
    const young = series("2025-01-02", today, 10, 0.05);
    const r = simulate({
      series: [a, young],
      weights: [1, 1],
      period: "5A",
      today,
      mode: "unica",
      amount: 1000,
      monthly: 0,
    })!;
    expect(r.partial).toBe(true);
    expect(r.stats.from).toBe("2025-01-02");
  });
  it("TIR y medias", () => {
    expect(
      xirr([
        { date: "2025-01-01", amount: -100 },
        { date: "2026-01-01", amount: 110 },
      ]),
    ).toBeCloseTo(0.1, 2);
    expect(weightedAverage([0.1, 0.2], [0.5, 0.5])).toBeCloseTo(0.15);
    expect(weightedAverage([0.1, null], [0.5, 0.5])).toBeNull();
  });
});
