/** «La trama» de Hoy: qué días de las últimas cuatro semanas hubo actividad en cada sección. */
export const WEAVE_DAYS = 28;

export interface WeaveRow {
  label: string;
  href: string;
  /** Clase de color de la sección */
  color: string;
  /** Un valor por día, del más antiguo a hoy */
  days: boolean[];
  count: number;
}

export interface WeaveSource {
  label: string;
  href: string;
  color: string;
  /** Días con actividad (YYYY-MM-DD); pueden repetirse */
  active: string[];
}

export function lastDays(today: string, count = WEAVE_DAYS): string[] {
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) =>
    new Date(end - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10),
  );
}

export function buildWeave(today: string, sources: WeaveSource[]): { days: string[]; rows: WeaveRow[] } {
  const days = lastDays(today);
  const rows = sources.map(({ active, ...rest }) => {
    const set = new Set(active);
    const marks = days.map((d) => set.has(d));
    return { ...rest, days: marks, count: marks.filter(Boolean).length };
  });
  return { days, rows };
}
