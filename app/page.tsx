'use client';
import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, House, Plus, Receipt, Settings as Gear, List } from 'lucide-react';
import { fetchEntries, supabase, type Business, type Category, type Entry, type Member } from '@/lib/supabase';
import { addDays, message, monthEnd, monthStart, today, weekStart } from '@/lib/util';
import { Auth, NewPassword, Onboard } from '@/components/Auth';
import { CategorySheet, EntrySheet, type EntryDraft } from '@/components/Sheets';
import { Settings } from '@/components/Settings';
import { Bills, History, Home, Report } from '@/components/Views';

type Tab = 'home' | 'history' | 'bills' | 'report';

export default function Page() {
  // undefined while the saved sign-in is being read
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (userId === undefined) return <main className="shell muted">Loading…</main>;
  if (recovering && userId) return <NewPassword onDone={() => setRecovering(false)} />;
  return userId ? <Tracker key={userId} userId={userId} /> : <Auth />;
}

interface Data { business: Business; members: Member[]; categories: Category[]; entries: Entry[]; bank: number; month: string }

async function load(month: string): Promise<Data | null> {
  const { data: b, error } = await supabase.from('businesses').select('id,name,weekly_savings_goal').order('created_at').limit(1).maybeSingle();
  if (error) throw error;
  if (!b) return null;
  // The current week can start in the month before.
  const from = [month, weekStart(month)].sort()[0];
  const to = addDays(weekStart(monthEnd(month)), 6);
  const [m, c, t, entries] = await Promise.all([
    supabase.from('business_members').select('user_id,display_name,role').eq('business_id', b.id).order('joined_at'),
    supabase.from('categories').select('id,name,is_bill,monthly_budget,due_day,archived').eq('business_id', b.id).order('created_at').order('name'),
    supabase.rpc('business_totals', { b: b.id }),
    fetchEntries(b.id, from, to),
  ]);
  for (const r of [m, c, t]) if (r.error) throw r.error;
  const totals = (t.data ?? []) as { kind: string; total: number }[];
  return { business: b, members: m.data as Member[], categories: c.data as Category[], entries, month,
    bank: totals.find((x) => x.kind === 'saving')?.total ?? 0 };
}

function Tracker({ userId }: { userId: string }) {
  const [tab, setTab] = useState<Tab>('home');
  const [month, setMonth] = useState(() => monthStart(today()));
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const [editing, setEditing] = useState<{ c: Category | null; bill: boolean } | null>(null);
  const [settings, setSettings] = useState(false);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let live = true;
    load(month).then((d) => { if (live) { setData(d); setError(''); } })
      .catch((e) => { if (live) setError(`Could not load your records. ${message(e)}`); });
    return () => { live = false; };
  }, [month, version]);

  // Pick up the other person's entries when the app is reopened.
  useEffect(() => {
    const f = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [refresh]);

  const banner = error && <div className="card stack" role="alert"><p className="err">{error}</p><button className="btn" onClick={refresh}>Try again</button></div>;
  if (data === undefined) return <main className="shell">{banner || <p className="muted">Loading…</p>}</main>;
  if (data === null) return <Onboard onDone={refresh} />;

  const { business, members, categories, entries } = data;
  const go = (t: Tab) => { if (t === 'home') setMonth(monthStart(today())); setTab(t); window.scrollTo(0, 0); };
  const props = { business, members, categories, entries, month, setMonth, onAdd: setDraft };
  const nav = (t: Tab, label: string, Icon: typeof House) =>
    <button aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}><Icon size={21} />{label}</button>;

  return <>
    <main className="shell">
      <div className="row" style={{ marginBottom: '-.75rem' }}><b className="muted small">EveryKobo</b>
        <button className="icon" aria-label="Settings" onClick={() => setSettings(true)}><Gear size={20} /></button></div>
      {banner}
      {/* Never show one month's figures under another month's name */}
      {data.month !== month ? !error && <p className="muted">Loading…</p>
        : tab === 'home' ? <Home {...props} bank={data.bank} />
        : tab === 'history' ? <History {...props} />
        : tab === 'bills' ? <Bills {...props} onEdit={(c, bill) => setEditing({ c, bill })} />
        : <Report {...props} />}
    </main>
    <nav className="tabs" aria-label="Main"><div>
      {nav('home', 'Home', House)}{nav('history', 'History', List)}
      <button className="add" aria-label="Add entry" onClick={() => setDraft({})}><span><Plus size={26} /></span></button>
      {nav('bills', 'Bills', Receipt)}{nav('report', 'Month', CalendarDays)}
    </div></nav>
    {draft && <EntrySheet draft={draft} businessId={business.id} categories={categories} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); refresh(); }} />}
    {editing && <CategorySheet category={editing.c ?? undefined} isBill={editing.bill} businessId={business.id} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
    {settings && <Settings business={business} members={members} categories={categories} userId={userId} onClose={() => setSettings(false)} onChanged={refresh} />}
  </>;
}
