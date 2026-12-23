-- Rows and policy are kept. To undo: grant select, insert, update, delete on public.missions to anon, authenticated;
revoke all on public.missions from anon, authenticated;
