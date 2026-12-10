"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { addFundsAction } from "@/app/(app)/inversiones/carteras/actions";
import { buttonClass, inputClass } from "@/components/ui";
import { candidatesFromSheets, candidatesFromText, type ImportCandidate } from "@/lib/funds/import";
import type { FundType, TypeNode } from "@/lib/funds/types";
import { FundsRefresher } from "./refresher";
import { Select } from "@/components/kit/select";

interface Row extends ImportCandidate {
  include: boolean;
  exists: boolean;
}

async function readWorkbook(file: File): Promise<{ sheet: string; data: unknown[][] }[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    const readXlsxFile = (await import("read-excel-file/browser")).default;
    return (await readXlsxFile(file)).map((s) => ({ sheet: s.sheet, data: s.data as unknown[][] }));
  }
  if (name.endsWith(".xls")) throw new Error("Los .xls antiguos no se pueden leer. Guárdalo como .xlsx o .csv.");
  const { readSheetFile } = await import("@/lib/finance/read-sheet");
  return [{ sheet: file.name.replace(/\.[^.]+$/, ""), data: await readSheetFile(file) }];
}

export function FundImporter({ tree, types, existing }: { tree: TypeNode[]; types: FundType[]; existing: string[] }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [runToken, setRunToken] = useState(0);
  const [added, setAdded] = useState(0);
  const [bulkType, setBulkType] = useState("");
  const [pending, start] = useTransition();
  const known = useMemo(() => new Set(existing), [existing]);

  const load = (list: ImportCandidate[]) => {
    setResult(null);
    if (list.length === 0) {
      setError("No se ha encontrado ningún ISIN válido.");
      setRows(null);
      return;
    }
    setError(null);
    setRows(list.map((c) => ({ ...c, include: !known.has(c.isin), exists: known.has(c.isin) })));
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      load(candidatesFromSheets(await readWorkbook(file), types));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer el archivo.");
    }
  };

  const update = (isin: string, patch: Partial<Row>) =>
    setRows((rs) => rs?.map((r) => (r.isin === isin ? { ...r, ...patch } : r)) ?? null);

  const selectable = rows?.filter((r) => !r.exists) ?? [];
  const chosen = selectable.filter((r) => r.include);
  const untyped = chosen.filter((r) => !r.typeId);

  const applyBulk = () => {
    if (!bulkType) return;
    setRows((rs) => rs?.map((r) => (r.include && !r.exists ? { ...r, typeId: bulkType, subtypeId: null } : r)) ?? null);
  };

  const submit = () =>
    start(async () => {
      if (untyped.length) {
        setError(`Elige el tipo de ${untyped.length} ${untyped.length === 1 ? "fondo" : "fondos"} o desmárcalos.`);
        return;
      }
      setError(null);
      let total = 0;
      const dup: string[] = [];
      const bad: string[] = [];
      for (let i = 0; i < chosen.length; i += 100) {
        const r = await addFundsAction(
          chosen
            .slice(i, i + 100)
            .map((c) => ({ isin: c.isin, typeId: c.typeId, subtypeId: c.subtypeId, name: c.name })),
        );
        if (!r.ok) {
          setError(r.message ?? "No se pudo importar.");
          break;
        }
        total += r.added;
        dup.push(...r.duplicates);
        bad.push(...r.invalid);
      }
      setAdded(total);
      setResult(
        `${total} ${total === 1 ? "fondo añadido" : "fondos añadidos"}` +
          (dup.length ? `, ${dup.length} ya estaban` : "") +
          (bad.length ? `, ${bad.length} no válidos` : "") +
          ". Ahora se buscan sus nombres y precios.",
      );
      setRows(null);
      setText("");
      setRunToken((t) => t + 1);
    });

  return (
    <div className="flex flex-col gap-5">
      {result && (
        <div className="flex flex-col gap-3">
          <p role="status" className="text-finance text-sm">
            {result}
          </p>
          {added > 0 && <FundsRefresher pending={added} runToken={runToken} />}
          <Link href="/inversiones/fondos" className={clsx(buttonClass.secondary, "self-start")}>
            Ver la base de fondos
          </Link>
        </div>
      )}

      {!rows && (
        <div className="grid gap-5 md:grid-cols-2">
          <label className="bg-surface-2 rounded-inner border-border-strong flex cursor-pointer flex-col gap-2 border border-dashed p-5 text-sm">
            <span className="font-semibold">Subir un Excel o CSV</span>
            <span className="text-muted">
              Se leen todas las pestañas y se buscan los ISINs en cualquier celda. Si una pestaña o una columna se llama
              como uno de tus tipos («RF corto plazo», «Renta variable»…), los fondos se asignan a ese tipo. El archivo
              no se sube a ningún sitio.
            </span>
            <input
              type="file"
              accept=".xlsx,.csv,.txt"
              className="text-sm"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
          </label>
          <div className="flex flex-col gap-2 text-sm">
            <label htmlFor="isin-list" className="font-semibold">
              O pegar una lista
            </label>
            <textarea
              id="isin-list"
              className={clsx(inputClass, "font-mono")}
              rows={6}
              placeholder={"IE00BYX5NX33  Renta variable\nFR0000989626  Monetario"}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <span className="text-muted">Un fondo por línea. Puedes poner el tipo al lado.</span>
            <button
              type="button"
              className={clsx(buttonClass.secondary, "self-start")}
              disabled={!text.trim()}
              onClick={() => load(candidatesFromText(text, types))}
            >
              Revisar lista
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-attention text-sm">
          ! {error}
        </p>
      )}

      {rows && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              <span className="font-semibold">{rows.length}</span> ISINs encontrados ·{" "}
              <span className="font-semibold">{selectable.length}</span> nuevos
              {rows.length - selectable.length > 0 && ` · ${rows.length - selectable.length} ya en tu catálogo`}
              {untyped.length > 0 && <span className="text-attention"> · ! {untyped.length} sin tipo</span>}
            </span>
            <span className="flex items-center gap-2 sm:ml-auto">
              <Select
                className={clsx(inputClass, "!w-auto py-1.5")}
                value={bulkType}
                onChange={(e) => setBulkType(e.target.value)}
                aria-label="Tipo para los marcados"
              >
                <option value="">Tipo para los marcados…</option>
                {tree.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
              <button type="button" className={buttonClass.secondary} disabled={!bulkType} onClick={applyBulk}>
                Asignar
              </button>
            </span>
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-muted text-xs">
                  <th scope="col" className="w-8 py-2 text-left">
                    <input
                      type="checkbox"
                      aria-label="Marcar todos"
                      checked={selectable.length > 0 && selectable.every((r) => r.include)}
                      onChange={(e) =>
                        setRows((rs) => rs?.map((r) => (r.exists ? r : { ...r, include: e.target.checked })) ?? null)
                      }
                    />
                  </th>
                  <th scope="col" className="py-2 text-left font-medium">
                    Fondo
                  </th>
                  <th scope="col" className="py-2 pl-2 text-left font-medium">
                    Pestaña
                  </th>
                  <th scope="col" className="py-2 pl-2 text-left font-medium">
                    Tipo
                  </th>
                  <th scope="col" className="py-2 pl-2 text-left font-medium">
                    Subtipo
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const type = tree.find((t) => t.id === r.typeId);
                  return (
                    <tr key={r.isin} className={clsx("border-border border-t", r.exists && "text-muted")}>
                      <td className="py-2">
                        <input
                          type="checkbox"
                          aria-label={`Importar ${r.isin}`}
                          checked={r.include}
                          disabled={r.exists}
                          onChange={(e) => update(r.isin, { include: e.target.checked })}
                        />
                      </td>
                      <th scope="row" className="max-w-[260px] py-2 text-left font-medium">
                        <span className="block truncate" title={r.name ?? undefined}>
                          {r.name ?? "Sin nombre (se buscará)"}
                        </span>
                        <span className="text-muted block font-mono text-[11px] font-normal">
                          {r.isin}
                          {r.exists && " · ya en tu catálogo"}
                        </span>
                      </th>
                      <td className="text-muted max-w-[120px] truncate py-2 pl-2">{r.source}</td>
                      <td className="py-2 pl-2">
                        {!r.exists && (
                          <Select
                            className={clsx(inputClass, "py-1.5", r.include && !r.typeId && "border-attention")}
                            value={r.typeId ?? ""}
                            aria-label={`Tipo de ${r.isin}`}
                            onChange={(e) => update(r.isin, { typeId: e.target.value || null, subtypeId: null })}
                          >
                            <option value="">! Elige un tipo</option>
                            {tree.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </Select>
                        )}
                      </td>
                      <td className="py-2 pl-2">
                        {!r.exists && type && type.children.length > 0 && (
                          <Select
                            className={clsx(inputClass, "py-1.5")}
                            value={r.subtypeId ?? ""}
                            aria-label={`Subtipo de ${r.isin}`}
                            onChange={(e) => update(r.isin, { subtypeId: e.target.value || null })}
                          >
                            <option value="">Sin subtipo</option>
                            {type.children.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </Select>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonClass.primary}
              disabled={pending || chosen.length === 0}
              onClick={submit}
            >
              {pending ? "Importando…" : `Importar ${chosen.length} ${chosen.length === 1 ? "fondo" : "fondos"}`}
            </button>
            <button type="button" className={buttonClass.secondary} onClick={() => setRows(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
