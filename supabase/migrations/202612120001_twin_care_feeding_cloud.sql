create table if not exists public.children (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  slug text not null check (slug in ('elias', 'elian')),
  display_name text not null,
  reminder_interval_hours smallint not null default 3
    check (reminder_interval_hours in (2, 3, 4)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint children_user_slug_unique unique (user_id, slug),
  constraint children_id_user_unique unique (id, user_id)
);

create table if not exists public.feedings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  child_id uuid not null,
  legacy_id text not null,
  fed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint feedings_child_owner_fk
    foreign key (child_id, user_id)
    references public.children (id, user_id)
    on delete cascade,
  constraint feedings_legacy_unique unique (user_id, child_id, legacy_id)
);

create index if not exists feedings_child_fed_at_idx
  on public.feedings (child_id, fed_at desc);

alter table public.children enable row level security;
alter table public.feedings enable row level security;

revoke all on table public.children from anon, authenticated;
revoke all on table public.feedings from anon, authenticated;
grant select, insert, update on table public.children to authenticated;
grant select, insert, update on table public.feedings to authenticated;

drop policy if exists children_select_own on public.children;
create policy children_select_own
  on public.children for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists children_insert_own on public.children;
create policy children_insert_own
  on public.children for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists children_update_own on public.children;
create policy children_update_own
  on public.children for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists feedings_select_own on public.feedings;
create policy feedings_select_own
  on public.feedings for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists feedings_insert_own on public.feedings;
create policy feedings_insert_own
  on public.feedings for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists feedings_update_own on public.feedings;
create policy feedings_update_own
  on public.feedings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

do $$
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    create publication supabase_realtime;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'children'
  ) then
    alter publication supabase_realtime add table public.children;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'feedings'
  ) then
    alter publication supabase_realtime add table public.feedings;
  end if;
end
$$;
