import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast, hexToOklch, hexToRgb, linearToOklab, oklchToHex } from "./color";
import { MODULE_COLORS, PALETTES } from "./palettes";
import {
  appearanceCss,
  appearanceVars,
  DEFAULT_APPEARANCE,
  FINISHES,
  parseAppearance,
  STYLES,
  styledModules,
  styledPalette,
  type Appearance,
} from "./theme";

const all: Appearance[] = PALETTES.flatMap((p) =>
  STYLES.flatMap((s) => FINISHES.map((f) => ({ palette: p.id, style: s.value, finish: f.value }))),
);

// Matrices de Machado et al. (2009), severidad 1
const CVD = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
};
function distance(a: string, b: string, m: number[]) {
  const lab = (hex: string) => {
    const [r, g, bl] = hexToRgb(hex).map((v) => {
      const x = v / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    const row = (i: number) => Math.min(1, Math.max(0, m[i]! * r + m[i + 1]! * g + m[i + 2]! * bl));
    return linearToOklab([row(0), row(3), row(6)]);
  };
  const [x, y] = [lab(a), lab(b)];
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

describe("apariencia", () => {
  it("globals.css lleva los mismos valores que la apariencia por defecto", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
    for (const [name, value] of Object.entries(appearanceVars(DEFAULT_APPEARANCE)))
      expect(root, name).toContain(`${name}: ${value};`);
  });

  it("tiene 12 paletas distintas", () => {
    expect(PALETTES).toHaveLength(12);
    expect(new Set(PALETTES.map((p) => p.bg)).size).toBe(12);
  });

  it("ida y vuelta por OKLCH conserva el color", () => {
    for (const hex of Object.values(MODULE_COLORS)) expect(oklchToHex(hexToOklch(hex))).toBe(hex);
  });

  it("el texto se lee en todas las combinaciones", () => {
    for (const a of all) {
      const v = appearanceVars(a);
      const base = styledPalette(
        PALETTES.find((p) => p.id === a.palette)!,
        a.style,
      );
      const name = JSON.stringify(a);
      for (const on of [base.bg, base.surface, base.raised]) {
        expect(contrast(v["--text"]!, on), name).toBeGreaterThanOrEqual(7);
        expect(contrast(v["--text-muted"]!, on), name).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(v["--selected"]!, v["--on-selected"]!), name).toBeGreaterThanOrEqual(7);
      expect(contrast(v["--finance"]!, base.surface), name).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v["--expense"]!, base.surface), name).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v["--extra"]!, base.surface), name).toBeGreaterThanOrEqual(3);
      expect(Object.values(v).join(), name).not.toMatch(/NaN|undefined/);
    }
  });

  it("subidas y bajadas se distinguen con daltonismo en todos los estilos", () => {
    for (const s of STYLES) {
      const m = styledModules(s.value, "#262729");
      for (const [type, matrix] of Object.entries(CVD))
        expect(distance(m.finance, m.expense, matrix), `${s.value} ${type}`).toBeGreaterThan(15);
    }
  });

  it("cada estilo cambia todas las paletas", () => {
    for (const p of PALETTES) {
      const looks = STYLES.map((s) =>
        JSON.stringify(appearanceVars({ palette: p.id, style: s.value, finish: "matte" })),
      );
      expect(new Set(looks).size, p.id).toBe(STYLES.length);
    }
  });

  it("la apariencia por defecto no añade estilos y lo desconocido vuelve a ella", () => {
    expect(appearanceCss(DEFAULT_APPEARANCE)).toBe("");
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance({ palette: "}</style>", style: "pastel", finish: "matte" })).toEqual(DEFAULT_APPEARANCE);
    expect(appearanceCss({ palette: "tinta", style: "original", finish: "matte" })).toContain("--bg:#151b26");
  });
});
