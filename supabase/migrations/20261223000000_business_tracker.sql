-- Multi-user business tracker. Purely additive: public.ledger_entries is read, never changed.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create function private.new_join_code() returns text
language sql volatile set search_path = '' as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
$$;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  weekly_savings_goal numeric(14,2) check (weekly_savings_goal > 0),
  created_at timestamptz not null default now()
);

-- Separate from businesses so that only the owner can read it.
create table public.business_invites (
  business_id uuid primary key references public.businesses on delete cascade,
  code text not null unique default private.new_join_code()
);

create table public.business_members (
  business_id uuid not null references public.businesses on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  role text not null check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index on public.business_members (user_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  is_bill boolean not null default false,
  monthly_budget numeric(14,2) check (monthly_budget > 0),
  due_day int check (due_day between 1 and 31),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (business_id, id)
);
create unique index on public.categories (business_id, lower(name)) where not archived;

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  kind text not null check (kind in ('income', 'expense', 'saving')),
  amount numeric(14,2) not null check (amount > 0),
  category_id uuid,
  note text not null default '' check (char_length(note) <= 200),
  entry_date date not null,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  legacy_id uuid unique,
  foreign key (business_id, category_id) references public.categories (business_id, id),
  check (kind = 'expense' or category_id is null)
);
create index on public.entries (business_id, entry_date);
create index on public.entries (business_id, category_id);
create index on public.entries (created_by);

create function private.is_member(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.business_members m
                 where m.business_id = b and m.user_id = (select auth.uid()))
$$;
create function private.is_owner(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.business_members m
                 where m.business_id = b and m.user_id = (select auth.uid()) and m.role = 'owner')
$$;

create function private.add_default_categories(b uuid) returns void
language sql set search_path = '' as $$
  insert into public.categories (business_id, name, is_bill)
  values (b,'Light',true),(b,'Data',true),(b,'Petrol',true),(b,'Food',true),
         (b,'Stock',false),(b,'Transport',false),(b,'Misc',false)
$$;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_member(uuid), private.is_owner(uuid) to authenticated;

alter table public.businesses enable row level security;
alter table public.business_invites enable row level security;
alter table public.business_members enable row level security;
alter table public.categories enable row level security;
alter table public.entries enable row level security;

revoke all on public.businesses, public.business_invites, public.business_members,
  public.categories, public.entries from anon, authenticated;
grant select on public.businesses, public.business_invites, public.business_members,
  public.categories, public.entries to authenticated;
grant update (name, weekly_savings_goal) on public.businesses to authenticated;
grant delete on public.business_members to authenticated;
grant insert (business_id, name, is_bill, monthly_budget, due_day),
  update (name, is_bill, monthly_budget, due_day, archived) on public.categories to authenticated;
grant insert (business_id, kind, amount, category_id, note, entry_date),
  update (kind, amount, category_id, note, entry_date), delete on public.entries to authenticated;

create policy "members read business" on public.businesses for select to authenticated using (private.is_member(id));
create policy "owner edits business" on public.businesses for update to authenticated
  using (private.is_owner(id)) with check (private.is_owner(id));
create policy "owner reads invite" on public.business_invites for select to authenticated using (private.is_owner(business_id));
create policy "members read members" on public.business_members for select to authenticated using (private.is_member(business_id));
create policy "owner removes members" on public.business_members for delete to authenticated
  using (private.is_owner(business_id) and role = 'member');
create policy "members read categories" on public.categories for select to authenticated using (private.is_member(business_id));
create policy "members add categories" on public.categories for insert to authenticated with check (private.is_member(business_id));
create policy "members edit categories" on public.categories for update to authenticated
  using (private.is_member(business_id)) with check (private.is_member(business_id));
create policy "members read entries" on public.entries for select to authenticated using (private.is_member(business_id));
create policy "members add entries" on public.entries for insert to authenticated
  with check (private.is_member(business_id) and created_by = (select auth.uid()));
create policy "members edit entries" on public.entries for update to authenticated
  using (private.is_member(business_id)) with check (private.is_member(business_id));
create policy "members delete entries" on public.entries for delete to authenticated using (private.is_member(business_id));

create function public.create_business(business_name text, my_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  insert into public.businesses (name) values (btrim(business_name)) returning id into b;
  insert into public.business_invites (business_id) values (b);
  insert into public.business_members values (b, auth.uid(), btrim(my_name), 'owner', now());
  perform private.add_default_categories(b);
  return b;
end $$;

-- The first person to join a business that has no members yet becomes its owner.
create function public.join_business(invite_code text, my_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare b uuid; r text;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  select business_id into b from public.business_invites
    where code = upper(regexp_replace(invite_code, '[^0-9a-zA-Z]', '', 'g')) for update;
  if b is null then raise exception 'That invite code is not valid'; end if;
  r := case when exists (select 1 from public.business_members where business_id = b)
       then 'member' else 'owner' end;
  insert into public.business_members values (b, auth.uid(), btrim(my_name), r, now())
    on conflict do nothing;
  -- A code that made someone the owner must not be reusable.
  if r = 'owner' then
    update public.business_invites set code = private.new_join_code() where business_id = b;
  end if;
  return b;
end $$;

create function public.reset_invite_code(b uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  if not private.is_owner(b) then raise exception 'Only the owner can do this'; end if;
  update public.business_invites set code = private.new_join_code() where business_id = b returning code into c;
  return c;
end $$;

create function public.business_totals(b uuid) returns table (kind text, total numeric)
language sql stable security invoker set search_path = '' as $$
  select e.kind, sum(e.amount) from public.entries e where e.business_id = b group by e.kind
$$;

create function public.ping() returns boolean language sql stable set search_path = '' as $$ select true $$;

revoke all on function public.create_business(text,text), public.join_business(text,text),
  public.reset_invite_code(uuid), public.business_totals(uuid) from public, anon;
grant execute on function public.create_business(text,text), public.join_business(text,text),
  public.reset_invite_code(uuid), public.business_totals(uuid) to authenticated;
grant execute on function public.ping() to anon, authenticated;

-- Copies ledger rows not copied yet, so it is safe to run again at switch-over.
create function private.import_legacy(b uuid) returns bigint
language plpgsql set search_path = '' as $$
declare n bigint;
begin
  with mapped as (
    select l.*, case
      when l.category in ('LIGHT','NEPA') then 'Light'
      when l.category like 'DATA%' then 'Data'
      when l.category = 'PETROL' then 'Petrol'
      when l.category = 'FOOD' then 'Food'
      when l.category = 'MISC: INVENTORY' then 'Stock'
      else 'Misc' end as cat
    from public.ledger_entries l where l.type is not null and l.amount > 0
  )
  insert into public.entries (business_id, kind, amount, category_id, note, entry_date, created_by, created_at, legacy_id)
  select b, case m.type when 'INCOME' then 'income' when 'EXPENSE' then 'expense' else 'saving' end,
    m.amount, case when m.type = 'EXPENSE' then c.id end,
    left(case when m.description in (m.type, m.category) then '' else m.description end, 200),
    (m.created_at at time zone 'Africa/Lagos')::date, null, m.created_at, m.id
  from mapped m
  join public.categories c on c.business_id = b and c.name = m.cat
  on conflict (legacy_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function private.import_legacy(uuid) from public, anon, authenticated;

-- Existing records, waiting for their owner to claim them with the invite code.
do $$
declare b uuid;
begin
  if exists (select 1 from public.ledger_entries) then
    insert into public.businesses (name) values ('My business') returning id into b;
    insert into public.business_invites (business_id) values (b);
    perform private.add_default_categories(b);
    perform private.import_legacy(b);
  end if;
end $$;
