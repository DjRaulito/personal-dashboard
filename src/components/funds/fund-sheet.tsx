"use client";

import { useState, useTransition } from "react";
import { TableScroll, THead, Td, Th, Tr } from "@/components/kit/table";
import { clsx } from "clsx";
import {
  addFundsAction,
  deleteFundAction,
  linkMorningstarAction,
  retryFundAction,
  updateFundAction,
} from "@/app/(app)/inversiones/carteras/actions";
import { notify } from "@/components/kit/feedback";
import { Sheet } from "@/components/sheet";
import { buttonClass, Field, inputClass } from "@/components/ui";
import { isValidIsin } from "@/lib/funds/isin";
import { FUND_PERIODS, FUND_PERIOD_LABELS } from "@/lib/funds/metrics";
import type { CatalogFund } from "@/lib/funds/server";
import type { TypeNode } from "@/lib/funds/types";
import { trendClass } from "@/lib/trend";
import { day, month, num, pct } from "./format";
import { Select } from "@/components/kit/select";
import { Checkbox } from "@/components/kit/checkbox";

function TypeSelects({
  tree,
  typeId,
  subtypeId,
  onChange,
}: {
  tree: TypeNode[];
  typeId: string;
  subtypeId: string | null;
  onChange: (typeId: string, subtypeId: string | null) => void;
}) {
  const type = tree.find((t) => t.id === typeId);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label="Tipo">
        <Select className={inputClass} value={typeId} onChange={(e) => onChange(e.target.value, null)}>
          {tree.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Subtipo">
        <Select
          className={inputClass}
          value={subtypeId ?? ""}
          disabled={!type?.children.length}
          onChange={(e) => onChange(typeId, e.target.value || null)}
        >
          <option value="">{type?.children.length ? "Sin subtipo" : "Este tipo no tiene subtipos"}</option>
          {type?.children.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

/** Alta de un fondo por ISIN. */
export function AddFundSheet({
  tree,
  onClose,
  onAdded,
}: {
  tree: TypeNode[];
  onClose: () => void;
  onAdded: () => void;
}) {
  const [isin, setIsin] = useState("");
  const [typeId, setTypeId] = useState(tree[0]?.id ?? "");
  const [subtypeId, setSubtypeId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const clean = isin.trim().toUpperCase();
  const valid = isValidIsin(clean);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) {
      setMessage({ ok: false, text: "Ese ISIN no es válido: revisa las letras y la última cifra." });
      return;
    }
    start(async () => {
      const r = await addFundsAction([{ isin: clean, typeId, subtypeId, name: null }]);
      if (!r.ok) setMessage({ ok: false, text: r.message ?? "No se pudo añadir." });
      else if (r.duplicates.length) setMessage({ ok: false, text: "Ese fondo ya está en tu catálogo." });
      else {
        setMessage({ ok: true, text: "Añadido. Buscando su nombre y sus precios…" });
        setIsin("");
        onAdded();
      }
    });
  };

  return (
    <Sheet title="Añadir fondo" onClose={onClose} side>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="ISIN" error={clean.length >= 12 && !valid ? "ISIN no válido" : undefined}>
          <input
            className={clsx(inputClass, "font-mono uppercase")}
            value={isin}
            onChange={(e) => setIsin(e.target.value)}
            placeholder="IE00BYX5NX33"
            maxLength={14}
            autoComplete="off"
            spellCheck={false}
            autoFocus
            required
          />
        </Field>
        <TypeSelects
          tree={tree}
          typeId={typeId}
          subtypeId={subtypeId}
          onChange={(t, s) => {
            setTypeId(t);
            setSubtypeId(s);
          }}
        />
        <p className="text-muted text-sm">
          El nombre, los gastos y los precios se buscan solos: primero en Morningstar (fondos) y, si no está, en Yahoo
          (ETFs, mejor en una bolsa en euros).
        </p>
        {message && (
          <p
            role={message.ok ? "status" : "alert"}
            className={message.ok ? "text-finance text-sm" : "text-attention text-sm"}
          >
            {message.ok ? message.text : `! ${message.text}`}
          </p>
        )}
        <div className="flex gap-2">
          <button type="submit" className={buttonClass.primary} disabled={pending}>
            {pending ? "Añadiendo…" : "Añadir"}
          </button>
          <button type="button" className={buttonClass.secondary} onClick={onClose}>
            Cerrar
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** Para un fondo que no sale por ISIN: pegar el enlace de su ficha de Morningstar. */
function MorningstarLink({ fund, onDone }: { fund: CatalogFund; onDone: () => void }) {
  const unnamed = fund.name === fund.isin;
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="bg-surface-2 rounded-inner flex flex-col gap-3 p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await linkMorningstarAction(fund.id, link, name);
          if (!r.ok) return setError(r.message ?? "No se pudo guardar.");
          notify("Fondo encontrado", { type: "success" });
          onDone();
        });
      }}
    >
      <Field label="Enlace de Morningstar" error={error ?? undefined}>
        <input
          className={inputClass}
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://global.morningstar.com/…"
          maxLength={500}
          autoComplete="off"
          spellCheck={false}
          required
        />
      </Field>
      {unnamed && (
        <Field label="Nombre del fondo">
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
        </Field>
      )}
      <p className="text-muted text-xs">
        Abre la ficha del fondo en Morningstar y copia su dirección. Comprueba que sea la misma clase: {fund.isin}.
      </p>
      <button type="submit" className={clsx(buttonClass.primary, "self-start")} disabled={pending}>
        {pending ? "Comprobando…" : "Usar este enlace"}
      </button>
    </form>
  );
}

/** Ficha de un fondo: métricas de todos los periodos y edición. */
export function FundSheet({
  fund,
  tree,
  usedIn,
  onClose,
  onRemoved,
}: {
  fund: CatalogFund;
  tree: TypeNode[];
  /** Carteras guardadas que lo incluyen. */
  usedIn: string[];
  onClose: () => void;
  onRemoved?: () => void;
}) {
  const [typeId, setTypeId] = useState(fund.typeId);
  const [subtypeId, setSubtypeId] = useState(fund.subtypeId);
  const [favorite, setFavorite] = useState(fund.favorite);
  const [distributing, setDistributing] = useState(fund.distributing);
  const [note, setNote] = useState(fund.note);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      const r = await updateFundAction(fund.id, { typeId, subtypeId, favorite, distributing, note });
      if (r.ok) onClose();
      else setMessage(r.message ?? "No se pudo guardar.");
    });

  return (
    <Sheet title="Ficha del fondo" onClose={onClose} side>
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-base leading-snug font-semibold">{fund.name}</p>
          <p className="text-muted mt-1 text-sm">
            {fund.isin}
            {fund.category && ` · ${fund.category}`}
          </p>
          <p className="text-muted mt-1 text-xs">
            {fund.source === "morningstar"
              ? "Precios de Morningstar"
              : fund.source === "yahoo"
                ? `Precios de Yahoo${fund.currency && fund.currency !== "EUR" ? ` (en ${fund.currency}, pasados a euros)` : ""}`
                : "Sin fuente de precios"}
            {fund.historyStart && ` · datos desde ${day(fund.historyStart)}`}
            {fund.historyEnd && ` hasta ${day(fund.historyEnd)}`}
            {fund.ter != null && ` · gastos ${pct(fund.ter, false, 2)}`}
          </p>
          {fund.statusDetail && <p className="text-attention mt-2 text-sm">! {fund.statusDetail}</p>}
        </div>

        {(fund.status === "no_encontrado" || fund.status === "error") && (
          <MorningstarLink fund={fund} onDone={onClose} />
        )}

        <TableScroll>
          <THead>
            <Th>Periodo</Th>
            <Th align="right">Rent.</Th>
            <Th align="right">Vol.</Th>
            <Th align="right">Máx. caída</Th>
            <Th align="right" short="R/V">
              Rent./vol.
            </Th>
          </THead>
          <tbody>
            {FUND_PERIODS.map((p) => {
              const m = fund.metrics[p];
              return (
                <Tr key={p}>
                  <Td rowHeader>{FUND_PERIOD_LABELS[p]}</Td>
                  {m ? (
                    <>
                      <Td align="right" className={clsx("font-semibold", trendClass(m.ret))}>
                        {pct(m.ret)}
                      </Td>
                      <Td align="right">{pct(m.vol, false)}</Td>
                      <Td align="right">
                        <span className={trendClass(m.maxDrawdown)}>{pct(m.maxDrawdown)}</span>
                        {m.peakDate && (
                          <span className="text-muted block text-[11px]">
                            {month(m.peakDate)} → {month(m.troughDate)}
                          </span>
                        )}
                      </Td>
                      <Td align="right">{num(m.ratio)}</Td>
                    </>
                  ) : (
                    <Td align="right" colSpan={4} className="text-muted text-xs">
                      Sin histórico suficiente
                    </Td>
                  )}
                </Tr>
              );
            })}
          </tbody>
        </TableScroll>
        {distributing && (
          <p className="bg-surface-2 rounded-inner text-attention px-3.5 py-2.5 text-sm">
            ! Clase de reparto: si los precios no incluyen los dividendos, su rentabilidad sale más baja de lo real.
            {fund.source === "yahoo" && " (Con Yahoo se usan cierres ajustados, que sí los incluyen.)"}
          </p>
        )}

        <TypeSelects
          tree={tree}
          typeId={typeId}
          subtypeId={subtypeId}
          onChange={(t, s) => {
            setTypeId(t);
            setSubtypeId(s);
          }}
        />
        <div className="flex flex-col gap-2 text-sm">
          <label className="flex items-center gap-2">
            <Checkbox checked={favorite} onChange={(e) => setFavorite(e.target.checked)} /> Favorito
          </label>
          <label className="flex items-center gap-2">
            <Checkbox checked={distributing} onChange={(e) => setDistributing(e.target.checked)} /> Clase de reparto
            (paga dividendos)
          </label>
        </div>
        <Field label="Nota">
          <textarea
            className={inputClass}
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {message && <p className="text-attention text-sm">! {message}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass.primary} disabled={pending} onClick={save}>
            Guardar
          </button>
          <button
            type="button"
            className={buttonClass.secondary}
            disabled={pending}
            onClick={() =>
              start(async () => {
                await retryFundAction(fund.id);
                onClose();
              })
            }
          >
            {pending ? "Buscando…" : "Volver a buscar"}
          </button>
          {!confirmDelete ? (
            <button type="button" className={buttonClass.danger} onClick={() => setConfirmDelete(true)}>
              Borrar
            </button>
          ) : (
            <div className="bg-surface-2 rounded-inner flex w-full flex-col gap-2 p-3 text-sm">
              <p>
                {usedIn.length
                  ? `Está en ${usedIn.length === 1 ? "la cartera" : "las carteras"} ${usedIn.join(", ")}: se quitará de ${usedIn.length === 1 ? "ella" : "ellas"}.`
                  : "Se borrará del catálogo."}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={buttonClass.danger}
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await deleteFundAction(fund.id);
                      if (r.ok) {
                        onRemoved?.();
                        onClose();
                      } else setMessage(r.message ?? "No se pudo borrar.");
                    })
                  }
                >
                  Sí, borrar
                </button>
                <button type="button" className={buttonClass.secondary} onClick={() => setConfirmDelete(false)}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Sheet>
  );
}
