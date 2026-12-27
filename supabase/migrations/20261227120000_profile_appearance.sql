-- Apariencia elegida en Ajustes → Apariencia.
-- Formato: { "palette": "tinta", "style": "pastel", "finish": "matte" }. null = la de siempre.
alter table public.profiles add column if not exists appearance jsonb;
