// ISIN: 2 letras de país, 9 caracteres y una cifra de control (algoritmo de Luhn sobre los dígitos).

const SHAPE = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

export function isValidIsin(value: string): boolean {
  const isin = value.trim().toUpperCase();
  if (!SHAPE.test(isin)) return false;
  // Letras -> números (A = 10 … Z = 35) y Luhn sobre la cadena de dígitos resultante
  const digits = isin
    .slice(0, 11)
    .split("")
    .map((c) => (c >= "A" ? String(c.charCodeAt(0) - 55) : c))
    .join("");
  let sum = 0;
  let double = true; // empezando por la derecha, la primera cifra (antes del control) se dobla
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return (10 - (sum % 10)) % 10 === Number(isin[11]);
}

/** ISINs válidos que aparecen en un texto (sueltos, dentro de enlaces o pegados entre sí). */
export function extractIsins(text: string): string[] {
  const found: string[] = [];
  for (const token of text.toUpperCase().split(/[^A-Z0-9]+/)) {
    if (token.length < 12 || token.length % 12 !== 0) continue;
    // "LU1931536152LU1931536152": solo si todos los trozos son ISINs válidos
    const parts = token.match(/.{12}/g) ?? [];
    if (!parts.every(isValidIsin)) continue;
    for (const p of parts) if (!found.includes(p)) found.push(p);
  }
  return found;
}
