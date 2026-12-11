export type NavIcon = "home" | "finance" | "investments" | "nutrition" | "wardrobe" | "brain" | "tasks" | "settings";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  /** En el móvil va dentro de «Más» en lugar de en la barra inferior. */
  more?: boolean;
}

// Barra superior en escritorio (Ajustes va aparte, como icono a la derecha)
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Hoy", icon: "home" },
  { href: "/finanzas", label: "Finanzas", icon: "finance" },
  { href: "/inversiones", label: "Inversiones", icon: "investments" },
  { href: "/nutricion", label: "Nutrición", icon: "nutrition" },
  { href: "/armario", label: "Armario", icon: "wardrobe", more: true },
  { href: "/tareas", label: "Tareas", icon: "tasks", more: true },
  { href: "/cerebro", label: "Cerebro", icon: "brain", more: true },
] as const;

export const SETTINGS_ITEM: NavItem = { href: "/ajustes", label: "Ajustes", icon: "settings", more: true };

/** ¿El enlace corresponde a la ruta actual? "/" solo coincide consigo misma. */
export function isActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Dónde va cada sección: barra (móvil: abajo; escritorio: arriba), «Más» u oculta. */
export type NavPlace = "bar" | "more" | "hidden";
export type NavKey = Exclude<NavIcon, "settings">;
export interface NavPref {
  key: NavKey;
  place: NavPlace;
}

/** En el móvil caben 4 secciones en la barra; la quinta casilla es «Más». */
export const MAX_BAR = 4;

const BY_KEY = new Map(NAV_ITEMS.map((i) => [i.icon as NavKey, i]));

/** Menú por defecto: el orden de NAV_ITEMS, las 4 primeras en la barra. */
export const DEFAULT_NAV: NavPref[] = NAV_ITEMS.map((i) => ({ key: i.icon as NavKey, place: i.more ? "more" : "bar" }));

/**
 * Limpia lo guardado: quita claves desconocidas o repetidas, añade al final (en «Más») las
 * secciones nuevas y deja como mucho 4 en la barra (las sobrantes pasan a «Más»).
 */
export function normalizeNav(raw: unknown): NavPref[] {
  if (!Array.isArray(raw)) return DEFAULT_NAV;
  const seen = new Set<NavKey>();
  const out: NavPref[] = [];
  for (const r of raw) {
    const key = (r as { key?: unknown })?.key;
    const place = (r as { place?: unknown })?.place;
    if (typeof key !== "string" || !BY_KEY.has(key as NavKey) || seen.has(key as NavKey)) continue;
    seen.add(key as NavKey);
    out.push({ key: key as NavKey, place: place === "bar" || place === "hidden" ? place : "more" });
  }
  for (const d of DEFAULT_NAV) if (!seen.has(d.key)) out.push({ key: d.key, place: "more" });
  let bar = 0;
  return out.map((p) => (p.place === "bar" && ++bar > MAX_BAR ? { ...p, place: "more" } : p));
}

/** Secciones de la barra, de «Más» y las de la barra de escritorio (barra + Más, en orden). */
export function resolveNav(raw: unknown): { bar: NavItem[]; more: NavItem[]; desktop: NavItem[] } {
  const prefs = normalizeNav(raw);
  const pick = (place: NavPlace) => prefs.filter((p) => p.place === place).map((p) => BY_KEY.get(p.key)!);
  const bar = pick("bar");
  const more = pick("more");
  return { bar, more, desktop: prefs.filter((p) => p.place !== "hidden").map((p) => BY_KEY.get(p.key)!) };
}

export const navItem = (key: NavKey): NavItem => BY_KEY.get(key)!;
