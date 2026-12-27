import { describe, expect, it } from "vitest";
import { buildWeave, lastDays } from "./weave";

describe("trama", () => {
  it("son 28 días seguidos y acaba hoy, también al cambiar de año", () => {
    const days = lastDays("2027-01-05");
    expect(days).toHaveLength(28);
    expect(days[0]).toBe("2026-12-09");
    expect(days.at(-1)).toBe("2027-01-05");
  });

  it("marca cada día una vez e ignora lo que queda fuera", () => {
    const { rows } = buildWeave("2026-12-27", [
      { label: "Finanzas", href: "/finanzas", color: "bg-finance", active: ["2026-12-27", "2026-12-27", "2026-11-01"] },
    ]);
    expect(rows[0]!.count).toBe(1);
    expect(rows[0]!.days.at(-1)).toBe(true);
    expect(rows[0]!.days[0]).toBe(false);
  });
});
