import { describe, expect, it } from "vitest";
import { addDays } from "./engine";
import { riskMetrics } from "./risk";

const TODAY = "2026-12-02";

/** Serie diaria sintética desde `from` hasta hoy. */
function series(from: string, f: (i: number) => number) {
  const out: { date: string; value: number }[] = [];
  for (let d = from, i = 0; d <= TODAY; d = addDays(d, 1), i++) out.push({ date: d, value: f(i) });
  return out;
}

describe("riesgo a partir del histórico", () => {
  it("rentabilidad anualizada de una subida constante", () => {
    // +10 % al año compuesto
    const s = series("2021-11-01", (i) => 100 * 1.1 ** (i / 365.25));
    const m3 = riskMetrics(s, "3A", TODAY)!;
    expect(m3.annualReturn).toBeCloseTo(0.1, 3);
    expect(m3.maxDrawdown).toBe(0);
    expect(m3.volatility).toBeLessThan(0.001);
  });

  it("máxima caída con sus fechas", () => {
    const s = series("2025-11-01", (i) => (i < 100 ? 100 + i : i < 150 ? 199 - (i - 99) * 1.2 : 140));
    const m = riskMetrics(s, "1A", TODAY)!;
    expect(m.maxDrawdown).toBeCloseTo(139 / 199 - 1, 3);
    expect(m.peakDate).toBe(addDays("2025-11-01", 99));
    expect(m.troughDate).toBe(addDays("2025-11-01", 149));
  });

  it("volatilidad anualizada según la frecuencia de los cierres", () => {
    // Alterna ±1 % cada día: desviación diaria ≈ 1 %, anual ≈ 1 % · √365
    const s = series("2025-11-01", (i) => (i % 2 ? 101 : 100));
    const m = riskMetrics(s, "1A", TODAY)!;
    expect(m.volatility).toBeGreaterThan(0.18);
    expect(m.volatility).toBeLessThan(0.2);
  });

  it("sin histórico suficiente no inventa el dato", () => {
    const s = series("2024-06-01", () => 100);
    expect(riskMetrics(s, "3A", TODAY)).toBeNull();
    expect(riskMetrics(s, "1A", TODAY)).not.toBeNull();
  });
});
