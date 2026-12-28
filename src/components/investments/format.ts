// Formatos de las pantallas de posiciones (euros, porcentajes, cantidades y fechas).

export const eur = (v: number, signed = false) =>
  `${signed && v > 0 ? "+" : ""}${v.toLocaleString("es-ES", { style: "currency", currency: "EUR", useGrouping: "always" })}`.replace(
    "-",
    "−",
  );
export const pct = (v: number | null) =>
  v == null
    ? "—"
    : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toLocaleString("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}\u00a0%`;
export const num = (v: number | null | undefined, digits = 4) =>
  v == null ? "—" : v.toLocaleString("es-ES", { maximumFractionDigits: digits, useGrouping: "always" });
export const day = (d: string) =>
  new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${d}T00:00:00Z`),
  );

/** Precio en la moneda del activo: «13,45 €», «0,4215 €». Los peniques (GBX) van con su código. `scale`: precio que decide los decimales. */
export const price = (v: number | null, currency: string, signed = false, scale = v ?? 0) => {
  if (v == null) return "—";
  const digits = Math.abs(scale) < 1 ? 4 : 2;
  const sign = v < 0 ? "−" : signed && v > 0 ? "+" : "";
  const abs = Math.abs(v);
  const opts = { minimumFractionDigits: 2, maximumFractionDigits: digits, useGrouping: "always" as const };
  return currency === "GBX"
    ? `${sign}${abs.toLocaleString("es-ES", opts)}\u00a0GBX`
    : `${sign}${abs.toLocaleString("es-ES", { style: "currency", currency, ...opts })}`;
};

export const shortDay = (d: string) =>
  new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${d}T00:00:00Z`),
  );
