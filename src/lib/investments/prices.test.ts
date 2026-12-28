import { describe, expect, it } from "vitest";
import { parseFrankfurter } from "./fx";
import { currencyFactor, investingToYahoo, parseChart } from "./yahoo";

describe("símbolos de Investing a Yahoo", () => {
  it.each([
    ["CALM.O", "NASDAQ", "CALM"],
    ["OKLO.K", "NYSE", "OKLO"],
    ["SN", "NYSE", "SN"],
    ["OHLA", "BME", "OHLA.MC"],
    ["NXTE.MC", "BME", "NXTE.MC"],
    ["KWSG.DE", "ETR", "KWS.DE"],
    ["HLUNb.CO", "CSE", "HLUN-B.CO"],
    ["TLW.L", "LON", "TLW.L"],
  ])("%s (%s) -> %s", (s, m, y) => expect(investingToYahoo(s, m)).toBe(y));

  it("los fondos se buscan por ISIN", () => {
    expect(investingToYahoo("LP68627290", "LU")).toBeNull();
    expect(investingToYahoo("0P0000TOUY", "LU")).toBeNull();
  });
});

describe("respuesta de Yahoo", () => {
  it("cierres diarios sin nulos", () => {
    const json = {
      chart: {
        result: [
          {
            meta: { currency: "EUR" },
            timestamp: [1762329600, 1762416000, 1762502400],
            indicators: { quote: [{ close: [10.5, null, 11] }] },
          },
        ],
      },
    };
    expect(parseChart(json)).toEqual({
      currency: "EUR",
      points: [
        { date: "2025-11-05", value: 10.5 },
        { date: "2025-11-07", value: 11 },
      ],
    });
  });

  it("la última sesión sin cierre toma el precio de meta.regularMarketPrice", () => {
    // 22, 23 y 24 de diciembre de 2026 a las 08:00 UTC; el 24 llega con el cierre vacío
    const json = {
      chart: {
        result: [
          {
            meta: { currency: "EUR", regularMarketPrice: 3.98, regularMarketTime: 1798113600 },
            timestamp: [1797926400, 1798012800, 1798099200],
            indicators: { quote: [{ close: [4.0195, 4.01, null] }] },
          },
        ],
      },
    };
    expect(parseChart(json).points.at(-1)).toEqual({ date: "2026-12-24", value: 3.98 });
  });

  it("no añade el precio en vivo si su sesión está fuera del rango pedido", () => {
    const json = {
      chart: {
        result: [
          {
            meta: { currency: "EUR", regularMarketPrice: 3.98, regularMarketTime: 1798113600 },
            timestamp: [1762329600, 1762416000],
            indicators: { quote: [{ close: [10.5, 11] }] },
          },
        ],
      },
    };
    expect(parseChart(json).points.map((p) => p.date)).toEqual(["2025-11-05", "2025-11-06"]);
  });

  it("sin datos", () => {
    expect(parseChart({ chart: { result: null } }).points).toEqual([]);
  });

  it("peniques y monedas incompatibles", () => {
    expect(currencyFactor("GBp", "GBP")).toBe(0.01);
    expect(currencyFactor("EUR", "EUR")).toBe(1);
    expect(currencyFactor("USD", "EUR")).toBeNull();
  });
});

describe("Frankfurter", () => {
  it("euros por unidad", () => {
    const fx = parseFrankfurter({ rates: { "2025-01-02": { USD: 1.25, GBP: 0.8 } } });
    expect(fx.get("USD")).toEqual([{ date: "2025-01-02", value: 0.8 }]);
    expect(fx.get("GBP")![0].value).toBeCloseTo(1.25);
  });
});

describe("Morningstar", async () => {
  const { parseMorningstarSeries } = await import("./morningstar");
  it("serie", () => {
    expect(parseMorningstarSeries([[Date.UTC(2026, 0, 2), 10.5]]).points).toEqual([
      { date: "2026-01-02", value: 10.5 },
    ]);
  });
});

describe("morningstarIdFrom", async () => {
  const { morningstarIdFrom } = await import("./morningstar");
  it("saca el código del enlace o suelto", () => {
    expect(morningstarIdFrom("https://global.morningstar.com/es/inversiones/fondos/0P0000OMT9/cotizacion")).toBe(
      "0P0000OMT9",
    );
    expect(morningstarIdFrom("https://www.morningstar.es/es/funds/snapshot/snapshot.aspx?id=F0GBR04NQN")).toBe(
      "F0GBR04NQN",
    );
    expect(morningstarIdFrom(" 0p0000omt9 ")).toBe("0P0000OMT9");
  });
  it("no confunde palabras ni ISIN con un código", () => {
    expect(morningstarIdFrom("https://global.morningstar.com/es/fundsearch")).toBeNull();
    expect(morningstarIdFrom("FR0010149120")).toBeNull();
    expect(morningstarIdFrom("IE00B3NLSS43")).toBeNull();
  });
});

describe("Morningstar, datos del fondo", async () => {
  const { parseMorningstarDetails } = await import("./morningstar");
  it("nombre, gastos y categoría", () => {
    expect(
      parseMorningstarDetails([
        {
          Id: "0P0000OMT9",
          Name: "Polar",
          OngoingCharge: "1.6",
          Benchmark: [
            { Type: "Fund", Name: "x" },
            { Type: "Category", Name: "RV Sector Salud" },
          ],
        },
      ]),
    ).toEqual({ id: "0P0000OMT9", name: "Polar", ter: 0.016, category: "RV Sector Salud" });
    expect(parseMorningstarDetails([])).toBeNull();
  });
});
