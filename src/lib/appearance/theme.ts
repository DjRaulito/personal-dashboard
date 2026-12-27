import { z } from "zod";
import { contrast, ensureContrast, hexToOklch, oklchToHex, withAlpha, type Oklch } from "./color";
import {
  MODULE_COLORS,
  PALETTES,
  type ModuleColor,
  type Palette,
  type PaletteColors,
  type PaletteId,
} from "./palettes";

/** Estilos: transforman cualquier paleta (y los colores de módulo) sin cambiarle el tono. */
export const STYLES = [
  { value: "original", label: "Original", description: "Los colores de cada paleta tal cual." },
  { value: "neutral", label: "Neutral", description: "Casi gris, con los colores más apagados." },
  { value: "pastel", label: "Pastel", description: "Fondos algo más claros y colores suaves." },
  { value: "vivid", label: "Llamativo", description: "Más color en fondos y botones." },
  { value: "contrast", label: "Contraste", description: "Fondo más oscuro y textos más claros, para leer mejor." },
] as const;

export const FINISHES = [
  { value: "matte", label: "Mate", description: "Colores lisos y secciones sin caja, separadas por una línea." },
  { value: "glass", label: "Cristal", description: "Paneles translúcidos con luces de color detrás." },
] as const;

export type StyleId = (typeof STYLES)[number]["value"];
export type FinishId = (typeof FINISHES)[number]["value"];

const ids = <T extends string>(list: readonly T[]) => z.enum(list as unknown as [T, ...T[]]);
export const appearanceSchema = z.object({
  palette: ids(PALETTES.map((p) => p.id)),
  style: ids(STYLES.map((s) => s.value)),
  finish: ids(FINISHES.map((f) => f.value)),
});
export type Appearance = { palette: PaletteId; style: StyleId; finish: FinishId };

export const DEFAULT_APPEARANCE: Appearance = { palette: "hollin", style: "original", finish: "matte" };

/** Lo guardado en `profiles.appearance`; si falta o no se reconoce, la apariencia por defecto. */
export function parseAppearance(value: unknown): Appearance {
  const parsed = appearanceSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_APPEARANCE;
}

export function isDefaultAppearance(a: Appearance): boolean {
  return (
    a.palette === DEFAULT_APPEARANCE.palette &&
    a.style === DEFAULT_APPEARANCE.style &&
    a.finish === DEFAULT_APPEARANCE.finish
  );
}

const edit = (hex: string, fn: (c: Oklch) => Oklch) => oklchToHex(fn(hexToOklch(hex)));

/** Fondos, textos y color propio de la paleta con el estilo aplicado. */
export function styledPalette(p: PaletteColors, style: StyleId): PaletteColors {
  const accentHue = hexToOklch(p.accent).h;
  switch (style) {
    case "original":
      return p;
    case "neutral": {
      const gray = (hex: string) => edit(hex, (c) => ({ ...c, c: c.c * 0.25 }));
      return {
        bg: gray(p.bg),
        surface: gray(p.surface),
        raised: gray(p.raised),
        text: gray(p.text),
        muted: gray(p.muted),
        accent: edit(p.accent, (c) => ({ ...c, c: c.c * 0.4 })),
      };
    }
    case "pastel": {
      const soft = (hex: string) =>
        edit(hex, (c) => ({ l: c.l + 0.07, c: Math.max(c.c * 1.15, 0.012), h: c.c < 0.01 ? accentHue : c.h }));
      return {
        bg: soft(p.bg),
        surface: soft(p.surface),
        raised: soft(p.raised),
        text: p.text,
        muted: p.muted,
        accent: edit(p.accent, (c) => ({ ...c, l: 0.86, c: 0.07 })),
      };
    }
    case "vivid": {
      // Los grises no tienen tono que subir: toman el del color propio
      const vivid = (hex: string, min: number) =>
        edit(hex, (c) => ({ l: c.l + 0.015, c: Math.max(c.c * 2, min), h: c.c < 0.01 ? accentHue : c.h }));
      return {
        bg: p.bg === "#000000" ? p.bg : vivid(p.bg, 0.045),
        surface: vivid(p.surface, 0.055),
        raised: vivid(p.raised, 0.065),
        text: p.text,
        muted: p.muted,
        accent: edit(p.accent, (c) => ({ l: 0.82, c: 0.15, h: c.h })),
      };
    }
    case "contrast": {
      const deep = (hex: string, k: number) => edit(hex, (c) => ({ ...c, l: c.l * k, c: c.c * k }));
      return {
        bg: deep(p.bg, 0.6),
        surface: deep(p.surface, 0.8),
        raised: deep(p.raised, 0.9),
        text: "#ffffff",
        muted: edit(p.muted, (c) => ({ ...c, l: 0.9 })),
        accent: p.accent,
      };
    }
  }
}

/** Colores de módulo con el estilo aplicado: mismo tono, para no perder la lectura con daltonismo. */
export function styledModules(style: StyleId, surface: string): Record<ModuleColor, string> {
  const change: Record<StyleId, (c: Oklch) => Oklch> = {
    original: (c) => c,
    neutral: (c) => ({ ...c, c: c.c * 0.7 }),
    pastel: (c) => ({ ...c, l: c.l + (1 - c.l) * 0.3, c: c.c * 0.72 }),
    vivid: (c) => ({ ...c, l: c.l + 0.02, c: c.c * 1.3 }),
    contrast: (c) => ({ ...c, l: c.l + (1 - c.l) * 0.15 }),
  };
  const entries = Object.entries(MODULE_COLORS).map(([key, hex]) => [
    key,
    style === "original" ? hex : ensureContrast(edit(hex, change[style]), surface, style === "contrast" ? 5 : 3),
  ]);
  return Object.fromEntries(entries) as Record<ModuleColor, string>;
}

function lights(colors: [string, string, string], strength: number): string {
  const [a, b, c] = colors;
  return [
    `radial-gradient(55% 50% at 12% 12%, ${withAlpha(a, 0.42 * strength)}, transparent 70%)`,
    `radial-gradient(45% 45% at 88% 18%, ${withAlpha(b, 0.34 * strength)}, transparent 70%)`,
    `radial-gradient(55% 50% at 62% 100%, ${withAlpha(c, 0.34 * strength)}, transparent 70%)`,
  ].join(", ");
}

const LIGHT_STRENGTH: Record<StyleId, number> = {
  original: 1,
  neutral: 0.55,
  pastel: 0.8,
  vivid: 1.15,
  contrast: 0.4,
};

/** Todas las variables CSS de una apariencia (los nombres son los de `globals.css`). */
export function appearanceVars(a: Appearance): Record<string, string> {
  const palette: Palette = PALETTES.find((p) => p.id === a.palette) ?? PALETTES[0];
  const glass = a.finish === "glass";
  const base = styledPalette(glass && palette.glass ? { ...palette, raised: palette.glass.raised } : palette, a.style);
  const text = ensureContrast(base.text, base.raised, 7);
  const muted = ensureContrast(base.muted, base.raised, 5.5);
  const modules = styledModules(a.style, base.surface);

  const colored = a.style === "pastel" || a.style === "vivid";
  const selected = colored ? base.accent : text;
  const onSelected = contrast(selected, base.bg) >= 7 ? base.bg : "#0b1116";

  const strong = a.style === "contrast";
  // Las luces apagan un poco el tono para que el texto siga leyéndose encima
  const glow = (turn: number) =>
    edit(base.accent, (c) => ({ l: 0.62, c: Math.min(c.c, a.style === "vivid" ? 0.15 : 0.11), h: c.h + turn }));
  const lightColors: [string, string, string] = palette.glass
    ? (palette.glass.lights.map((hex) =>
        a.style === "neutral" ? edit(hex, (c) => ({ ...c, c: c.c * 0.4 })) : hex,
      ) as [string, string, string])
    : [glow(0), glow(50), glow(-50)];

  return {
    "--bg": base.bg,
    "--surface": glass ? withAlpha(text, 0.08) : base.surface,
    "--surface-2": withAlpha(text, glass ? 0.1 : 0.08),
    "--surface-solid": glass ? withAlpha(base.raised, 0.86) : base.raised,
    "--glass-surface": glass ? withAlpha(text, 0.08) : base.raised,
    "--border": withAlpha(text, strong ? 0.3 : 0.14),
    "--border-strong": withAlpha(text, strong ? 0.5 : 0.24),
    "--text": text,
    "--text-muted": muted,
    "--selected": selected,
    "--on-selected": onSelected,
    ...Object.fromEntries(Object.entries(modules).map(([key, hex]) => [`--${key}`, hex])),
    "--up": modules.finance,
    "--down": modules.expense,
    "--lights": glass ? lights(lightColors, LIGHT_STRENGTH[a.style]) : "none",
    "--glass-blur": glass ? "blur(28px) saturate(160%)" : "none",
    "--tile-shadow": glass ? "inset 0 1px 0 rgb(255 255 255 / 0.14), 0 12px 40px rgb(0 0 0 / 0.22)" : "none",
    // Secciones (.tile): panel en «Cristal»; en «Mate», una línea arriba y sin caja
    "--tile-bg": glass ? withAlpha(text, 0.08) : "transparent",
    "--tile-side": glass ? "1px" : "0px",
    "--tile-radius": glass ? "var(--radius-tile)" : "0px",
    "--tile-pad": glass ? "var(--pad)" : "0px",
    "--tile-pad-top": glass ? "var(--pad)" : "1rem",
    "--tile-pad-bottom": glass ? "var(--pad)" : "0px",
    "--board-gap": glass ? "0.875rem" : "1.75rem 2.5rem",
  };
}

/** Color de la barra del navegador. */
export function themeColor(a: Appearance): string {
  return appearanceVars(a)["--bg"]!;
}

/** Hoja de estilos que pinta el servidor; vacía con la apariencia por defecto. */
export function appearanceCss(a: Appearance): string {
  if (isDefaultAppearance(a)) return "";
  const body = Object.entries(appearanceVars(a))
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
  return `html:root{${body}}`;
}
