import { PageShell } from "@/components/page-header";
import { Skeleton } from "@/components/ui";

// Se muestra al instante mientras el servidor prepara la página
export default function Loading() {
  return (
    <PageShell>
      <span className="sr-only" role="status">
        Cargando…
      </span>
      <Skeleton className="h-12 w-64" />
      <div className="gap-board grid md:grid-cols-6">
        <Skeleton className="rounded-inner h-56 md:col-span-6" />
        <Skeleton className="rounded-inner h-64 md:col-span-3" />
        <Skeleton className="rounded-inner h-64 md:col-span-3" />
      </div>
    </PageShell>
  );
}
