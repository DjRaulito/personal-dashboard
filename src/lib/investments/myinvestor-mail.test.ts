import { describe, expect, it } from "vitest";
import { bodyCells, field, parseMyInvestorMail, splitNew, type KnownOperation } from "./myinvestor-mail";

// Correos sintéticos con la misma estructura que los de MyInvestor (sin datos reales)

/** Fila de títulos + fila separadora + fila de valores, con columnas espaciadoras vacías. */
function block(headers: string[], values: string[]): string {
  const cells = (xs: string[], strong: boolean) =>
    xs.map((x) => `<td>${strong ? `<strong>${x}</strong>` : x}</td><td width="3%">&nbsp;</td>`).join("");
  return `<tr>${cells(headers, true)}</tr><tr><td><table><tr><td class="l">&nbsp;</td></tr></table></td></tr><tr>${cells(values, false)}</tr>`;
}

function mail(rows: string[]): string {
  return `<html><head><style>.x{color:red}</style></head><body><table>
<tr><td><strong>Titular</strong>&nbsp; PERSONA DE PRUEBA</td></tr>
<tr><td><span>DETALLE OPERACI&Oacute;N</span></td></tr>
${rows.join("\n")}
</table></body></html>`;
}

const stockSale = mail([
  block(
    ["Mercado", "Valor"],
    ["NASDAQ", "ACME FOODS INC - ACME US<br>\n<font size=1>C&oacute;digo ISIN: US0000000001</font>"],
  ),
  block(["Operaci&oacute;n", "Referencia Operaci&oacute;n"], ["VENTA", "123/1"]),
  block(
    ["Fecha Operaci&oacute;n", "Fecha Valor", "Fecha y Hora Ejecuci&oacute;n"],
    ["20/10/2026", "21/10/2026", "20/10/2026 19:27:57"],
  ),
  block(
    ["N&uacute;mero de t&iacute;tulos/Participaciones", "Precio Bruto", "Importe Bruto"],
    ["13", "62.000&nbsp;USD", "806.00&nbsp;USD"],
  ),
  block(["Comisiones", "Gastos", "Tasas e Impuestos"], ["3.38&nbsp;USD", "0.02&nbsp;USD", "0.00&nbsp;USD"]),
  block(
    ["Retenci&oacute;n Origen", "Retenci&oacute;n Destino", "Importe Efectivo Neto<sup> (1)</sup>"],
    ["0.00&nbsp;USD", "0.00&nbsp;USD", "802.60&nbsp;USD<br>\n<span>712.33&nbsp;EUR</span>"],
  ),
]);

const fundBuy = mail([
  block(
    ["Mercado", "Valor"],
    ["FONDOS EXTR", "EJEMPLO EMERGING MARKETS INDEX S EUR ACC - C&oacute;digo ISIN: IE0000000002 Sociedad Gestora: X"],
  ),
  block(["Operaci&oacute;n", "Referencia Operaci&oacute;n"], ["SUSCRIPCION I.I.C.", "1/2"]),
  block(["Fecha Operaci&oacute;n", "Fecha Valor"], ["02/11/2026", "04/11/2026"]),
  block(
    ["N&uacute;mero de t&iacute;tulos/Participaciones", "Precio Bruto", "Importe Bruto"],
    [".7226", "276.75 EUR", "199.97 EUR"],
  ),
  block(
    ["Retenci&oacute;n Origen", "Retenci&oacute;n Destino", "Importe Efectivo Neto (1)", "Tipo de Cambio"],
    ["0.00 EUR", "0.00 EUR", "1,199.97 EUR", "1.00 EUR"],
  ),
]);

const transfer = (side: "REEMB.POR TRASPASO I" | "SUSCR.POR TRASPASO I", qty: string, price: string) =>
  mail([
    block(["Referencia Traspaso"], ["000111"]),
    block(
      ["Valor (Fondo Reembolsado)", "Valor (Fondo Suscrito)"],
      [
        "FONDO ORIGEN H C&oacute;digo ISIN: LU0000000003 Entidad Gestora: A",
        "FONDO DESTINO D ACC EUR C&oacute;digo ISIN: LU0000000004 Entidad Gestora: B",
      ],
    ),
    block(["Operaci&oacute;n"], [side]),
    block(["Fecha Operaci&oacute;n", "Fecha Valor"], ["30/09/2026", "29/09/2026"]),
    block(["N&uacute;mero de Participaciones", "Valor Liquidativo", "Importe Bruto"], [qty, price, "304.73 EUR"]),
    block(["Comisiones", "Gastos", "Importe Neto"], ["0.00 EUR", "EUR", "304.73 EUR"]),
  ]);

const SUBJECT_OP = "** MYINVESTOR **CONFIRMACIÓN DE OPERACIÓN DE VALORES : XXXX # 20/10/2026 # VENTA";
const SUBJECT_TR = "EJECUCION DE UNA ORDEN DE TRASPASO DE IIC FONDO DESTINO";

describe("correos de MyInvestor", () => {
  it("lee las celdas y el valor de cada columna", () => {
    const cells = bodyCells(stockSale);
    expect(field(cells, "fecha operacion")).toBe("20/10/2026");
    expect(field(cells, "fecha y hora ejecucion")).toBe("20/10/2026 19:27:57");
    expect(field(cells, "tasas e impuestos")).toBe("0.00 USD");
  });

  it("venta de acciones en dólares, con el neto en euros", () => {
    const r = parseMyInvestorMail("m1", SUBJECT_OP, stockSale);
    expect(r).toEqual({
      status: "ok",
      op: {
        messageId: "m1",
        type: "sell",
        date: "2026-10-20",
        isin: "US0000000001",
        name: "Acme Foods Inc",
        market: "NASDAQ",
        kind: "stock",
        quantity: 13,
        price: 62,
        currency: "USD",
        grossLocal: 806,
        netEur: 712.33,
        transfer: false,
      },
    });
  });

  it("suscripción de un fondo (participaciones con punto inicial y miles con coma)", () => {
    const r = parseMyInvestorMail("m2", SUBJECT_OP, fundBuy);
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.op).toMatchObject({
      type: "buy",
      date: "2026-11-02",
      isin: "IE0000000002",
      kind: "fund",
      quantity: 0.7226,
      price: 276.75,
      currency: "EUR",
      netEur: 1199.97,
    });
    expect(r.op.name).toBe("Ejemplo Emerging Markets Index S Eur Acc");
  });

  it("traspaso: el reembolso vende el fondo de origen y la suscripción compra el de destino", () => {
    const out = parseMyInvestorMail("t1", SUBJECT_TR, transfer("REEMB.POR TRASPASO I", "2.170", "140.43 EUR"));
    const inn = parseMyInvestorMail("t2", SUBJECT_TR, transfer("SUSCR.POR TRASPASO I", "3.1325", "97.28 EUR"));
    expect(out).toMatchObject({
      status: "ok",
      op: { type: "sell", isin: "LU0000000003", quantity: 2.17, transfer: true },
    });
    expect(inn).toMatchObject({
      status: "ok",
      op: { type: "buy", isin: "LU0000000004", quantity: 3.1325, netEur: 304.73 },
    });
  });

  it("ignora transferencias y rechazos", () => {
    expect(parseMyInvestorMail("x", "** MYINVESTOR ** TRANSFERENCIA INMEDIATA XXX# 800.00", "").status).toBe("ignored");
    expect(parseMyInvestorMail("y", "COM. DE RECHAZO DE UNA ORDEN DE IIC FONDO", "").status).toBe("ignored");
  });

  it("avisa si el correo no trae ISIN", () => {
    const broken = stockSale.replace(/C&oacute;digo ISIN: US0000000001/, "");
    expect(parseMyInvestorMail("z", SUBJECT_OP, broken)).toEqual({ status: "error", reason: "sin ISIN" });
  });

  it("también lee el texto plano con «|» entre celdas", () => {
    const text = [
      "| Mercado | | Valor |",
      "| FONDOS EXTR | | FONDO X - Código ISIN: IE0000000002 |",
      "| Operación | | Referencia Operación |",
      "| SUSCRIPCION I.I.C. | | 1/1 |",
      "| Fecha Operación | | Fecha Valor |",
      "| 02/11/2026 | | 04/11/2026 |",
      "| Número de títulos/Participaciones | | Precio Bruto | | Importe Bruto |",
      "| 15.05 | | 13.2818 EUR | | 199.89 EUR |",
    ].join("\n");
    expect(parseMyInvestorMail("p", SUBJECT_OP, text)).toMatchObject({
      status: "ok",
      op: { quantity: 15.05, price: 13.2818, netEur: null, grossLocal: 199.89 },
    });
  });
});

describe("¿ya estaba en la cartera?", () => {
  const op = (date: string, quantity: number, messageId = date) => {
    const r = parseMyInvestorMail(messageId, SUBJECT_OP, fundBuy);
    if (r.status !== "ok") throw new Error("fixture");
    return { ...r.op, date, quantity, messageId };
  };
  const known = (id: string, date: string, quantity: number): KnownOperation => ({
    id,
    isin: "IE0000000002",
    type: "buy",
    date,
    quantity,
  });

  it("empareja la orden del CSV (fecha de orden y 3 decimales) con el correo", () => {
    const { fresh, existing } = splitNew([op("2026-11-02", 0.7226)], [known("k1", "2026-10-29", 0.723)]);
    expect(fresh).toHaveLength(0);
    expect(existing).toHaveLength(1);
  });

  it("no confunde compras de meses distintos ni cantidades distintas", () => {
    const { fresh } = splitNew(
      [op("2026-11-02", 0.7226, "a"), op("2026-12-02", 0.7226, "b"), op("2026-11-03", 0.75, "c")],
      [known("k1", "2026-10-29", 0.723)],
    );
    expect(fresh.map((f) => f.messageId)).toEqual(["b", "c"]);
  });

  it("cada operación conocida solo cubre un correo", () => {
    const { fresh } = splitNew(
      [op("2026-11-02", 0.7226, "a"), op("2026-11-03", 0.7226, "b")],
      [known("k1", "2026-11-02", 0.7226)],
    );
    expect(fresh.map((f) => f.messageId)).toEqual(["b"]);
  });
});
