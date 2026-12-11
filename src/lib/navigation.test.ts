import { describe, expect, it } from "vitest";
import { DEFAULT_NAV, isActive, NAV_ITEMS, normalizeNav, resolveNav, SETTINGS_ITEM } from "./navigation";

describe("navegación", () => {
  it("Inversiones es una sección propia, separada de Finanzas", () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual([
      "Hoy",
      "Finanzas",
      "Inversiones",
      "Nutrición",
      "Armario",
      "Tareas",
      "Cerebro",
    ]);
    expect(SETTINGS_ITEM.href).toBe("/ajustes");
  });

  it("en móvil la barra tiene 4 secciones y «Más» (5 huecos)", () => {
    expect(NAV_ITEMS.filter((i) => !i.more).map((i) => i.label)).toEqual([
      "Hoy",
      "Finanzas",
      "Inversiones",
      "Nutrición",
    ]);
    expect(NAV_ITEMS.filter((i) => i.more).map((i) => i.label)).toEqual(["Armario", "Tareas", "Cerebro"]);
  });

  it("marca la sección activa", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/", "/cerebro")).toBe(false);
    expect(isActive("/cerebro", "/cerebro")).toBe(true);
    expect(isActive("/nutricion", "/nutricion/plan")).toBe(true);
    expect(isActive("/finanzas", "/finanzasx")).toBe(false);
    expect(isActive("/inversiones", "/inversiones/posiciones")).toBe(true);
  });
});

describe("menú configurable", () => {
  const labels = (l: { label: string }[]) => l.map((i) => i.label);

  it("sin configuración usa el menú por defecto", () => {
    const nav = resolveNav(null);
    expect(labels(nav.bar)).toEqual(["Hoy", "Finanzas", "Inversiones", "Nutrición"]);
    expect(labels(nav.more)).toEqual(["Armario", "Tareas", "Cerebro"]);
    expect(normalizeNav("basura")).toEqual(DEFAULT_NAV);
  });

  it("respeta orden y sitio; las ocultas no salen ni en escritorio", () => {
    const nav = resolveNav([
      { key: "tasks", place: "bar" },
      { key: "home", place: "bar" },
      { key: "brain", place: "hidden" },
      { key: "finance", place: "more" },
    ]);
    expect(labels(nav.bar)).toEqual(["Tareas", "Hoy"]);
    // Las que faltan se añaden al final, en «Más»
    expect(labels(nav.more)).toEqual(["Finanzas", "Inversiones", "Nutrición", "Armario"]);
    expect(labels(nav.desktop)).not.toContain("Cerebro");
    expect(labels(nav.desktop)[0]).toBe("Tareas");
  });

  it("como mucho 4 en la barra y sin claves repetidas o desconocidas", () => {
    const prefs = normalizeNav([
      { key: "home", place: "bar" },
      { key: "home", place: "more" },
      { key: "nope", place: "bar" },
      { key: "finance", place: "bar" },
      { key: "investments", place: "bar" },
      { key: "nutrition", place: "bar" },
      { key: "wardrobe", place: "bar" },
    ]);
    expect(prefs.filter((p) => p.place === "bar").map((p) => p.key)).toEqual([
      "home",
      "finance",
      "investments",
      "nutrition",
    ]);
    expect(prefs.find((p) => p.key === "wardrobe")?.place).toBe("more");
    expect(prefs).toHaveLength(7);
  });
});
