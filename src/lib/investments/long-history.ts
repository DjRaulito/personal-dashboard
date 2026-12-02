import "server-only";
import { unstable_cache } from "next/cache";
import { addDays } from "./engine";
import { dailyCloses } from "./refresh";

/** Cierres de los últimos ~5 años de un símbolo, guardados 6 horas (vacío si la fuente falla). */
export const longCloses = unstable_cache(
  async (symbol: string, today: string): Promise<{ date: string; value: number }[]> => {
    try {
      return (await dailyCloses(symbol, addDays(today, -5 * 366 - 20), today)).points;
    } catch {
      return [];
    }
  },
  ["long-closes"],
  { revalidate: 6 * 3600 },
);
