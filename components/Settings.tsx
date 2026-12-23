'use client';
import { useEffect, useState } from 'react';
import { fetchEntries, supabase, type Business, type Category, type Member } from '@/lib/supabase';
import { KIND, message, parseAmount, today } from '@/lib/util';
import { Sheet } from './Sheets';

export function Settings({ business, members, categories, userId, onClose, onChanged }: {
  business: Business; members: Member[]; categories: Category[]; userId: string; onClose: () => void; onChanged: () => void;
}) {
  const owner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const [name, setName] = useState(business.name);
  const [goal, setGoal] = useState(business.weekly_savings_goal ? String(business.weekly_savings_goal) : '');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState('');

  useEffect(() => {
    if (owner) supabase.from('business_invites').select('code').eq('business_id', business.id).maybeSingle()
      .then(({ data }) => { if (data) setCode(data.code); });
  }, [owner, business.id]);

  async function act(fn: () => Promise<string>) {
    setMsg(''); setError('');
    try { setMsg(await fn()); } catch (e) { setError(message(e)); }
  }
  const save = () => act(async () => {
    const g = goal.trim() ? parseAmount(goal) : null;
    if (goal.trim() && g === null) throw new Error('Enter the goal as a number, for example 50,000');
    const { error } = await supabase.from('businesses').update({ name: name.trim(), weekly_savings_goal: g }).eq('id', business.id);
    if (error) throw error;
    onChanged(); return 'Saved';
  });
  const exportCsv = () => act(async () => {
    const cat = new Map(categories.map((c) => [c.id, c.name]));
    const who = new Map(members.map((m) => [m.user_id, m.display_name]));
    // A leading ' stops spreadsheets from running a note as a formula.
    const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const rows = (await fetchEntries(business.id)).map((e) =>
      [e.entry_date, KIND[e.kind], cell(cat.get(e.category_id ?? '') ?? ''), e.amount, cell(e.note), cell(who.get(e.created_by ?? '') ?? '')].join(','));
    const url = URL.createObjectURL(new Blob(['\ufeff' + ['Date,Type,Category,Amount,Note,Added by', ...rows].join('\n')], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `everykobo-${today()}.csv` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    return `Exported ${rows.length} entries`;
  });

  return (
    <Sheet title="Settings" onClose={onClose}>
      {owner && <form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label className="field">Business name<input className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Weekly savings goal, ₦ (optional)<input className="input" inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} /></label>
        <button className="btn primary">Save</button>
      </form>}
      <h3 className="h2">People</h3>
      <div className="list">{members.map((m) => <div className="row" style={{ minHeight: '3rem' }} key={m.user_id}>
        <span>{m.display_name} <span className="muted small">{m.role === 'owner' ? 'Owner' : 'Member'}</span></span>
        {owner && m.role === 'member' && <button className="link" onClick={() => removing !== m.user_id ? setRemoving(m.user_id) : act(async () => {
          const { error } = await supabase.from('business_members').delete().eq('business_id', business.id).eq('user_id', m.user_id);
          if (error) throw error;
          // Otherwise they could rejoin with the code they already know.
          const { data, error: e2 } = await supabase.rpc('reset_invite_code', { b: business.id });
          if (e2) throw e2;
          setCode(data); onChanged(); return `${m.display_name} removed`;
        })}>{removing === m.user_id ? 'Tap again to remove' : 'Remove'}</button>}</div>)}</div>
      {owner && code && <div className="card stack">
        <p className="small muted">To add someone, ask them to create an account, tap “I have a code” and enter:</p>
        <b style={{ fontSize: '1.2rem', letterSpacing: '.06em', overflowWrap: 'anywhere' }}>{code}</b>
        <div className="row"><button className="link" onClick={() => act(async () => { await navigator.clipboard.writeText(code); return 'Code copied'; })}>Copy code</button>
          <button className="link" onClick={() => act(async () => {
            const { data, error } = await supabase.rpc('reset_invite_code', { b: business.id });
            if (error) throw error; setCode(data); return 'New code ready. The old one no longer works';
          })}>Make a new code</button></div>
      </div>}
      {msg && <p role="status">{msg}</p>}{error && <p className="err" role="alert">{error}</p>}
      <button className="btn" onClick={exportCsv}>Export all entries (CSV)</button>
      <button className="btn" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </Sheet>
  );
}
