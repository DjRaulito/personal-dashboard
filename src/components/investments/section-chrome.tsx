"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/** Título y pestañas de Inversiones. La página de una posición tiene su propia cabecera con «volver». */
export function SectionChrome({ children }: { children: ReactNode }) {
  return /^\/inversiones\/posiciones\/[^/]+/.test(usePathname()) ? null : <>{children}</>;
}
