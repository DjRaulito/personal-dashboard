-- Anuncios de inmuebles marcados como favoritos desde la lista o la ficha
alter table public.property_listings add column if not exists favorite boolean not null default false;
