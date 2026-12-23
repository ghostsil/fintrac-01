-- Rows are kept as a backup; only access through the public API is removed.
revoke all on public.ledger_entries from anon, authenticated;
alter table public.ledger_entries enable row level security;
select private.import_legacy((select b.id from public.businesses b
  where exists (select 1 from public.entries e where e.business_id = b.id and e.legacy_id is not null)));
