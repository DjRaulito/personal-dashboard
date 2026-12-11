-- Menú configurable: secciones en la barra, en «Más» u ocultas, y su orden.
-- Formato: [{ "key": "finance", "place": "bar" | "more" | "hidden" }, ...]. null = menú por defecto.
alter table public.profiles add column if not exists nav jsonb;
