import { describe, expect, it } from "vitest";
import { niceScale, toPercent, axisLabels, axisNumber } from "./chart-scale";

describe("niceScale", () => {
  it("redondea a pasos limpios", () => {
    expect(niceScale(0, 183000)).toEqual({ min: 0, max: 200000, ticks: [0, 50000, 100000, 150000, 200000] });
  });

  it("incluye negativos", () => {
    const s = niceScale(-1200, 3400);
    expect(s.min).toBeLessThanOrEqual(-1200);
    expect(s.max).toBeGreaterThanOrEqual(3400);
    expect(s.ticks).toContain(0);
  });

  it("valor único", () => {
    const s = niceScale(500, 500);
    expect(s.min).toBeLessThan(500);
    expect(s.max).toBeGreaterThan(500);
  });

  it("toPercent", () => {
    expect(toPercent(50, 0, 200)).toBe(25);
  });
});

describe("niceScale con precios pequeños", () => {
  it("no repite ticks cuando el paso es decimal", () => {
    const { ticks } = niceScale(39.2, 40.9);
    expect(new Set(ticks).size).toBe(ticks.length);
    expect(ticks).toContain(39.5);
  });
});

describe("axisLabels", () => {
  it("usa los decimales justos para que las marcas no se repitan", () => {
    expect(axisLabels([0.25, 0.3, 0.35])).toEqual(["0,25", "0,30", "0,35"]);
    expect(axisLabels([0, 2.5, 5])).toEqual(["0,0", "2,5", "5,0"]);
    expect(axisLabels([31200, 31250], { unit: "€" })).toEqual(["31.200\u00a0€", "31.250\u00a0€"]);
  });
  it("respeta el mínimo de decimales y no deja un cero con signo", () => {
    expect(axisLabels([0, 50, 100], { min: 2 })).toEqual(["0,00", "50,00", "100,00"]);
    expect(axisNumber(-0.2)).toBe("0");
    expect(axisNumber(-20)).toBe("-20");
  });
});
