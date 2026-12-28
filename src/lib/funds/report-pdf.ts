// Informe de la cartera en PDF (A4): evolución, rentabilidad, riesgo, matriz de correlación, fondos y composición.
// Se crea en el navegador; pdf-lib solo se descarga al pedirlo.

import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import {
  CORR_BUCKETS,
  CORR_WINDOWS,
  corrBucket,
  correlationMatrix,
  minMonths,
  monthlyReturns,
  windowLabel,
  type CorrWindow,
} from "./correlation";
import { combineCompositions, countryName, SECTORS, type Composition, type PortfolioComposition } from "./composition";
import { periodStats, type FundPeriod, type Point } from "./metrics";
import { simulate, type SimResult } from "./simulate";

export interface ReportInput {
  name: string;
  today: string;
  window: CorrWindow;
  /** De mayor a menor peso. */
  funds: {
    name: string;
    isin: string;
    ter: number | null;
    weightBp: number;
    series: Point[];
    /** Qué lleva dentro (null si no lo publica). */
    composition: Composition | null;
  }[];
  bench: { name: string; series: Point[][]; weights: number[] } | null;
}

const PERIOD_OF: Record<CorrWindow, FundPeriod> = { 12: "12M", 36: "3A", 60: "5A" };

/** Fondos que caben en la matriz; el resto sale solo en la lista. */
const MAX_MATRIX = 15;
const MAX_COUNTRIES = 12;
const MAX_HOLDINGS = 15;
const AMOUNT = 10_000;
const PERIODS: [FundPeriod, string][] = [
  ["YTD", "Este año"],
  ["12M", "12 meses"],
  ["1A", "Año pasado"],
  ["3A", "3 años (media anual)"],
  ["5A", "5 años (media anual)"],
];

const W = 595.28;
const H = 841.89;
const M = 40;
const INK = rgb(0.13, 0.14, 0.17);
const SOFT = rgb(0.42, 0.44, 0.48);
const LINE = rgb(0.78, 0.8, 0.83);
const BAND = rgb(0.9, 0.915, 0.935);
const MAIN = rgb(0.12, 0.36, 0.42);
const BENCH = rgb(0.55, 0.58, 0.63);
const BUCKETS = [
  rgb(0.42, 0.62, 0.67),
  rgb(0.64, 0.78, 0.81),
  rgb(0.86, 0.92, 0.93),
  rgb(0.97, 0.89, 0.78),
  rgb(0.93, 0.75, 0.54),
];

/** Las letras estándar del PDF no tienen todos los signos: se cambian por el más parecido. */
export function pdfText(s: string): string {
  return s
    .replace(/\u2212/g, "-")
    .replace(/[\u00a0\u202f\u2009]/g, " ")
    .replace(/[^\x20-\x7e\u00a1-\u00ff€–—‘’“”•…]/g, "?");
}

const n = (v: number | null | undefined, digits = 2) =>
  v == null || !Number.isFinite(v)
    ? "-"
    : v.toLocaleString("es-ES", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const p = (v: number | null | undefined) => n(v == null ? v : v * 100);

const MONTHS = ["ene.", "feb.", "mar.", "abr.", "may.", "jun.", "jul.", "ago.", "sep.", "oct.", "nov.", "dic."];
const longDay = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

export const reportFileName = (name: string, today: string) =>
  `informe-${
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "cartera"
  }-${today}.pdf`;

/** Media y volatilidad anualizadas de las rentabilidades mensuales de la ventana (null si faltan meses). */
function monthlyRisk(series: Point[], today: string, window: CorrWindow) {
  const months = [...monthlyReturns(series, today).entries()].sort(([a], [b]) => a - b).slice(-window);
  if (months.length < minMonths(window)) return null;
  const r = months.map(([, v]) => v);
  const mean = r.reduce((s, v) => s + v, 0) / r.length;
  const sd = Math.sqrt(r.reduce((s, v) => s + (v - mean) ** 2, 0) / (r.length - 1));
  return { mean: mean * 12, vol: sd * Math.sqrt(12) };
}

export async function buildPortfolioPdf(input: ReportInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Informe de ${input.name}`);
  doc.setLanguage("es-ES");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = doc.addPage([W, H]);

  type TextOpts = { size?: number; font?: PDFFont; color?: RGB; align?: "left" | "right" | "center"; max?: number };
  const text = (raw: string, x: number, y: number, o: TextOpts = {}) => {
    const { size = 8, font = regular, color = INK, align = "left", max } = o;
    let s = pdfText(raw);
    if (max && font.widthOfTextAtSize(s, size) > max) {
      while (s.length > 1 && font.widthOfTextAtSize(`${s}…`, size) > max) s = s.slice(0, -1);
      s = `${s.trimEnd()}…`;
    }
    const w = align === "left" ? 0 : font.widthOfTextAtSize(s, size);
    page.drawText(s, { x: align === "right" ? x - w : align === "center" ? x - w / 2 : x, y, size, font, color });
  };
  const rule = (x1: number, x2: number, y: number, color = LINE, thickness = 0.5) =>
    page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, color, thickness });
  const band = (title: string, x: number, w: number, y: number) => {
    page.drawRectangle({ x, y: y - 4, width: w, height: 14, color: BAND });
    text(title, x + 5, y, { font: bold, size: 9 });
  };
  const badge = (i: number, x: number, y: number, r = 5) => {
    page.drawCircle({ x, y, size: r, color: MAIN });
    text(String(i + 1), x, y - r * 0.46, { size: r * 1.3, font: bold, color: rgb(1, 1, 1), align: "center" });
  };
  const header = (title: string) => {
    text(`Informe a ${longDay(input.today)}`, M, H - 30, { size: 8, color: SOFT });
    rule(M, W - M, H - 36, INK, 0.7);
    text(title, M, H - 66, { size: 20, max: W - 2 * M });
  };
  const footer = () => {
    rule(M, W - M, 44, INK, 0.7);
    text(
      "Calculado con los valores liquidativos públicos de cada fondo, en euros. Los pesos se aplican al inicio de cada periodo y no se reajustan.",
      M,
      33,
      { size: 6.5, color: SOFT },
    );
    text("Rentabilidades pasadas no garantizan rentabilidades futuras. No es una recomendación de inversión.", M, 24, {
      size: 6.5,
      color: SOFT,
    });
  };

  // --- Cálculos
  const { funds, bench, today } = input;
  const run = (period: FundPeriod) => {
    const own = funds.map((f) => f.series);
    const base = { period, today, mode: "unica" as const, amount: AMOUNT, monthly: 0 };
    const series = bench ? [...own, ...bench.series] : own;
    const w = funds.map((f) => f.weightBp);
    return {
      port: simulate({ ...base, series, weights: bench ? [...w, ...bench.weights.map(() => 0)] : w }),
      ref: bench ? simulate({ ...base, series, weights: [...w.map(() => 0), ...bench.weights] }) : null,
    };
  };
  const sims = new Map(PERIODS.map(([k]) => [k, run(k)]));
  const benchName = bench ? (bench.name === "tu benchmark" ? "Tu benchmark" : bench.name) : null;
  const matrixFunds = funds.slice(0, MAX_MATRIX);
  const correlationOf = (window: CorrWindow) =>
    correlationMatrix(
      matrixFunds.map((f) => f.series),
      matrixFunds.map((f) => f.weightBp),
      today,
      window,
    );
  const corr = correlationOf(input.window);

  // --- Página 1
  header(input.name);
  let y = H - 98;
  band(`Evolución de ${n(AMOUNT, 0)} €`, M, W - 2 * M, y);
  const long = sims.get("5A")!;
  y = growthChart(long.port, long.ref, y - 16);

  const colW = (W - 2 * M - 20) / 2;
  const rx = M + colW + 20;
  band("Rentabilidad %", M, colW, y);
  band("Riesgo", rx, colW, y);
  const top = y - 18;
  text("Cartera", M + colW - 60, top, { align: "right", font: bold });
  if (benchName) text(benchName, M + colW, top, { align: "right", font: bold, max: 58 });
  CORR_WINDOWS.forEach((window, k) =>
    text(windowLabel(window), rx + colW - 50 * (CORR_WINDOWS.length - 1 - k), top, { align: "right", font: bold }),
  );
  rule(M, M + colW, top - 4);
  rule(rx, rx + colW, top - 4);
  // Un periodo que algún fondo no cubre entero no se compara con los demás: se deja sin dato
  const whole = (s: SimResult | null) => (s && !s.partial ? s.stats : null);
  PERIODS.forEach(([k, label], i) => {
    const yy = top - 16 - i * 12;
    const s = sims.get(k)!;
    text(label, M, yy);
    text(p(whole(s.port)?.ret), M + colW - 60, yy, { align: "right" });
    if (benchName) text(p(s.port?.partial ? null : s.ref?.stats.ret), M + colW, yy, { align: "right" });
  });
  const risk = CORR_WINDOWS.map((window, k) => ({
    x: rx + colW - 50 * (CORR_WINDOWS.length - 1 - k),
    stats: whole(sims.get(PERIOD_OF[window])!.port),
    corr: window === input.window ? corr.average : correlationOf(window).average,
  }));
  const RISK_ROWS: [string, (r: (typeof risk)[number]) => string][] = [
    ["Volatilidad %", (r) => p(r.stats?.vol)],
    ["Máxima caída %", (r) => p(r.stats?.maxDrawdown)],
    ["Rentabilidad / volatilidad", (r) => n(r.stats?.ratio)],
    ["Correlación media", (r) => n(r.corr)],
  ];
  RISK_ROWS.forEach(([label, value], i) => {
    const yy = top - 16 - i * 12;
    text(label, rx, yy);
    risk.forEach((r) => text(value(r), r.x, yy, { align: "right" }));
  });

  y = top - 16 - PERIODS.length * 12 - 10;
  const label = windowLabel(input.window);
  band(`Rentabilidad y riesgo a ${label}`, M, colW, y);
  band(`Matriz de correlación a ${label}`, rx, colW, y);
  scatter(M, y - 14, colW, 176);
  matrix(rx, y - 14, colW, 176);
  y -= 14 + 176 + 22;

  // --- Fondos (sigue en otra página si no caben)
  const fundHead = (yy: number) => {
    band("Fondos de la cartera", M, W - 2 * M, yy);
    const h = yy - 18;
    text("Nombre", M + 16, h, { font: bold });
    COLS.forEach(([label, x]) => text(label, x, h, { align: "right", font: bold }));
    rule(M, W - M, h - 4);
    return h - 16;
  };
  const COLS: [string, number][] = [
    ["Peso", W - M - 240],
    ["12 meses", W - M - 192],
    ["3 años", W - M - 146],
    ["5 años", W - M - 100],
    [`Vol. ${input.window === 12 ? "12m" : `${input.window / 12}a`}`, W - M - 52],
    ["Gastos", W - M],
  ];
  y = fundHead(y);
  funds.forEach((f, i) => {
    if (y < 58) {
      footer();
      page = doc.addPage([W, H]);
      header(input.name);
      y = fundHead(H - 98);
    }
    badge(i, M + 5, y + 2.6, 4.6);
    text(f.name, M + 16, y, { max: 235 });
    const stats = (k: FundPeriod) => periodStats(f.series, k, today);
    const cells = [
      n(f.weightBp / 100),
      p(stats("12M")?.ret),
      p(stats("3A")?.ret),
      p(stats("5A")?.ret),
      p(stats(PERIOD_OF[input.window])?.vol),
      p(f.ter),
    ];
    cells.forEach((c, k) => text(c, COLS[k][1], y, { align: "right" }));
    rule(M, W - M, y - 3.5, LINE, 0.25);
    y -= 13;
  });
  footer();

  // --- Qué hay dentro: activos, países, sectores y posiciones
  const inside = combineCompositions(
    funds.map((f) => f.composition),
    funds.map((f) => f.weightBp),
  );
  if (inside) {
    page = doc.addPage([W, H]);
    header("Qué hay dentro de la cartera");
    composition(inside, H - 98);
    footer();
  }
  return doc.save();

  // --- Piezas
  function growthChart(port: SimResult | null, ref: SimResult | null, topY: number): number {
    const h = 120;
    const left = M;
    const right = W - M - 34;
    const bottom = topY - h - 14;
    if (!port || port.curve.length < 2) {
      text("Los fondos no tienen historia suficiente en común.", M, topY - 14, { color: SOFT });
      return topY - 40;
    }
    text(input.name, left + 14, topY, { max: 220 });
    rule(left, left + 10, topY + 2.5, MAIN, 2);
    if (ref && benchName) {
      const off = left + 34 + Math.min(220, regular.widthOfTextAtSize(pdfText(input.name), 8));
      rule(off, off + 10, topY + 2.5, BENCH, 1.5);
      text(benchName, off + 14, topY);
    }
    if (port.partial)
      text(`Desde ${longDay(port.stats.from)}, cuando empieza el fondo más nuevo`, W - M, topY, {
        align: "right",
        color: SOFT,
        size: 7,
      });
    const a = port.curve;
    const b = ref?.curve ?? [];
    const values = [...a, ...b].map((c) => c.value);
    const step = niceStep((Math.max(...values) - Math.min(...values)) / 4);
    const lo = Math.floor(Math.min(...values) / step) * step;
    const hi = Math.ceil(Math.max(...values) / step) * step;
    const t0 = Date.parse(a[0].date);
    const t1 = Date.parse(a.at(-1)!.date);
    const px = (d: string) => left + ((Date.parse(d) - t0) / (t1 - t0)) * (right - left);
    const py = (v: number) => bottom + ((v - lo) / (hi - lo)) * h;
    for (let v = lo; v <= hi + step / 2; v += step) {
      rule(left, right, py(v), LINE, 0.4);
      text(n(v, 0), W - M, py(v) - 2.5, { align: "right", size: 7, color: SOFT });
    }
    const y0 = Number(a[0].date.slice(0, 4));
    const y1 = Number(a.at(-1)!.date.slice(0, 4));
    for (let yr = y0 + 1; yr <= y1; yr++) {
      const x = px(`${yr}-01-01`);
      page.drawLine({ start: { x, y: bottom }, end: { x, y: bottom + h }, color: LINE, thickness: 0.4 });
      if (x < right - 20) text(String(yr), x + 3, bottom - 10, { size: 7, color: SOFT });
    }
    const draw = (c: { date: string; value: number }[], color: RGB, thickness: number) => {
      for (let i = 1; i < c.length; i++)
        page.drawLine({
          start: { x: px(c[i - 1].date), y: py(c[i - 1].value) },
          end: { x: px(c[i].date), y: py(c[i].value) },
          color,
          thickness,
        });
    };
    draw(b, BENCH, 1);
    draw(a, MAIN, 1.6);
    return bottom - 30;
  }

  /** Filas «nombre — barra — %», con la barra a escala del mayor. Devuelve la altura final. */
  function bars(rows: { label: string; pct: number; soft?: boolean }[], x: number, w: number, topY: number): number {
    const max = Math.max(...rows.map((r) => r.pct), 1);
    const barX = x + 112;
    const barW = w - 112 - 36;
    rows.forEach((r, i) => {
      const yy = topY - i * 14;
      text(r.label, x, yy, { max: 106, color: r.soft ? SOFT : INK });
      if (r.pct > 0)
        page.drawRectangle({
          x: barX,
          y: yy - 1,
          width: Math.max(1, (r.pct / max) * barW),
          height: 7,
          color: r.soft ? LINE : BUCKETS[0],
        });
      text(n(r.pct), x + w, yy, { align: "right" });
    });
    return topY - rows.length * 14;
  }

  function composition(c: PortfolioComposition, topY: number) {
    const total = W - 2 * M;
    band("Tipo de activo %", M, total, topY);
    let yy = topY - 20;
    yy = bars(
      [
        { label: "Acciones", pct: c.assets.stock },
        { label: "Renta fija", pct: c.assets.bond },
        { label: "Efectivo", pct: c.assets.cash },
        { label: "Otros", pct: c.assets.other, soft: true },
      ],
      M,
      total,
      yy,
    );

    yy -= 12;
    band("Países % (parte en acciones)", M, colW, yy);
    band("Sectores % (parte en acciones)", rx, colW, yy);
    const more = c.countries.slice(MAX_COUNTRIES);
    const after = [
      bars(
        [
          ...c.countries.slice(0, MAX_COUNTRIES).map((x) => ({ label: countryName(x.code), pct: x.pct })),
          ...(more.length > 0
            ? [{ label: `Otros ${more.length} países`, pct: more.reduce((s, x) => s + x.pct, 0), soft: true }]
            : []),
          ...(c.unknownCountry >= 0.05 ? [{ label: "Sin clasificar", pct: c.unknownCountry, soft: true }] : []),
        ],
        M,
        colW,
        yy - 20,
      ),
      bars(
        [
          ...c.sectors.map((x) => ({ label: SECTORS[x.code] ?? x.code, pct: x.pct })),
          ...(c.unknownSector >= 0.05 ? [{ label: "Sin clasificar", pct: c.unknownSector, soft: true }] : []),
        ],
        rx,
        colW,
        yy - 20,
      ),
    ];
    yy = Math.min(...after) - 12;

    band("Principales posiciones", M, total, yy);
    yy -= 18;
    const cols = { kind: M + 230, sector: M + 285, country: M + 385, funds: W - M - 38, pct: W - M };
    text("Nombre", M, yy, { font: bold });
    text("Tipo", cols.kind, yy, { font: bold });
    text("Sector", cols.sector, yy, { font: bold });
    text("País", cols.country, yy, { font: bold });
    text("Fondos", cols.funds, yy, { font: bold, align: "right" });
    text("Peso %", cols.pct, yy, { font: bold, align: "right" });
    rule(M, W - M, yy - 4);
    yy -= 16;
    for (const h of c.holdings.slice(0, MAX_HOLDINGS)) {
      text(h.name, M, yy, { max: 222 });
      text(h.kind, cols.kind, yy);
      text(h.sector ? (SECTORS[h.sector] ?? "-") : "-", cols.sector, yy, { max: 95 });
      text(countryName(h.country) || "-", cols.country, yy, { max: 80 });
      text(String(h.funds), cols.funds, yy, { align: "right" });
      text(n(h.weight), cols.pct, yy, { align: "right" });
      rule(M, W - M, yy - 3.5, LINE, 0.25);
      yy -= 13;
    }

    const notes = [
      "Principales posiciones: suma de las 10 mayores que publica cada fondo. Si un valor está fuera de las 10 primeras de otro fondo, su peso real es algo mayor.",
      `Datos de Morningstar. Cada fondo los publica con su propia fecha: ${c.from === c.to ? longDay(c.to) : `entre ${longDay(c.from)} y ${longDay(c.to)}`}.`,
      ...(c.missing.length > 0
        ? [`Sin datos de composición, no cuentan aquí: ${c.missing.map((i) => funds[i].name).join(", ")}.`]
        : []),
    ];
    notes.forEach((t, i) => text(t, M, yy - 6 - i * 10, { size: 6.5, color: SOFT, max: total }));
  }

  function matrix(x: number, topY: number, w: number, h: number) {
    const count = matrixFunds.length;
    const legend = 26;
    const cellW = Math.min(30, (w - 14) / count);
    const cellH = Math.min(17, (h - 14 - legend) / count);
    const size = Math.min(7.5, cellW / 2.9, cellH * 0.62);
    const r = Math.min(4.8, cellW / 2.4, cellH / 2.3);
    matrixFunds.forEach((_, i) => {
      badge(i, x + 14 + cellW * (i + 0.5), topY - 2, r);
      badge(i, x + 6, topY - 12 - cellH * (i + 0.5), r);
      corr.cells[i].forEach((c, j) => {
        const cx = x + 14 + cellW * j;
        const cy = topY - 12 - cellH * (i + 1);
        page.drawRectangle({
          x: cx,
          y: cy,
          width: cellW,
          height: cellH,
          color: c.value == null ? rgb(1, 1, 1) : BUCKETS[corrBucket(c.value)],
          borderColor: rgb(1, 1, 1),
          borderWidth: 0.7,
        });
        text(c.value == null ? "" : n(c.value), cx + cellW / 2, cy + cellH / 2 - size * 0.36, {
          size,
          align: "center",
        });
      });
    });
    const ly = topY - h + 12;
    const lw = w / BUCKETS.length;
    BUCKETS.forEach((color, i) => {
      page.drawRectangle({ x: x + lw * i, y: ly, width: lw, height: 7, color });
      text(CORR_BUCKETS[i].label, x + lw * i, ly - 8, { size: 6, color: SOFT });
    });
    if (corr.uncovered.length > 0)
      text(`Vacíos: fondos sin ${label} de historia.`, x, ly - 17, { size: 6, color: SOFT });
  }

  function scatter(x: number, topY: number, w: number, h: number) {
    const pts = funds.slice(0, MAX_MATRIX).flatMap((f, i) => {
      const r = monthlyRisk(f.series, today, input.window);
      return r ? [{ i, ...r }] : [];
    });
    if (pts.length === 0) {
      text(`Ningún fondo tiene ${label} de datos.`, x, topY - 10, { color: SOFT });
      return;
    }
    const left = x;
    const right = x + w - 24;
    const bottom = topY - h + 22;
    const height = topY - bottom;
    const sx = niceStep((Math.max(...pts.map((q) => q.vol)) * 100 * 1.1) / 5);
    const maxX = Math.ceil((Math.max(...pts.map((q) => q.vol)) * 105) / sx) * sx;
    const minV = Math.min(0, ...pts.map((q) => q.mean * 100));
    const maxV = Math.max(1, ...pts.map((q) => q.mean * 100));
    const sy = niceStep((maxV - minV) / 4);
    const lo = Math.floor(minV / sy) * sy;
    const hi = Math.ceil((maxV * 1.05) / sy) * sy;
    const px = (v: number) => left + (v / maxX) * (right - left);
    const py = (v: number) => bottom + ((v - lo) / (hi - lo)) * height;
    for (let v = lo; v <= hi + sy / 2; v += sy) {
      rule(left, right, py(v), Math.abs(v) < 1e-9 ? SOFT : LINE, 0.4);
      text(n(v, 0), x + w, py(v) - 2.5, { size: 7, align: "right", color: SOFT });
    }
    for (let v = 0; v <= maxX + sx / 2; v += sx) {
      page.drawLine({ start: { x: px(v), y: bottom }, end: { x: px(v), y: topY }, color: LINE, thickness: 0.4 });
      text(n(v, 0), px(v), bottom - 9, { size: 7, align: v === 0 ? "left" : "center", color: SOFT });
    }
    text("Volatilidad % (horizontal) y media anual % (vertical)", x, bottom - 19, { size: 6.5, color: SOFT });
    for (const q of [...pts].reverse()) badge(q.i, px(q.vol * 100), py(q.mean * 100), 5);
  }
}

function niceStep(raw: number): number {
  const mag = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9)));
  const f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
}
