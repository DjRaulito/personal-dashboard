import { APP_LOCALE } from "@/lib/datetime";
import { formatCents } from "@/lib/finance/money";

export function pct(value: number | null | undefined, signed = true, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return "—";
  // Lo que se redondea a cero se muestra sin signo («0,0 %», no «−0,0 %»)
  const v = Math.abs(value * 100) < 0.5 * 10 ** -digits ? 0 : value;
  return `${signed && v > 0 ? "+" : ""}${(v * 100).toLocaleString("es-ES", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}\u00a0%`;
}

export const num = (v: number | null | undefined, digits = 2) =>
  v == null || !Number.isFinite(v)
    ? "—"
    : v.toLocaleString("es-ES", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const eur = (v: number, signed = false) => formatCents(Math.round(v * 100), "EUR", { signed });

const monthFmt = new Intl.DateTimeFormat(APP_LOCALE, { month: "short", year: "2-digit", timeZone: "UTC" });
export const month = (d: string | null | undefined) => (d ? monthFmt.format(new Date(`${d}T00:00:00Z`)) : "");

const dayFmt = new Intl.DateTimeFormat(APP_LOCALE, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export const day = (d: string | null | undefined) => (d ? dayFmt.format(new Date(`${d}T00:00:00Z`)) : "");

/** Lee un número escrito a la española («12,5»). */
export function parseNumber(text: string): number | null {
  const clean = text
    .replace(/\s|€|%/g, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  if (clean === "") return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}
