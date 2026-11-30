import type { AssetKind } from "./types";

// ---------------------------------------------------------------------------
// Correos de MyInvestor (etiqueta MYINVESTOR de Gmail):
//  · «CONFIRMACIÓN DE OPERACIÓN DE VALORES»: compras, ventas, suscripciones y reembolsos.
//  · «EJECUCION DE UNA ORDEN DE TRASPASO DE IIC»: un correo por lado (reembolso y suscripción).
// Los correos son tablas HTML: una fila de títulos y, debajo, otra con los valores.
// ---------------------------------------------------------------------------

export interface MailOperation {
  messageId: string;
  type: "buy" | "sell";
  date: string; // YYYY-MM-DD (fecha de la operación)
  isin: string;
  name: string;
  market: string | null;
  kind: AssetKind;
  quantity: number;
  price: number; // en la moneda del activo
  currency: string;
  grossLocal: number; // importe bruto en la moneda del activo
  /** Importe neto en euros (con comisiones), si el correo lo da. */
  netEur: number | null;
  transfer: boolean;
}

export type MailParse =
  { status: "ok"; op: MailOperation } | { status: "ignored" } | { status: "error"; reason: string };

export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\(\d\)/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  ntilde: "ñ",
  Ntilde: "Ñ",
  uuml: "ü",
  Uuml: "Ü",
  ordm: "º",
  ordf: "ª",
  euro: "€",
};

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name] ?? m);
}

/** Celdas con texto del correo, en orden. Acepta HTML o el texto plano con «|» entre celdas. */
export function bodyCells(body: string): string[] {
  const isHtml = /<td[\s>]/i.test(body);
  const text = isHtml
    ? decodeEntities(
        body
          .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
          .replace(/<br\s*\/?>/gi, " ")
          .replace(/<\/t[dh]>/gi, "\u0001")
          .replace(/<[^>]+>/g, ""),
      )
    : body.replace(/\|/g, "\u0001").replace(/\n/g, "\u0001");
  return text
    .split("\u0001")
    .map((c) => c.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

// Títulos de columna conocidos (normalizados)
const HEADERS = new Set([
  "mercado",
  "valor",
  "operacion",
  "referencia operacion",
  "fecha operacion",
  "fecha valor",
  "fecha y hora ejecucion",
  "numero de titulos/participaciones",
  "numero de participaciones",
  "precio bruto",
  "valor liquidativo",
  "importe bruto",
  "comisiones",
  "gastos",
  "tasas e impuestos",
  "comision suscripcion gestora",
  "comision suscripcion distribuidor",
  "comision reembolso gestora",
  "comision reembolso distribuidor",
  "importe neto",
  "retencion origen",
  "retencion destino",
  "importe efectivo neto",
  "tipo de cambio",
  "spread aplicado cambio divisa",
  "referencia traspaso",
  "valor (fondo reembolsado)",
  "valor (fondo suscrito)",
]);

const isHeader = (c: string) => HEADERS.has(norm(c));

/** Valor de la columna `header`: misma posición en la fila de valores que va justo después. */
export function field(cells: string[], ...headers: string[]): string | null {
  for (const h of headers) {
    const i = cells.findIndex((c) => norm(c) === h);
    if (i < 0) continue;
    let start = i;
    while (start > 0 && isHeader(cells[start - 1])) start--;
    let end = i;
    while (end + 1 < cells.length && isHeader(cells[end + 1])) end++;
    const value = cells[end + 1 + (i - start)];
    if (value != null && !isHeader(value)) return value;
  }
  return null;
}

/** Número con punto decimal y, a veces, coma de miles («1,000.00», «.7226»). */
export function parseNumber(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = s.match(/-?[\d,]*\.?\d+/);
  if (!m) return null;
  const n = Number(m[0].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** Importes con divisa de una celda: «802.60 USD 712.33 EUR» → [[802.6,"USD"],[712.33,"EUR"]]. */
export function amounts(s: string | null): Array<{ value: number; currency: string }> {
  if (!s) return [];
  return [...s.matchAll(/(-?[\d,]*\.?\d+)\s*([A-Z]{3})\b/g)].map((m) => ({
    value: Number(m[1].replace(/,/g, "")),
    currency: m[2],
  }));
}

function isoDate(s: string | null): string | null {
  const m = s?.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

const ISIN = /C[oó]digo ISIN:\s*([A-Z]{2}[A-Z0-9]{9}\d)/i;

/** Nombre del valor sin ISIN, gestora ni ticker: «CAL MAINE FOODS INC - CALM US» → «Cal Maine Foods Inc». */
function cleanName(cell: string): string {
  let name = cell.split(/C[oó]digo ISIN/i)[0].trim();
  name = name.replace(/\s*-\s*$/, "");
  if (name.includes(" - ")) name = name.split(" - ")[0];
  return name
    .toLowerCase()
    .replace(/(^|[\s(/-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase())
    .slice(0, 120);
}

function classify(op: string): "buy" | "sell" | null {
  const t = norm(op);
  if (/^(suscr|compra)/.test(t)) return "buy";
  if (/^(reemb|venta)/.test(t)) return "sell";
  return null;
}

/** ¿El asunto es de una operación que interesa? (lo demás: transferencias, rechazos…) */
export function isOperationSubject(subject: string): boolean {
  const s = norm(subject);
  return s.includes("confirmacion de operacion de valores") || s.includes("orden de traspaso de iic");
}

export function parseMyInvestorMail(messageId: string, subject: string, body: string): MailParse {
  if (!isOperationSubject(subject)) return { status: "ignored" };
  const cells = bodyCells(body);
  const transfer = norm(subject).includes("traspaso");

  const opText = field(cells, "operacion");
  const type = opText ? classify(opText) : null;
  if (!type) {
    // Dividendos, canjes, etc.: no son compras ni ventas
    return opText ? { status: "ignored" } : { status: "error", reason: "sin tipo de operación" };
  }

  const valueCell = transfer
    ? field(cells, type === "sell" ? "valor (fondo reembolsado)" : "valor (fondo suscrito)")
    : field(cells, "valor");
  const isin = valueCell?.match(ISIN)?.[1]?.toUpperCase();
  if (!valueCell || !isin) return { status: "error", reason: "sin ISIN" };

  const date = isoDate(field(cells, "fecha operacion"));
  const quantity = parseNumber(field(cells, "numero de titulos/participaciones", "numero de participaciones"));
  const priceCell = field(cells, "precio bruto", "valor liquidativo");
  const price = parseNumber(priceCell);
  const currency = amounts(priceCell)[0]?.currency ?? "EUR";
  const gross = parseNumber(field(cells, "importe bruto"));
  if (!date) return { status: "error", reason: "sin fecha" };
  if (!quantity || quantity <= 0) return { status: "error", reason: "sin participaciones" };
  if (!price || price <= 0) return { status: "error", reason: "sin precio" };

  const net = amounts(field(cells, "importe efectivo neto", "importe neto"));
  const netEur = net.find((a) => a.currency === "EUR")?.value ?? null;

  const market = transfer ? "FONDOS" : field(cells, "mercado");
  const fund = transfer || /fondo|i\.?i\.?c/i.test(`${market ?? ""} ${opText}`);

  return {
    status: "ok",
    op: {
      messageId,
      type,
      date,
      isin,
      name: cleanName(valueCell),
      market: market || null,
      kind: fund ? "fund" : "stock",
      quantity,
      price,
      currency,
      grossLocal: gross ?? quantity * price,
      netEur: netEur && netEur > 0 ? netEur : null,
      transfer,
    },
  };
}

// ---------------------------------------------------------------------------
// ¿Ya estaba en la cartera? Las órdenes importadas del CSV llevan la fecha de la orden
// (días antes que la del correo) y las participaciones redondeadas a 3 decimales.
// ---------------------------------------------------------------------------

export interface KnownOperation {
  id: string;
  isin: string | null;
  type: string;
  date: string;
  quantity: number;
}

const DAY = 86_400_000;

export function sameOperation(op: MailOperation, k: KnownOperation): boolean {
  if (!k.isin || k.isin !== op.isin || k.type !== op.type) return false;
  const days = Math.abs(Date.parse(op.date) - Date.parse(k.date)) / DAY;
  if (days > 8) return false;
  const diff = Math.abs(op.quantity - k.quantity);
  return diff <= Math.max(0.0015, op.quantity * 0.004);
}

/** Separa las operaciones nuevas de las que ya estaban (cada una conocida empareja una sola vez). */
export function splitNew(ops: MailOperation[], known: KnownOperation[]) {
  const used = new Set<string>();
  const fresh: MailOperation[] = [];
  const existing: MailOperation[] = [];
  // Primero las más cercanas en fecha, para emparejar bien compras parecidas
  for (const op of ops) {
    const hit = known
      .filter((k) => !used.has(k.id) && sameOperation(op, k))
      .sort(
        (a, b) =>
          Math.abs(Date.parse(a.date) - Date.parse(op.date)) - Math.abs(Date.parse(b.date) - Date.parse(op.date)),
      )[0];
    if (hit) {
      used.add(hit.id);
      existing.push(op);
    } else fresh.push(op);
  }
  return { fresh, existing };
}
