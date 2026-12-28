/** Escala "bonita" para un eje: devuelve ticks redondos que cubren [min, max]. */
export function niceScale(min: number, max: number, targetTicks = 4): { min: number; max: number; ticks: number[] } {
  if (min === max) {
    const pad = Math.abs(max) || 100;
    min -= pad;
    max += pad;
  }
  const rawStep = (max - min) / targetTicks;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rawStep)!;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  // Redondea a la precisión del paso (no a enteros): con precios pequeños el paso puede ser 0,5.
  const decimals = Math.max(0, Math.ceil(-Math.log10(step)) + 1);
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(decimals)));
  return { min: lo, max: hi, ticks };
}

/** Posición en % (0 abajo, 100 arriba) de un valor dentro de la escala. */
export function toPercent(value: number, min: number, max: number): number {
  return max === min ? 0 : ((value - min) / (max - min)) * 100;
}

/** Decimales que necesitan las marcas de un eje (como mínimo `min`). */
export function axisDecimals(ticks: number[], min = 0): number {
  let decimals = min;
  while (decimals < 6 && ticks.some((t) => Math.abs(t - Number(t.toFixed(decimals))) > 1e-9)) decimals++;
  return decimals;
}

/**
 * Rótulos de las marcas de un eje, con los decimales justos para que no se repitan
 * (0,25 y 0,3 -> "0,25" y "0,30"). `min`: decimales mínimos. `unit` va detrás ("€").
 */
export function axisLabels(ticks: number[], { min = 0, unit = "" }: { min?: number; unit?: string } = {}): string[] {
  const decimals = axisDecimals(ticks, min);
  return ticks.map((t) => axisNumber(t, decimals, unit));
}

/** Un valor suelto con el mismo formato que las marcas del eje. */
export function axisNumber(value: number, decimals = 0, unit = ""): string {
  const text = value.toLocaleString("es-ES", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: "always",
  });
  // Un valor que redondea a cero no lleva signo
  return `${text.replace(/^-(?=[0,.]*$)/, "")}${unit && `\u00a0${unit}`}`;
}

/** Marcas del eje para `ChartFrame`: su altura en % desde arriba y su rótulo. */
export function axisMarks(
  scale: { min: number; max: number; ticks: number[] },
  labels: string[],
): { at: number; label: string }[] {
  return scale.ticks.map((t, i) => ({ at: 100 - toPercent(t, scale.min, scale.max), label: labels[i] }));
}
