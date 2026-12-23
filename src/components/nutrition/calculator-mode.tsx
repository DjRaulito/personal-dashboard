"use client";

import { usePathname, useRouter } from "next/navigation";
import { Segmented } from "@/components/kit/segmented";

export type CalculatorMode = "grupo" | "libre";

/** Selector de la calculadora: por grupo (una ración) o libre (juntar raciones de varias comidas). */
export function CalculatorModeSwitch({ mode }: { mode: CalculatorMode }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Segmented<CalculatorMode>
      label="Modo de la calculadora"
      value={mode}
      onChange={(m) => router.replace(m === "libre" ? `${pathname}?modo=libre` : pathname, { scroll: false })}
      options={[
        { value: "grupo", label: "Por grupo" },
        { value: "libre", label: "Libre" },
      ]}
    />
  );
}
