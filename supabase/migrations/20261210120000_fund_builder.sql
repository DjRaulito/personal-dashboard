-- Creador de carteras: tipos de fondo configurables, catálogo de fondos (por ISIN) con sus
-- métricas calculadas y carteras personalizadas con sus pesos.

-- Tipos y subtipos (un subtipo es un tipo con parent_id)
create table public.fund_types (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id uuid references public.fund_types (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  position integer not null default 0,
  -- Rentabilidad anual esperada (fracción: 0,055 = 5,5 %)
  expected_return numeric(6, 4) check (expected_return between -1 and 1),
  color text check (color in ('finance', 'nutrition', 'wardrobe', 'content', 'attention', 'expense', 'extra')),
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, parent_id, name)
);

create index fund_types_user_idx on public.fund_types (user_id, position);
create index fund_types_parent_idx on public.fund_types (parent_id);

create table public.funds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  isin text not null check (isin ~ '^[A-Z]{2}[A-Z0-9]{9}[0-9]$'),
  name text not null default '' check (char_length(name) <= 200),
  type_id uuid not null references public.fund_types (id) on delete restrict,
  subtype_id uuid references public.fund_types (id) on delete set null,
  -- "ms:<id>" (Morningstar) o símbolo de Yahoo
  price_symbol text check (char_length(price_symbol) <= 40),
  currency text check (currency ~ '^[A-Z]{3}$'),
  category text check (char_length(category) <= 120),
  -- Gastos corrientes (fracción: 0,0012 = 0,12 %)
  ter numeric(7, 5) check (ter between 0 and 0.2),
  distributing boolean not null default false,
  favorite boolean not null default false,
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'pendiente' check (status in ('pendiente', 'ok', 'no_encontrado', 'error')),
  status_detail text not null default '' check (char_length(status_detail) <= 300),
  -- Cierres diarios en EUR: { "s": inicio, "o": [días desde s], "v": [valores] }
  history jsonb check (pg_column_size(history) <= 200000),
  history_start date,
  history_end date,
  metrics jsonb not null default '{}'::jsonb check (pg_column_size(metrics) <= 20000),
  refreshed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, isin)
);

create index funds_user_idx on public.funds (user_id, type_id);
create index funds_type_idx on public.funds (type_id);
create index funds_subtype_idx on public.funds (subtype_id);
create index funds_refresh_idx on public.funds (user_id, refreshed_at nulls first);

create table public.fund_portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  mode text not null default 'unica' check (mode in ('unica', 'dca')),
  amount_cents bigint not null default 1000000 check (amount_cents between 0 and 100000000000),
  monthly_cents bigint not null default 50000 check (monthly_cents between 0 and 10000000000),
  period text not null default '3A' check (period in ('YTD', '12M', '1A', '3A', '5A')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create index fund_portfolios_user_idx on public.fund_portfolios (user_id, updated_at desc);

create table public.fund_portfolio_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  portfolio_id uuid not null references public.fund_portfolios (id) on delete cascade,
  fund_id uuid not null references public.funds (id) on delete cascade,
  -- Peso en puntos básicos (100 = 1 %)
  weight_bp integer not null default 0 check (weight_bp between 0 and 10000),
  position integer not null default 0,
  unique (portfolio_id, fund_id)
);

create index fund_portfolio_items_user_idx on public.fund_portfolio_items (user_id);
create index fund_portfolio_items_fund_idx on public.fund_portfolio_items (fund_id);

alter table public.fund_types enable row level security;
alter table public.funds enable row level security;
alter table public.fund_portfolios enable row level security;
alter table public.fund_portfolio_items enable row level security;

create policy "fund_types: propios" on public.fund_types for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "funds: propios" on public.funds for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "fund_portfolios: propios" on public.fund_portfolios for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "fund_portfolio_items: propios" on public.fund_portfolio_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.fund_types, public.funds, public.fund_portfolios, public.fund_portfolio_items from anon;
