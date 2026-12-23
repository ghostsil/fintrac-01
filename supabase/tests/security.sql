\set ON_ERROR_STOP 1
create role anon; create role authenticated; create role service_role;
create schema auth; grant usage on schema auth, public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
create table public.ledger_entries(id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), description text not null default '', amount numeric not null, type text, category text default 'MISC');
insert into ledger_entries(created_at,description,amount,type,category) values
 ('2026-04-21 23:30+00','NEPA',10000,'EXPENSE','NEPA'),('2026-05-01','x',25000,'EXPENSE','DATA: AIRTEL'),
 ('2026-05-02','sales',40000,'INCOME','REVENUE'),('2026-05-03','BANK',100000,'BANK','BANK'),('2026-05-04','m',36000,'EXPENSE','MISC: INVENTORY');
insert into auth.users select ('00000000-0000-0000-0000-00000000000'||i)::uuid from generate_series(1,3) i;
\ir ../migrations/20261223000000_business_tracker.sql
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAIL %',m; end if; raise notice 'ok %',m; end $$;
create function pg_temp.denied(q text, m text) returns void language plpgsql as $$ begin begin execute q; exception when others then raise notice 'ok % (%)',m,sqlerrm; return; end; raise exception 'FAIL % allowed',m; end $$;
select code as c0, business_id as b from business_invites \gset
select pg_temp.ok((select count(*)=5 and sum(amount)=211000 from entries),'import keeps count and sum');
select pg_temp.ok((select entry_date='2026-04-22' from entries where amount=10000),'dates use Lagos time');
select pg_temp.ok(private.import_legacy(:'b')=0,'re-import adds no duplicates');
set role authenticated; set t.uid='00000000-0000-0000-0000-000000000001';
select pg_temp.ok((select count(*)=0 from entries),'unclaimed records invisible');
select join_business(:'c0','Me');
select pg_temp.ok((select role='owner' from business_members),'first join is owner');
select code as c1 from business_invites \gset
select pg_temp.ok(:'c0'<>:'c1','claim code is single use');
select pg_temp.ok((select sum(total)=211000 from business_totals(:'b')),'totals');
set t.uid='00000000-0000-0000-0000-000000000003';
select pg_temp.denied(format('select join_business(%L,%L)',:'c0','X'),'old code');
select pg_temp.ok((select count(*)=0 from entries) and (select count(*)=0 from businesses) and (select count(*)=0 from business_invites) and (select count(*)=0 from business_members) and (select count(*)=0 from categories),'stranger reads nothing');
select pg_temp.denied(format('insert into entries(business_id,kind,amount,entry_date) values(%L,%L,5,now())',:'b','income'),'stranger insert');
select pg_temp.denied(format('insert into business_members values(%L,%L,%L,%L)',:'b','00000000-0000-0000-0000-000000000003','X','owner'),'self-add member');
select pg_temp.denied(format('select private.import_legacy(%L)',:'b'),'call import');
select pg_temp.denied(format('select reset_invite_code(%L)',:'b'),'stranger reset code');
delete from entries; update entries set amount=1;
select create_business('Other','Z') as b3 \gset
select id as cat3 from categories limit 1 \gset
set t.uid='00000000-0000-0000-0000-000000000002';
select join_business(lower(:'c1'),'Bro');
select pg_temp.ok((select count(*)=5 from entries),'brother sees all, stranger deleted none');
select pg_temp.ok((select role='member' from business_members where user_id=auth.uid()),'brother is member');
insert into entries(business_id,kind,amount,entry_date) values(:'b','income',500,'2026-12-01');
select pg_temp.ok((select created_by=auth.uid() from entries where amount=500),'author recorded');
select pg_temp.denied(format('insert into entries(business_id,kind,amount,entry_date,category_id) values(%L,%L,5,now(),%L)',:'b','expense',:'cat3'),'other business category');
select pg_temp.denied('update business_members set role=''owner''','member self-promotes');
select pg_temp.denied(format('update entries set business_id=%L',:'b3'),'move entries');
select pg_temp.ok((select count(*)=0 from business_invites),'member cannot read code');
update businesses set name='hack'; delete from business_members;
set t.uid='00000000-0000-0000-0000-000000000001';
select pg_temp.ok((select name='My business' from businesses) and (select count(*)=2 from business_members),'member cannot rename or remove');
delete from business_members;
select pg_temp.ok((select count(*)=1 from business_members),'owner removes brother, not self');
reset role; set role anon; set t.uid='';
select pg_temp.denied('select * from entries','anon read');
select pg_temp.denied('select create_business(''a'',''b'')','anon create');
select pg_temp.ok(ping(),'anon ping');
reset role;
select pg_temp.ok((select count(*)=5 from ledger_entries),'original ledger untouched');
