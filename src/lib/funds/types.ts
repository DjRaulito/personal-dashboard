// Tipos de fondo (dos niveles: tipo y subtipo) y utilidades para emparejar textos con ellos.

export const TYPE_COLORS = ["finance", "nutrition", "wardrobe", "content", "attention", "expense", "extra"] as const;
export type TypeColor = (typeof TYPE_COLORS)[number];

export const TYPE_COLOR_LABELS: Record<TypeColor, string> = {
  finance: "Celeste",
  nutrition: "Verde",
  wardrobe: "Púrpura",
  content: "Hueso",
  attention: "Amarillo",
  expense: "Naranja",
  extra: "Bermellón",
};

/** Clase de fondo de Tailwind de cada color (escrita entera para que Tailwind la genere). */
export const TYPE_COLOR_BG: Record<TypeColor, string> = {
  finance: "bg-finance",
  nutrition: "bg-nutrition",
  wardrobe: "bg-wardrobe",
  content: "bg-content",
  attention: "bg-attention",
  expense: "bg-expense",
  extra: "bg-extra",
};

export interface FundType {
  id: string;
  parentId: string | null;
  name: string;
  position: number;
  expectedReturn: number | null;
  color: TypeColor | null;
}

export interface TypeNode extends FundType {
  children: FundType[];
}

/** Tipos de partida (con la rentabilidad esperada de tu hoja) y sus subtipos. */
export const DEFAULT_TYPES: {
  name: string;
  expectedReturn: number | null;
  color: TypeColor | null;
  children?: string[];
}[] = [
  { name: "Monetario", expectedReturn: 0.021, color: "content" },
  { name: "Renta fija corto plazo", expectedReturn: 0.04, color: "finance" },
  { name: "Renta fija medio plazo", expectedReturn: 0.055, color: "nutrition" },
  { name: "Renta fija largo plazo", expectedReturn: null, color: "wardrobe" },
  { name: "Mixto", expectedReturn: null, color: "attention", children: ["Conservador", "Moderado", "Flexible"] },
  {
    name: "Renta variable",
    expectedReturn: 0.08,
    color: "expense",
    children: ["Indexados", "Emergentes", "Sectorial y temático", "Gestión activa"],
  },
  { name: "Alternativo", expectedReturn: 0.05, color: "extra" },
  { name: "Otros", expectedReturn: null, color: null, children: ["Materias primas", "Cripto"] },
];

export function typeTree(types: FundType[]): TypeNode[] {
  const byPos = (a: FundType, b: FundType) => a.position - b.position || a.name.localeCompare(b.name, "es");
  return types
    .filter((t) => !t.parentId)
    .sort(byPos)
    .map((t) => ({ ...t, children: types.filter((c) => c.parentId === t.id).sort(byPos) }));
}

/** Minúsculas, sin acentos ni signos y con abreviaturas habituales desplegadas. */
export function normalizeTypeText(text: string): string {
  return ` ${text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `
    .replace(/ rf /g, " renta fija ")
    .replace(/ rv /g, " renta variable ")
    .replace(/ cp /g, " corto plazo ")
    .replace(/ mp /g, " medio plazo ")
    .replace(/ lp /g, " largo plazo ")
    .replace(/ (\w{4,})s(?= )/g, " $1") // plurales: monetarios -> monetario
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Busca el tipo (y subtipo) que mejor encaja con un texto, p. ej. el nombre de una pestaña
 * («RF corto plazo») o una columna («Renta Variable»). Prefiere la coincidencia más larga.
 * `strict`: solo si el texto es el nombre del tipo o lo contiene (para celdas sueltas).
 */
export function matchType(
  text: string,
  types: FundType[],
  strict = false,
): { typeId: string; subtypeId: string | null } | null {
  const hint = normalizeTypeText(text);
  if (!hint) return null;
  let best: { type: FundType; score: number } | null = null;
  for (const t of types) {
    const name = normalizeTypeText(t.name);
    if (!name) continue;
    let score = 0;
    if (hint === name) score = 1000 + name.length;
    else if (` ${hint} `.includes(` ${name} `)) score = 500 + name.length;
    else if (` ${name} `.includes(` ${hint} `) && hint.length >= 4) score = 100 + hint.length;
    else if (!strict) {
      // «RF corto» frente a «Renta fija corto plazo»: todas las palabras del texto están en el nombre
      const words = hint.split(" ").filter((w) => w.length > 2);
      if (words.length > 0 && words.every((w) => ` ${name} `.includes(` ${w} `))) score = 50 + words.join("").length;
    }
    if (score > 0 && (!best || score > best.score)) best = { type: t, score };
  }
  if (!best) return null;
  const t = best.type;
  return t.parentId ? { typeId: t.parentId, subtypeId: t.id } : { typeId: t.id, subtypeId: null };
}

/** Clases de reparto en el nombre (las de acumulación no reparten). */
export function looksDistributing(name: string): boolean {
  const n = ` ${name.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  if (/ (acc|accumulating|accumulation|cap|capitalisation|capitalization) /.test(n)) return false;
  return / (dist|dis|distributing|distribution|inc|mincome|qinc|minc|mdis|qdis) /.test(n);
}
