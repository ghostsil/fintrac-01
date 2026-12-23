'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react';
import type { Business, Category, Entry, Kind, Member } from '@/lib/supabase';
import { KIND, addDays, addMonths, between, compact, dayName, longDay, monthEnd, monthName, monthStart, naira, parse, range, sum, today, weekStart, weeksOfMonth } from '@/lib/util';
import type { EntryDraft } from './Sheets';

export interface ViewProps {
  business: Business; entries: Entry[]; categories: Category[]; members: Member[];
  month: string; setMonth: (m: string) => void; onAdd: (d: EntryDraft) => void;
}
const color = (k: Kind) => `var(--${k})`;
const KINDS: Kind[] = ['income', 'expense', 'saving'];
const LABEL: Record<Kind, string> = { income: 'Income', expense: 'Expenses', saving: 'Saved' };

function Meter({ value, max, tone, label }: { value: number; max: number; tone: string; label: string }) {
  const pct = Math.min(100, (value / max) * 100);
  return <div className="meter" role="img" aria-label={`${label}: ${naira(value)} of ${naira(max)}`}><i style={{ width: `${pct}%`, background: tone }} /></div>;
}

function Totals({ entries }: { entries: Entry[] }) {
  const left = sum(entries, 'income') - sum(entries, 'expense') - sum(entries, 'saving');
  return (
    <div className="list">
      {KINDS.map((k) => <div className="row" style={{ padding: '.6rem 0' }} key={k}>
        <span className="row" style={{ gap: '.5rem' }}><i className="dot" style={{ background: color(k) }} />{LABEL[k]}</span>
        <b className="num">{naira(sum(entries, k))}</b></div>)}
      <div className="row" style={{ padding: '.6rem 0 0' }}><b>Left over</b>
        <b className="num" style={left < 0 ? { color: 'var(--bad)' } : undefined}>{naira(left)}</b></div>
    </div>
  );
}

export function MonthPicker({ month, setMonth }: Pick<ViewProps, 'month' | 'setMonth'>) {
  return (
    <div className="row">
      <button className="icon" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft /></button>
      <h1 className="h2" aria-live="polite">{monthName(month)}</h1>
      <button className="icon" aria-label="Next month" disabled={month >= monthStart(today())} onClick={() => setMonth(addMonths(month, 1))}><ChevronRight /></button>
    </div>
  );
}

export function Home({ business, entries, categories, onAdd, bank }: ViewProps & { bank: number | null }) {
  const now = today();
  const start = weekStart(now);
  const [picked, setPicked] = useState(now);
  const week = between(entries, start, addDays(start, 6));
  const month = between(entries, monthStart(now), monthEnd(now));
  const day = between(entries, now, now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const made = days.map((d) => sum(between(week, d, d), 'income'));
  const max = Math.max(...made, 1);
  const pick = days.includes(picked) ? picked : now;
  const pickedDay = between(week, pick, pick);
  const goal = business.weekly_savings_goal;
  const saved = sum(week, 'saving');
  const bills = categories.filter((c) => c.is_bill && !c.archived);

  return <>
    <h1 className="h1">{business.name}</h1>
    <section className="card">
      <p className="muted small">Made today</p>
      <p style={{ fontSize: '2.75rem', fontWeight: 700, lineHeight: 1.15, overflowWrap: 'anywhere' }}>{naira(sum(day, 'income'))}</p>
      <p className="muted">Spent today: {naira(sum(day, 'expense'))}</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '.5rem', marginTop: '1rem' }}>
        {KINDS.map((k) => <button className="btn small" style={{ padding: 0, gap: '.25rem' }} key={k} onClick={() => onAdd({ kind: k })}><Plus size={16} />{k === 'income' ? 'Income' : k === 'expense' ? 'Expense' : 'Savings'}</button>)}
      </div>
    </section>

    <section className="card stack">
      <div className="row"><h2 className="h2">This week</h2><span className="muted small">{range(start, addDays(start, 6))}</span></div>
      <Totals entries={week} />
      {goal ? <div className="stack" style={{ gap: '.4rem' }}>
        <Meter value={saved} max={goal} tone={color('saving')} label="Weekly savings" />
        <p className="small muted">{saved >= goal ? `Savings goal of ${naira(goal)} reached` : `${naira(goal - saved)} more to reach your ${naira(goal)} savings goal`}</p>
      </div> : null}
      <div>
        <p className="small" style={{ fontWeight: 600, marginBottom: '.5rem' }}>Income by day</p>
        <div className="bars">
          {days.map((d, i) => <button key={d} aria-pressed={pick === d} aria-label={`${longDay(d)}: made ${naira(made[i])}`}
            onClick={() => setPicked(d)} onMouseEnter={() => setPicked(d)} onFocus={() => setPicked(d)}>
            {made[i] > 0 && <span>{compact(made[i])}</span>}
            <i style={{ height: `${(made[i] / max) * 80}%`, opacity: pick === d ? 1 : 0.6 }} /></button>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', textAlign: 'center' }} className="small muted" aria-hidden>
          {days.map((d) => <span key={d} style={pick === d ? { color: 'var(--ink)', fontWeight: 700 } : undefined}>{dayName(d)}</span>)}</div>
        <p className="small" style={{ marginTop: '.5rem' }}>{longDay(pick)}: made {naira(sum(pickedDay, 'income'))}, spent {naira(sum(pickedDay, 'expense'))}, saved {naira(sum(pickedDay, 'saving'))}</p>
      </div>
    </section>

    <section className="card"><h2 className="h2">{monthName(now)}</h2><Totals entries={month} /></section>

    {bills.length > 0 && <section className="card"><h2 className="h2">Bills this month</h2><div className="list">
      {bills.map((c) => <div className="row" style={{ padding: '.6rem 0' }} key={c.id}><span>{c.name}</span>
        <b className="num">{naira(sum(month.filter((e) => e.category_id === c.id)))}</b></div>)}
    </div></section>}
    {bank !== null && <section className="card row"><span>Total saved to bank, all time</span><b className="num">{naira(bank)}</b></section>}
  </>;
}

export function History({ entries, categories, members, month, setMonth, onAdd }: ViewProps) {
  const [kind, setKind] = useState<Kind | null>(null);
  const [search, setSearch] = useState('');
  const cat = new Map(categories.map((c) => [c.id, c.name]));
  const who = new Map(members.map((m) => [m.user_id, m.display_name]));
  const title = (e: Entry) => e.note || (e.category_id && cat.get(e.category_id)) || KIND[e.kind];
  const q = search.trim().toLowerCase();
  const list = between(entries, month, monthEnd(month)).filter((e) => (!kind || e.kind === kind)
    && (!q || `${title(e)} ${cat.get(e.category_id ?? '') ?? ''} ${e.amount}`.toLowerCase().includes(q)));
  const days = [...new Set(list.map((e) => e.entry_date))];
  return <>
    <MonthPicker month={month} setMonth={setMonth} />
    <input className="input" type="search" aria-label="Search this month" placeholder="Search this month" value={search} onChange={(e) => setSearch(e.target.value)} />
    <div className="seg">
      <button aria-pressed={!kind} onClick={() => setKind(null)}>All</button>
      {KINDS.map((k) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{LABEL[k]}</button>)}
    </div>
    {days.length === 0 && <div className="card muted">{q || kind ? 'Nothing matches.' : 'No entries this month. Tap + to add one.'}</div>}
    {days.map((d) => {
      const rows = list.filter((e) => e.entry_date === d);
      return <section className="card" key={d} style={{ paddingBlock: '.75rem .25rem' }}>
        <div className="row small"><h2 style={{ fontWeight: 650 }}>{longDay(d)}</h2>
          <span className="muted">made {naira(sum(rows, 'income'))} · spent {naira(sum(rows, 'expense'))}</span></div>
        <div className="list">{rows.map((e) => <button className="item" key={e.id} onClick={() => onAdd({ entry: e })}>
          <i className="dot" style={{ background: color(e.kind) }} />
          <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', overflowWrap: 'anywhere' }}>{title(e)}</span>
            <span className="small muted">{[KIND[e.kind], e.note && cat.get(e.category_id ?? ''), members.length > 1 && who.get(e.created_by ?? '')].filter(Boolean).join(' · ')}</span></span>
          <b className="num">{e.kind === 'expense' ? '−' : ''}{naira(e.amount)}</b></button>)}</div>
      </section>;
    })}
  </>;
}

export function Bills({ entries, categories, month, setMonth, onAdd, onEdit }: ViewProps & { onEdit: (c: Category | null, bill: boolean) => void }) {
  const list = between(entries, month, monthEnd(month));
  const live = categories.filter((c) => !c.archived);
  const bills = live.filter((c) => c.is_bill);
  const spent = (c: Category) => sum(list.filter((e) => e.category_id === c.id));
  const current = month === monthStart(today());
  function status(c: Category, paid: number) {
    if (c.monthly_budget && paid > c.monthly_budget) return { text: `Over budget by ${naira(paid - c.monthly_budget)}`, bad: true };
    if (c.due_day && paid === 0 && current) {
      const due = Math.min(c.due_day, parse(monthEnd(month)).getDate());
      const gap = due - parse(today()).getDate();
      return gap < 0 ? { text: `Not paid. Was due on day ${due}`, bad: true } : { text: gap === 0 ? 'Due today' : `Due in ${gap} day${gap > 1 ? 's' : ''}`, bad: false };
    }
    if (c.monthly_budget) return { text: `${naira(c.monthly_budget - paid)} left of ${naira(c.monthly_budget)}`, bad: false };
    return null;
  }
  const card = (c: Category) => {
    const paid = spent(c); const s = status(c, paid);
    return <section className="card stack" style={{ gap: '.5rem' }} key={c.id}>
      <div className="row"><h2 className="h2">{c.name}</h2><b className="num">{naira(paid)}</b></div>
      {c.monthly_budget && <Meter value={paid} max={c.monthly_budget} tone={paid > c.monthly_budget ? 'var(--bad)' : color('expense')} label={c.name} />}
      <div className="row"><span className="small" style={{ color: s?.bad ? 'var(--bad)' : 'var(--muted)' }}>{s?.text ?? 'No budget set'}</span>
        <span className="row" style={{ gap: 0 }}><button className="icon" aria-label={`Edit ${c.name}`} onClick={() => onEdit(c, c.is_bill)}><Pencil size={17} /></button>
          <button className="icon" aria-label={`Record ${c.name} payment`} onClick={() => onAdd({ kind: 'expense', categoryId: c.id })}><Plus size={20} /></button></span></div>
    </section>;
  };
  return <>
    <MonthPicker month={month} setMonth={setMonth} />
    <div className="card row"><span>Total on bills</span><b className="num">{naira(bills.reduce((t, c) => t + spent(c), 0))}</b></div>
    {bills.map(card)}
    <button className="btn" onClick={() => onEdit(null, true)}><Plus size={18} />Add a bill</button>
    <h2 className="h2" style={{ marginTop: '.5rem' }}>Other spending</h2>
    {live.filter((c) => !c.is_bill).map(card)}
    <button className="btn" onClick={() => onEdit(null, false)}><Plus size={18} />Add a category</button>
  </>;
}

export function Report({ entries, categories, month, setMonth }: ViewProps) {
  const list = between(entries, month, monthEnd(month));
  const cats = categories.map((c) => ({ c, total: sum(list.filter((e) => e.category_id === c.id)) }))
    .filter((x) => x.total > 0).sort((a, b) => b.total - a.total);
  const spent = sum(list, 'expense');
  return <>
    <MonthPicker month={month} setMonth={setMonth} />
    <section className="card"><h2 className="h2">Month total</h2><Totals entries={list} /></section>
    <section className="card"><h2 className="h2">Week by week</h2>
      <table><thead><tr><th scope="col">Week</th><th scope="col">Income</th><th scope="col">Expenses</th><th scope="col">Saved</th></tr></thead>
        <tbody>{weeksOfMonth(month).map((w) => { const e = between(list, w.from, w.to);
          return <tr key={w.from}><td>{range(w.from, w.to)}</td>{KINDS.map((k) => <td className="num" key={k}>{naira(sum(e, k))}</td>)}</tr>; })}</tbody>
        <tfoot><tr><td>Total</td>{KINDS.map((k) => <td className="num" key={k}>{naira(sum(list, k))}</td>)}</tr></tfoot></table>
    </section>
    <section className="card stack"><h2 className="h2">Where the money went</h2>
      {cats.length === 0 && <p className="muted">No expenses this month.</p>}
      {cats.map(({ c, total }) => <div key={c.id} className="stack" style={{ gap: '.35rem' }}>
        <div className="row small"><span>{c.name} <span className="muted">{Math.round((total / spent) * 100)}%</span></span><b className="num">{naira(total)}</b></div>
        <div aria-hidden style={{ height: 10, width: `${(total / cats[0].total) * 100}%`, background: color('expense'), borderRadius: '0 4px 4px 0' }} /></div>)}
    </section>
  </>;
}
