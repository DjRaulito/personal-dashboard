// Lectura de listas de ISINs: hojas de Excel/CSV (todas las pestañas) o texto pegado.

import { extractIsins } from "./isin";
import { matchType, type FundType } from "./types";

export interface ImportCandidate {
  isin: string;
  /** Nombre que venía en el archivo (se sustituye por el de Morningstar o Yahoo al buscarlo). */
  name: string | null;
  /** Pestaña o «Texto pegado». */
  source: string;
  typeId: string | null;
  subtypeId: string | null;
}

const isUrl = (s: string) => /^(https?:\/\/|www\.)/i.test(s.trim());

function cellText(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
}

function guessName(cells: string[]): string | null {
  const texts = cells.filter(
    (c) => c.length >= 4 && /[a-z]/i.test(c) && !isUrl(c) && extractIsins(c).length === 0 && !/^[-\d.,%\s]+$/.test(c),
  );
  if (texts.length === 0) return null;
  return texts.reduce((a, b) => (b.length > a.length ? b : a)).slice(0, 200);
}

/**
 * Un ISIN por fila (o varios si están en celdas de texto). Los ISINs de los enlaces solo se usan
 * si la fila no trae ninguno fuera de ellos: a veces el enlace apunta a otra clase del fondo.
 * El tipo sale de una celda que encaje con un tipo o, si no, del nombre de la pestaña.
 */
export function candidatesFromSheets(
  sheets: { sheet: string; data: unknown[][] }[],
  types: FundType[],
): ImportCandidate[] {
  const out = new Map<string, ImportCandidate>();
  for (const { sheet, data } of sheets) {
    const sheetMatch = matchType(sheet, types);
    for (const row of data) {
      const cells = row.map(cellText).filter(Boolean);
      if (cells.length === 0) continue;
      const plain = cells.filter((c) => !isUrl(c));
      let isins = extractIsins(plain.join(" "));
      if (isins.length === 0) isins = extractIsins(cells.filter(isUrl).join(" ")).slice(0, 1);
      if (isins.length === 0) continue;
      // Celdas cortas que son un tipo («Monetario», «RV»…); no cuentan como nombre
      const typeCells = plain.filter((c) => c.length <= 30 && matchType(c, types, true));
      const cellMatch = typeCells.length ? matchType(typeCells[0], types, true) : null;
      const name = guessName(cells.filter((c) => !typeCells.includes(c)));
      const match = cellMatch ?? sheetMatch;
      for (const isin of isins) {
        if (out.has(isin)) continue;
        out.set(isin, {
          isin,
          name: isins.length === 1 ? name : null,
          source: sheet,
          typeId: match?.typeId ?? null,
          subtypeId: match?.subtypeId ?? null,
        });
      }
    }
  }
  return [...out.values()];
}

/** Una línea por fondo; se acepta texto alrededor del ISIN (nombre, tipo…). */
export function candidatesFromText(text: string, types: FundType[]): ImportCandidate[] {
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.split(/[\t;|]/).map((c) => c.trim()))
    .filter((cells) => cells.some(Boolean));
  return candidatesFromSheets([{ sheet: "Texto pegado", data: rows }], types);
}
