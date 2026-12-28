"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Point } from "@/lib/funds/metrics";
import type { CatalogFund } from "@/lib/funds/server";

const RETRY_MS = [800, 2500];

/**
 * Históricos de los fondos indicados. Cada uno se guarda con la versión que se pidió: lo que falta se
 * calcula siempre a partir de lo que hay, así que una respuesta que llega tarde no deja huecos.
 */
export function useHistories(ids: string[], funds: Map<string, CatalogFund>) {
  const [store, setStore] = useState<Record<string, { version: string; points: Point[] }>>({});
  const [failedKey, setFailedKey] = useState<string | null>(null);

  // id@versión de lo que falta por descargar
  const missingKey = [...new Set(ids)]
    .flatMap((id) => {
      const f = funds.get(id);
      const version = f?.historyEnd ? `${f.historyStart}/${f.historyEnd}` : null;
      return version && store[id]?.version !== version ? [`${id}@${version}`] : [];
    })
    .join(",");
  const failed = missingKey !== "" && failedKey === missingKey;

  useEffect(() => {
    if (!missingKey || failed) return;
    const ctrl = new AbortController();
    const wanted = missingKey.split(",").map((k) => k.split("@") as [string, string]);
    const load = async () => {
      for (let attempt = 0; ; attempt++) {
        try {
          const res = await fetch(`/api/investments/fund-histories?ids=${wanted.map(([id]) => id).join(",")}`, {
            signal: ctrl.signal,
          });
          if (!res.ok) throw new Error(String(res.status));
          const data = (await res.json()) as Record<string, Point[]>;
          if (ctrl.signal.aborted) return;
          setStore((prev) => ({
            ...prev,
            ...Object.fromEntries(wanted.map(([id, version]) => [id, { version, points: data[id] ?? [] }])),
          }));
          return;
        } catch {
          if (ctrl.signal.aborted) return;
          if (attempt >= RETRY_MS.length) {
            setFailedKey(missingKey);
            return;
          }
          await new Promise((r) => setTimeout(r, RETRY_MS[attempt]));
          if (ctrl.signal.aborted) return;
        }
      }
    };
    void load();
    return () => ctrl.abort();
  }, [missingKey, failed]);

  const histories = useMemo(
    () => Object.fromEntries(Object.entries(store).map(([id, h]) => [id, h.points])) as Record<string, Point[]>,
    [store],
  );
  const retry = useCallback(() => setFailedKey(null), []);
  return { histories, loading: missingKey !== "" && !failed, failed, retry };
}
