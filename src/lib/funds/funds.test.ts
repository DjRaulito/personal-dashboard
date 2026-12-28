import { describe, expect, it } from "vitest";
import { candidatesFromSheets, candidatesFromText } from "./import";
import { extractIsins, isValidIsin } from "./isin";
import { addDays, packHistory, periodStats, periodWindow, unpackHistory, type Point } from "./metrics";
import { simulate, weightedAverage, xirr } from "./simulate";
import { correlationMatrix, toBasisPoints } from "./correlation";
import { parseMorningstarFind } from "@/lib/investments/morningstar";
import { BENCHMARK_PROXIES, proposeBenchmark } from "./benchmark";
import {
  DEFAULT_TYPES,
  looksDistributing,
  matchType,
  normalizeTypeText,
  typeFromCategory,
  type FundType,
} from "./types";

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

describe("typeFromCategory", () => {
  const types: FundType[] = [];
  let pos = 0;
  for (const t of DEFAULT_TYPES) {
    const id = `t${pos}`;
    types.push({ id, parentId: null, name: t.name, position: pos++, expectedReturn: null, color: null });
    for (const [j, c] of (t.children ?? []).entries())
      types.push({ id: `${id}-${j}`, parentId: id, name: c, position: j, expectedReturn: null, color: null });
  }
  const name = (r: { typeId: string; subtypeId: string | null } | null) =>
    [types.find((t) => t.id === r?.typeId)?.name, types.find((t) => t.id === r?.subtypeId)?.name]
      .filter(Boolean)
      .join(" / ");

  it("encaja las categorías de Morningstar con tus tipos", () => {
    expect(name(typeFromCategory("Monetarios EUR", "x", types))).toBe("Monetario");
    expect(name(typeFromCategory("RF Diversificada Corto Plazo EUR", "x", types))).toBe("Renta fija corto plazo");
    expect(name(typeFromCategory("RF Diversificada EUR", "x", types))).toBe("Renta fija medio plazo");
    expect(name(typeFromCategory("Mixtos Moderados EUR", "x", types))).toBe("Mixto / Moderado");
    expect(name(typeFromCategory("RV Global Emergentes", "x", types))).toBe("Renta variable / Emergentes");
    expect(name(typeFromCategory("RV Global Cap. Grande Blend", "Vanguard Global Stock Index", types))).toBe(
      "Renta variable / Indexados",
    );
    expect(name(typeFromCategory("Materias Primas - Metales Preciosos", "x", types))).toBe("Otros / Materias primas");
    expect(name(typeFromCategory(null, "x", types))).toBe("Otros");
  });
});

describe("parseMorningstarFind", () => {
  it("lee código, ISIN y nombre de fondos y ETF, sin duplicados ni acciones", () => {
    const r = (v: object) => ({ type: "security", value: v });
    const hits = parseMorningstarFind({
      results: [
        r({ securityID: "A1", shortName: "Fondo A", name: "Largo", isin: "IE00B03HCZ61", investmentType: "FO" }),
        r({ securityID: "A2", shortName: "Repetido", isin: "IE00B03HCZ61", investmentType: "FO" }),
        r({ securityID: "E1", name: "ETF", isin: "IE00B4L5Y983", investmentType: "FE" }),
        r({ securityID: "S1", name: "Acción", isin: "US5324571083", investmentType: "ST" }),
        { type: "topic", value: { id: "x", title: "Tema" } },
      ],
    });
    expect(hits).toEqual([
      { id: "A1", isin: "IE00B03HCZ61", name: "Fondo A", etf: false },
      { id: "E1", isin: "IE00B4L5Y983", name: "ETF", etf: true },
    ]);
    expect(parseMorningstarFind({ nope: 1 })).toEqual([]);
  });
});

describe("correlationMatrix", () => {
  const today = "2026-12-28";
  // Precio de fin de mes a partir de las rentabilidades de los últimos n meses completos
  const series = (rets: number[]) => {
    let v = 100;
    const out = [{ date: new Date(Date.UTC(2026, 11 - rets.length, 0)).toISOString().slice(0, 10), value: v }];
    rets.forEach((r, i) => {
      v *= 1 + r;
      out.push({ date: new Date(Date.UTC(2026, 12 - rets.length + i, 0)).toISOString().slice(0, 10), value: v });
    });
    return out;
  };
  const a = Array.from({ length: 36 }, (_, i) => Math.sin(i * 1.7) / 50);

  it("da 1 con lo mismo, −1 con lo contrario y no cuenta el mes en curso", () => {
    const same = [...series(a), { date: "2026-12-20", value: 1 }];
    const r = correlationMatrix([series(a), same, series(a.map((x) => -x))], [0.5, 0.3, 0.2], today, 36);
    expect(r.cells[1][0]).toEqual({ value: expect.closeTo(1, 6), months: 36 });
    expect(r.cells[2][0].value).toBeCloseTo(-1, 6);
    expect(r.highest).toMatchObject({ i: 1, j: 0 });
    expect(r.uncovered).toEqual([]);
  });

  it("deja vacío solo el fondo que no cubre el plazo y rellena el resto", () => {
    const funds = [series(a), series(a.slice(-14)), series(a.map((x) => x / 2)), []];
    const r = correlationMatrix(funds, [1, 1, 1, 1], today, 36);
    expect(r.uncovered).toEqual([1, 3]);
    expect(r.cells[1][0]).toEqual({ value: null, months: 14 });
    expect(r.cells[2][1].value).toBeNull();
    expect(r.cells[2][0].value).toBeCloseTo(1, 6);
    expect(r.average).toBeCloseTo(1, 6);
  });

  it("a 12 meses entra también el fondo nuevo", () => {
    const r = correlationMatrix([series(a), series(a.slice(-14))], [1, 1], today, 12);
    expect(r.uncovered).toEqual([]);
    expect(r.cells[1][0]).toEqual({ value: expect.closeTo(1, 6), months: 12 });
  });

  it("los pesos suman siempre 100 %", () => {
    expect(toBasisPoints([1, 1, 1]).reduce((s, v) => s + v, 0)).toBe(10_000);
  });
});

describe("proposeBenchmark", () => {
  const f = (weightBp: number, typeName: string, name = "Fondo", subtypeName: string | null = null) => ({
    weightBp,
    name,
    category: null,
    typeName,
    subtypeName,
  });

  it("usa el índice de cada fondo con su peso", () => {
    expect(
      proposeBenchmark([
        f(5000, "Renta variable", "Vanguard Global Stock Index"),
        f(2500, "Renta variable", "iShares MSCI World Small Cap"),
        f(2500, "Renta fija corto plazo"),
      ]),
    ).toEqual([
      { key: "world", weightBp: 5000 },
      { key: "small", weightBp: 2500 },
      { key: "govShort", weightBp: 2500 },
    ]);
  });

  it("reparte los mixtos entre bolsa y bonos y suma exactamente 100 %", () => {
    const r = proposeBenchmark([
      f(3333, "Mixto", "x", "Moderado"),
      f(3333, "Monetario"),
      f(3334, "Renta variable", "Emerging Markets"),
    ]);
    expect(r.reduce((s, x) => s + x.weightBp, 0)).toBe(10_000);
    expect(r.map((x) => x.key).sort()).toEqual(["agg", "cash", "em", "world"]);
  });

  it("los ISIN de los índices son válidos", () => {
    for (const p of Object.values(BENCHMARK_PROXIES)) expect(isValidIsin(p.isin)).toBe(true);
  });
});
