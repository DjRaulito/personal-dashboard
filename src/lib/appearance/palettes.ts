export type PaletteColors = {
  bg: string;
  /** Bloques */
  surface: string;
  /** Menús, barra y diálogos */
  raised: string;
  text: string;
  muted: string;
  /** Color propio: botón principal en «Pastel» y «Llamativo», y luces del cristal */
  accent: string;
};

export type Palette = PaletteColors & {
  id: string;
  name: string;
  description: string;
  /** Solo si el cristal no sale del color propio */
  glass?: { raised: string; lights: [string, string, string] };
};

/** Las 12 paletas base. Todas oscuras; los colores de módulo no dependen de la paleta. */
export const PALETTES = [
  {
    id: "medianoche",
    name: "Medianoche",
    description: "Azul casi negro",
    bg: "#0a0e1a",
    surface: "#1b202d",
    raised: "#262d3d",
    text: "#ffffff",
    muted: "#c9d1db",
    accent: "#56b4e9",
    glass: { raised: "#161b28", lights: ["#56b4e9", "#cc79a7", "#009e73"] },
  },
  {
    id: "tinta",
    name: "Tinta",
    description: "Azul oscuro mate",
    bg: "#151b26",
    surface: "#1f2735",
    raised: "#2a3446",
    text: "#e9edf4",
    muted: "#b7c1d1",
    accent: "#8ab4f8",
  },
  {
    id: "indigo",
    name: "Índigo",
    description: "Azul violeta",
    bg: "#181733",
    surface: "#222145",
    raised: "#2f2e5a",
    text: "#ecebfa",
    muted: "#bfbddd",
    accent: "#a9a4ff",
  },
  {
    id: "petroleo",
    name: "Petróleo",
    description: "Azul verdoso",
    bg: "#10222a",
    surface: "#193039",
    raised: "#254049",
    text: "#e6f0f0",
    muted: "#afc5c9",
    accent: "#7fd8de",
  },
  {
    id: "pinar",
    name: "Pinar",
    description: "Verde de bosque",
    bg: "#16211c",
    surface: "#1f2d26",
    raised: "#2a3b32",
    text: "#e9efe6",
    muted: "#b7c6ba",
    accent: "#8fd6a8",
  },
  {
    id: "oliva",
    name: "Oliva",
    description: "Verde amarillento",
    bg: "#1c1e14",
    surface: "#282b1d",
    raised: "#363a28",
    text: "#eff0e0",
    muted: "#c5c8ae",
    accent: "#c9d26b",
  },
  {
    id: "hollin",
    name: "Hollín",
    description: "Gris cálido y lino",
    bg: "#1f1d1a",
    surface: "#2a2724",
    raised: "#36322e",
    text: "#efe9de",
    muted: "#c9c1b3",
    accent: "#e9c46a",
  },
  {
    id: "cacao",
    name: "Cacao",
    description: "Marrón tostado",
    bg: "#211814",
    surface: "#2d221d",
    raised: "#3b2e27",
    text: "#f3e9e0",
    muted: "#cfbdaf",
    accent: "#e8a87c",
  },
  {
    id: "vino",
    name: "Vino",
    description: "Granate oscuro",
    bg: "#26141a",
    surface: "#341d25",
    raised: "#452832",
    text: "#f6e8eb",
    muted: "#d6b9c1",
    accent: "#f29baf",
  },
  {
    id: "ciruela",
    name: "Ciruela",
    description: "Morado apagado",
    bg: "#231a24",
    surface: "#2f2431",
    raised: "#3d303f",
    text: "#f1e9ee",
    muted: "#cbbbc8",
    accent: "#e3a5dc",
  },
  {
    id: "grafito",
    name: "Grafito",
    description: "Gris neutro",
    bg: "#1b1c1e",
    surface: "#262729",
    raised: "#323437",
    text: "#ecedee",
    muted: "#bfc2c6",
    accent: "#9fd0ff",
  },
  {
    id: "carbon",
    name: "Carbón",
    description: "Negro puro",
    bg: "#000000",
    surface: "#141414",
    raised: "#1f1f1f",
    text: "#f5f5f5",
    muted: "#bdbdbd",
    accent: "#8fb8ff",
  },
] as const satisfies readonly Palette[];

export type PaletteId = (typeof PALETTES)[number]["id"];

/** Colores de módulo (Okabe-Ito), los mismos que en `globals.css`. */
export const MODULE_COLORS = {
  finance: "#56b4e9",
  nutrition: "#009e73",
  wardrobe: "#cc79a7",
  content: "#e8eef3",
  attention: "#f0e442",
  expense: "#e69f00",
  extra: "#d55e00",
} as const;
export type ModuleColor = keyof typeof MODULE_COLORS;
