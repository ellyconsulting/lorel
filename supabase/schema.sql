-- Lorel Brand Brain: Datenbank-Schema (Supabase / Postgres)
-- Alle App-Daten liegen in einer Dokument-Tabelle: Sammlung (col) + id + JSON.

create table if not exists public.docs (
  col        text not null,
  id         text not null,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (col, id)
);

-- Team-Liste: nur diese E-Mails sehen und bearbeiten etwas.
create table if not exists public.team (
  email text primary key,
  owner boolean not null default false
);
alter table public.team enable row level security;  -- keine Policies: nur per SQL/Dashboard pflegbar

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team where owner and lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

grant execute on function public.is_member() to authenticated;
grant execute on function public.is_owner() to authenticated;

alter table public.docs enable row level security;

drop policy if exists docs_read on public.docs;
create policy docs_read on public.docs for select to authenticated using (public.is_member());

-- Schreiben: Team-Mitglieder; Analytics nur Owner (bzw. Claudes Auswertung per SQL);
-- Profile (members) nur das eigene, Owner darf alle.
drop policy if exists docs_insert on public.docs;
create policy docs_insert on public.docs for insert to authenticated with check (
  public.is_member()
  and (col <> 'analytics' or public.is_owner())
  and (col <> 'members' or id = auth.uid()::text or public.is_owner())
);
drop policy if exists docs_update on public.docs;
create policy docs_update on public.docs for update to authenticated
  using (public.is_member() and (col <> 'analytics' or public.is_owner()) and (col <> 'members' or id = auth.uid()::text or public.is_owner()))
  with check (public.is_member() and (col <> 'analytics' or public.is_owner()) and (col <> 'members' or id = auth.uid()::text or public.is_owner()));
drop policy if exists docs_delete on public.docs;
create policy docs_delete on public.docs for delete to authenticated using (
  public.is_member()
  and (col <> 'analytics' or public.is_owner())
  and (col <> 'members' or id = auth.uid()::text or public.is_owner())
);

-- Live-Updates
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
