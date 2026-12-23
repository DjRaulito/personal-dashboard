import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { historyRescaled } = await import("./refresh");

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
