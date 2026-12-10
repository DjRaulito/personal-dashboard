-- Benchmark propio de cada cartera: lista de fondos/ETF de tu base con su peso,
-- p. ej. [{"fundId": "…", "weightBp": 7500}, {"fundId": "…", "weightBp": 2500}].
-- Vacío = se compara con el MSCI World.
alter table public.fund_portfolios
  add column benchmark jsonb not null default '[]'::jsonb
  check (jsonb_typeof(benchmark) = 'array' and jsonb_array_length(benchmark) <= 20);
