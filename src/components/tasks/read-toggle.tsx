"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Mail, MailOpen } from "lucide-react";
import { setListingSeen } from "@/app/(app)/tareas/inmuebles/actions";

/** Botón «Marcar como leído / no leído». */
export function ReadToggle({ read, pending, onToggle }: { read: boolean; pending: boolean; onToggle: () => void }) {
  const Icon = read ? Mail : MailOpen;
  return (
    <button
      type="button"
      disabled={pending}
      onClick={onToggle}
      className="bg-surface-2 border-border hover:bg-surface rounded-inner inline-flex items-center gap-2 border px-3.5 py-2 text-sm font-medium transition-colors disabled:opacity-50"
    >
      <Icon aria-hidden="true" className="h-4 w-4" />
      {read ? "Marcar como no leído" : "Marcar como leído"}
    </button>
  );
}

/**
 * Para la ficha de un anuncio del radar de inmuebles (`seen_at`). Abrir la ficha ya lo marca
 * como leído, así que empieza en «leído».
 */
export function ListingReadToggle({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [read, setRead] = useState(true);
  return (
    <ReadToggle
      read={read}
      pending={pending}
      onToggle={() =>
        start(async () => {
          setRead(!read);
          await setListingSeen(id, !read);
          router.refresh();
        })
      }
    />
  );
}
