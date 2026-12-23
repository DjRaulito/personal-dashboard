import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { historyRescaled, morningstarIdOf, sameSeries } = await import("./refresh");

const rows = (closes: Record<string, number>) =>
  Object.entries(closes).map(([price_date, close]) => ({ price_date, close }));

describe("historyRescaled", () => {
  it("detecta un contrasplit 10:1 (el pasado guardado está diez veces por debajo)", () => {
    const stored = rows({
      "2026-12-16": 0.4126,
      "2026-12-17": 0.4046,
      "2026-12-18": 0.3942,
      "2026-12-21": 0.3866,
      "2026-12-22": 3.812,
    });
    const fresh = rows({
      "2026-12-16": 4.126,
      "2026-12-17": 4.046,
      "2026-12-18": 3.942,
      "2026-12-21": 3.866,
      "2026-12-22": 3.812,
      "2026-12-23": 4.01,
    });
    expect(historyRescaled(stored, fresh, "2026-12-22")).toBe(true);
  });

  it("detecta un split 2:1", () => {
    const stored = rows({ "2026-01-05": 200, "2026-01-06": 202, "2026-01-07": 101 });
    const fresh = rows({ "2026-01-05": 100, "2026-01-06": 101, "2026-01-07": 101.5 });
    expect(historyRescaled(stored, fresh, "2026-01-07")).toBe(true);
  });

  it("no salta con un cierre corregido ni con el precio de media sesión de hoy", () => {
    const stored = rows({ "2026-12-18": 129.06, "2026-12-21": 134.96, "2026-12-22": 126.38, "2026-12-23": 120 });
    const fresh = rows({ "2026-12-18": 129.06, "2026-12-21": 131.2, "2026-12-22": 126.38, "2026-12-23": 126.42 });
    expect(historyRescaled(stored, fresh, "2026-12-23")).toBe(false);
  });

  it("no salta sin días en común", () => {
    expect(historyRescaled(rows({ "2026-12-22": 1 }), rows({ "2026-12-23": 10 }), "2026-12-22")).toBe(false);
  });
});

describe("morningstarIdOf", () => {
  it("saca el código de Morningstar de los fondos de Yahoo", () => {
    expect(morningstarIdOf({ kind: "fund", price_symbol: "0P0001T8V7.F" })).toBe("0P0001T8V7");
    expect(morningstarIdOf({ kind: "fund", price_symbol: "ms:F000015UJY" })).toBeNull();
    expect(morningstarIdOf({ kind: "fund", price_symbol: "LU0625737910.LU" })).toBeNull();
    expect(morningstarIdOf({ kind: "stock", price_symbol: "0P0001T8V7.F" })).toBeNull();
  });
});

describe("sameSeries", () => {
  const stored = rows({ "2026-12-15": 1.2794, "2026-12-16": 1.2524, "2026-12-17": 1.2615, "2026-12-21": 1.2866 });
  it("acepta la misma clase del fondo aunque Morningstar tenga más días", () => {
    const ms = [
      { date: "2026-12-15", value: 1.2794 },
      { date: "2026-12-16", value: 1.2524 },
      { date: "2026-12-17", value: 1.2615 },
      { date: "2026-12-18", value: 1.27 },
      { date: "2026-12-21", value: 1.2866 },
      { date: "2026-12-22", value: 1.29 },
    ];
    expect(sameSeries(stored, ms)).toBe(true);
  });
  it("rechaza otra clase o muy pocos días en común", () => {
    expect(sameSeries(stored, [{ date: "2026-12-15", value: 1.2794 }])).toBe(false);
    expect(
      sameSeries(stored, [
        { date: "2026-12-15", value: 1.31 },
        { date: "2026-12-16", value: 1.28 },
        { date: "2026-12-17", value: 1.29 },
      ]),
    ).toBe(false);
  });
});
