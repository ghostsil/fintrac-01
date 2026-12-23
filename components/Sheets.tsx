'use client';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { supabase, type Category, type Entry, type Kind } from '@/lib/supabase';
import { message, parseAmount, today } from '@/lib/util';

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="stack">
        <div className="row"><h2 className="h2">{title}</h2>
          <button className="icon" aria-label="Close" onClick={onClose}><X size={20} /></button></div>
        {children}
      </div>
    </dialog>
  );
}

export interface EntryDraft { entry?: Entry; kind?: Kind; categoryId?: string }

export function EntrySheet({ draft, businessId, categories, onClose, onSaved }: {
  draft: EntryDraft; businessId: string; categories: Category[]; onClose: () => void; onSaved: () => void;
}) {
  const old = draft.entry;
  const [kind, setKind] = useState<Kind>(old?.kind ?? draft.kind ?? 'income');
  const [amount, setAmount] = useState(old ? String(old.amount) : '');
  const [cat, setCat] = useState(old?.category_id ?? draft.categoryId ?? null);
  const [note, setNote] = useState(old?.note ?? '');
  const [date, setDate] = useState(old?.entry_date ?? today());
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const shown = categories.filter((c) => !c.archived || c.id === old?.category_id);

  async function run(action: PromiseLike<{ error: unknown }>) {
    setBusy(true); setError('');
    try {
      const { error } = await action;
      if (error) throw error;
      onSaved();
    } catch (e) { setError(`Not saved. ${message(e)}`); setBusy(false); }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseAmount(amount);
    if (n === null) return setError('Enter an amount, for example 15,000');
    if (kind === 'expense' && !cat) return setError('Choose what the money was spent on');
    const row = { kind, amount: n, category_id: kind === 'expense' ? cat : null, note: note.trim(), entry_date: date };
    run(old ? supabase.from('entries').update(row).eq('id', old.id)
      : supabase.from('entries').insert({ ...row, business_id: businessId }));
  }

  return (
    <Sheet title={old ? 'Edit entry' : 'Add entry'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="seg">
          {(['income', 'expense', 'saving'] as const).map((k) =>
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'income' ? 'Income' : k === 'expense' ? 'Expense' : 'Savings'}</button>)}
        </div>
        <label className="field">Amount (₦)
          <input className="input" style={{ fontSize: '1.5rem', fontWeight: 650, height: '3.75rem' }} inputMode="decimal"
            autoFocus={!old} autoComplete="off" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        {kind === 'expense' && <div className="field"><span>Spent on</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem' }}>
            {shown.map((c) => <button type="button" className="chip" key={c.id} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</button>)}
          </div></div>}
        <label className="field">Note (optional)
          <input className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <label className="field">Date
          <input className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        {old && <button type="button" className="btn danger" disabled={busy}
          onClick={() => confirm ? run(supabase.from('entries').delete().eq('id', old.id)) : setConfirm(true)}>
          {confirm ? 'Tap again to delete for good' : 'Delete entry'}</button>}
      </form>
    </Sheet>
  );
}

export function CategorySheet({ category, businessId, isBill, onClose, onSaved }: {
  category?: Category; businessId: string; isBill: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [name, setName] = useState(category?.name ?? '');
  const [bill, setBill] = useState(category?.is_bill ?? isBill);
  const [budget, setBudget] = useState(category?.monthly_budget ? String(category.monthly_budget) : '');
  const [due, setDue] = useState(category?.due_day ? String(category.due_day) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(archived: boolean) {
    const b = budget.trim() ? parseAmount(budget) : null;
    if (budget.trim() && b === null) return setError('Enter the budget as a number, for example 30,000');
    const d = due.trim() ? Number(due) : null;
    if (d !== null && !(Number.isInteger(d) && d >= 1 && d <= 31)) return setError('Due day must be from 1 to 31');
    setBusy(true); setError('');
    const row = { name: name.trim(), is_bill: bill, monthly_budget: b, due_day: bill ? d : null };
    const { error } = category
      ? await supabase.from('categories').update({ ...row, archived }).eq('id', category.id)
      : await supabase.from('categories').insert({ ...row, business_id: businessId });
    setBusy(false);
    if (error) setError(error.code === '23505' ? 'You already have one with that name' : error.message);
    else onSaved();
  }
  return (
    <Sheet title={category ? `Edit ${category.name}` : bill ? 'Add a bill' : 'Add a category'} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save(false); }}>
        <label className="field">Name<input className="input" required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Monthly budget, ₦ (optional)
          <input className="input" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} /></label>
        <label className="row" style={{ minHeight: '2.75rem' }}><span>Recurring bill</span>
          <input type="checkbox" style={{ width: 22, height: 22 }} checked={bill} onChange={(e) => setBill(e.target.checked)} /></label>
        {bill && <label className="field">Day of the month it is due (optional)
          <input className="input" inputMode="numeric" value={due} onChange={(e) => setDue(e.target.value)} /></label>}
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>Save</button>
        {category && <button type="button" className="btn danger" disabled={busy} onClick={() => save(true)}>Hide (keeps past entries)</button>}
      </form>
    </Sheet>
  );
}
