import { describe, expect, it } from "vitest";
import { boardSummary, dayPriceChange, matchAsset, positionPnl, sortBoard } from "./board";

describe("inversiones · buscar activo", () => {
  const asset = { name: "Fondo Índice Mundial", isin: "IE00B4L5Y983", priceSymbol: "IWDA.AS" };

  it("encuentra por nombre sin tildes, por ISIN o por símbolo", () => {
    expect(matchAsset(asset, "indice")).toBe(true);
    expect(matchAsset(asset, "ie00b4")).toBe(true);
    expect(matchAsset(asset, "iwda")).toBe(true);
    expect(matchAsset(asset, "europa")).toBe(false);
    expect(matchAsset(asset, "  ")).toBe(false);
  });
});

describe("inversiones · resumen de posiciones", () => {
  const base = {
    isin: null,
    kind: "fund" as const,
    currency: "EUR",
    priceSource: "manual",
    priceSymbol: null,
    priceOrigin: "",
    lastPrice: null,
    lastPriceDate: null,
    avgCostEur: null,
    realizedEur: 0,
    dividendsEur: 0,
    feesEur: 0,
    weight: 0,
    closedOn: null,
  };
  const buy = (cashEur: number) => ({
    id: "op",
    type: "buy" as const,
    date: "2026-01-02",
    quantity: 1,
    price: null,
    cashEur,
    isSplit: false,
    source: "manual",
    notes: null,
  });

  it("suma valor, B/P diario, abierto, cerrado y total", () => {
    const s = boardSummary([
      // Abierta: coste 1000, vale 1100, hoy +10 (ayer 1090)
      {
        ...base,
        id: "a",
        name: "A",
        open: true,
        quantity: 1,
        costEur: 1000,
        valueEur: 1100,
        dayChangePct: 10 / 1090,
        dayChangeEur: 10,
        resultEur: 0,
        operations: [buy(1000)],
      },
      // Abierta sin precio de ayer: no cuenta para el diario
      {
        ...base,
        id: "b",
        name: "B",
        open: true,
        quantity: 1,
        costEur: 500,
        valueEur: 400,
        dayChangePct: null,
        dayChangeEur: 0,
        resultEur: 0,
        operations: [buy(500)],
      },
      // Cerrada: compró 200, ganó 50
      {
        ...base,
        id: "c",
        name: "C",
        open: false,
        quantity: 0,
        costEur: 0,
        valueEur: 0,
        dayChangePct: null,
        dayChangeEur: 0,
        realizedEur: 50,
        resultEur: 50,
        operations: [buy(200)],
      },
    ]);
    expect(s.valueEur).toBe(1500);
    expect(s.day.eur).toBe(10);
    expect(s.day.pct).toBeCloseTo(10 / 1090);
    expect(s.open.eur).toBe(0);
    expect(s.open.pct).toBe(0);
    expect(s.closed.eur).toBe(50);
    expect(s.closed.pct).toBeCloseTo(0.25);
    expect(s.total.eur).toBe(50);
    expect(s.total.pct).toBeCloseTo(50 / 1700);
  });

  it("B/P de una posición con venta parcial: abiertas, cerradas y totales", () => {
    // Compró 4850 en total; quedan 4360 de coste que valen 5380; vendió por 630 lo que costó 490
    const a = {
      ...base,
      id: "d",
      name: "D",
      open: true,
      quantity: 400,
      costEur: 4360,
      valueEur: 5380,
      dayChangePct: 13.45 / 13.3 - 1,
      dayChangeEur: 60,
      resultEur: 0,
      realizedEur: 140,
      lastPrice: 13.45,
      operations: [buy(1960), buy(1680), buy(1210), { ...buy(0), isSplit: true, cashEur: 999 }],
    };
    const p = positionPnl(a);
    expect(p.open.eur).toBe(1020);
    expect(p.open.pct).toBeCloseTo(0.2339, 4);
    expect(p.closed.eur).toBe(140);
    expect(p.closed.pct).toBeCloseTo(0.2857, 4);
    expect(p.total.eur).toBe(1160);
    expect(p.total.pct).toBeCloseTo(0.2392, 4);
    expect(dayPriceChange(a)).toBeCloseTo(0.15);
    // La cabecera de la lista cuenta también las ventas parciales
    expect(boardSummary([a]).closed.eur).toBe(140);
    expect(boardSummary([a]).total.eur).toBe(1160);
  });

  it("solo dividendos: hay cerradas en euros, sin porcentaje", () => {
    const p = positionPnl({
      ...base,
      id: "e",
      name: "E",
      open: true,
      quantity: 1,
      costEur: 100,
      valueEur: 100,
      dayChangePct: null,
      dayChangeEur: 0,
      resultEur: 0,
      dividendsEur: 5,
      feesEur: 1,
      operations: [buy(100)],
    });
    expect(p.closed).toEqual({ eur: 4, pct: null });
  });

  it("sin posiciones no divide por cero", () => {
    const s = boardSummary([]);
    expect(s.day.pct).toBeNull();
    expect(s.open.pct).toBeNull();
    expect(s.total.pct).toBeNull();
  });
});

describe("inversiones · ordenar posiciones", () => {
  const a = (id: string, valueEur: number, costEur: number, dayChangePct: number | null) =>
    ({
      id,
      name: id,
      open: true,
      valueEur,
      costEur,
      dayChangePct,
      dayChangeEur: dayChangePct == null ? 0 : (valueEur * dayChangePct) / (1 + dayChangePct),
    }) as Parameters<typeof sortBoard>[0][number];
  const list = [a("x", 100, 90, 0.01), a("y", 300, 350, -0.02), a("z", 200, 100, null)];
  const ids = (l: { id: string }[]) => l.map((v) => v.id).join("");

  it("por B/P abierto, en € y en %", () => {
    expect(ids(sortBoard(list, "pnl", "desc", "open"))).toBe("zxy");
    expect(ids(sortBoard(list, "pnlPct", "asc", "open"))).toBe("yxz");
  });

  it("por B/P diario deja al final las que no tienen dato de ayer, en los dos sentidos", () => {
    expect(ids(sortBoard(list, "pnl", "desc", "day"))).toBe("xyz");
    expect(ids(sortBoard(list, "pnl", "asc", "day"))).toBe("yxz");
  });

  it("por valor", () => {
    expect(ids(sortBoard(list, "value", "desc", "open"))).toBe("yzx");
  });
});
