import type { ReactNode } from "react";
import { PageHeader } from "./page-header";
import { Row, Rows } from "./scoreboard";
import { TileTitle } from "./tile-title";
import { Tile } from "./ui";
import { Weave } from "./weave";
import type { WeaveRow } from "@/lib/today/weave";

export interface TodayRow {
  key: string;
  label: string;
  hint?: string;
  value?: string;
  note?: string;
  tone?: string;
  href: string;
  /** Lleva «!» delante: hay que hacer algo */
  attention?: boolean;
}

function List({ rows, label }: { rows: TodayRow[]; label: string }) {
  return (
    <Rows label={label} className="border-border mt-3 border-t">
      {rows.map(({ key, attention, ...row }) => (
        <Row
          key={key}
          {...row}
          lead={
            attention ? (
              <span className="text-attention w-3 shrink-0 text-center text-lg font-extrabold">
                <span aria-hidden="true">!</span>
                <span className="sr-only">Atención:</span>
              </span>
            ) : undefined
          }
        />
      ))}
    </Rows>
  );
}

/** Portada: lo que espera, la agenda, cómo vas y la trama de las últimas cuatro semanas. */
export function TodayView({
  title,
  date,
  waiting,
  agenda,
  going,
  payments,
  weave,
}: {
  title: string;
  date: string;
  waiting: TodayRow[];
  agenda: ReactNode;
  going: TodayRow[];
  payments: { rows: TodayRow[]; empty: string };
  weave: { days: string[]; rows: WeaveRow[] };
}) {
  return (
    <>
      <PageHeader title={title} subtitle={date} />
      <Tile>
        <TileTitle>Tus últimas cuatro semanas</TileTitle>
        <div className="mt-2">
          <Weave days={weave.days} rows={weave.rows} />
        </div>
      </Tile>
      <div className="gap-board grid items-start lg:grid-cols-2">
        <div className="gap-board flex min-w-0 flex-col">
          <Tile>
            <TileTitle>Te espera</TileTitle>
            {waiting.length ? (
              <List rows={waiting} label="Te espera" />
            ) : (
              <p className="text-muted mt-3">Nada pendiente. Estás al día.</p>
            )}
          </Tile>
          <Tile>
            <TileTitle>Agenda</TileTitle>
            <div className="mt-3">{agenda}</div>
          </Tile>
        </div>
        <div className="gap-board flex min-w-0 flex-col">
          <Tile>
            <TileTitle>Así vas</TileTitle>
            <List rows={going} label="Así vas" />
          </Tile>
          <Tile>
            <TileTitle>Próximos pagos</TileTitle>
            {payments.rows.length ? (
              <List rows={payments.rows} label="Próximos pagos" />
            ) : (
              <p className="text-muted mt-3">{payments.empty}</p>
            )}
          </Tile>
        </div>
      </div>
    </>
  );
}
