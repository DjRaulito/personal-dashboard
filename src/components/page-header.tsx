export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end gap-4 md:pt-2">
      <div className="min-w-0">
        <h1 className="font-display text-3xl leading-none font-extrabold sm:text-4xl">{title}</h1>
        {subtitle && <p className="text-muted mt-2 first-letter:uppercase">{subtitle}</p>}
      </div>
      {children && <div className="ml-auto">{children}</div>}
    </header>
  );
}

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-3.5 px-3 pt-4 pb-6 sm:gap-5 sm:px-7 md:py-8">{children}</main>
  );
}

/**
 * Cabecera de sección: título grande, subsecciones como control segmentado y la acción
 * principal a la derecha (estructura «barra superior + cabecera + mosaico»).
 */
export function SectionHead({
  title,
  tabs,
  action,
}: {
  title: string;
  tabs?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-5 gap-y-2.5 md:pt-2">
      <h1 className="font-display text-3xl leading-none font-extrabold sm:text-4xl">{title}</h1>
      {tabs}
      {action && <div className="ml-auto">{action}</div>}
    </header>
  );
}
