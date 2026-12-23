import type { Entry, Kind } from './supabase';

// Dates are plain YYYY-MM-DD strings in the phone's own time zone, so an entry
// made just after midnight lands on the right day.
export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const today = () => iso(new Date());
/** Monday of the week containing the date. */
export const weekStart = (s: string) => addDays(s, -((parse(s).getDay() + 6) % 7));
export const monthStart = (s: string) => s.slice(0, 7) + '-01';
export const monthEnd = (s: string) => { const d = parse(monthStart(s)); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
export const addMonths = (s: string, n: number) => { const d = parse(monthStart(s)); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); };

const fmt = (s: string, o: Intl.DateTimeFormatOptions) => parse(s).toLocaleDateString('en-GB', o);
export const dayName = (s: string) => fmt(s, { weekday: 'short' });
export const longDay = (s: string) => s === today() ? 'Today' : s === addDays(today(), -1) ? 'Yesterday' : fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
export const monthName = (s: string) => fmt(s, { month: 'long', year: 'numeric' });
export const range = (a: string, b: string) =>
  a === b ? fmt(a, { day: 'numeric', month: 'short' })
  : a.slice(0, 7) === b.slice(0, 7) ? `${parse(a).getDate()}–${fmt(b, { day: 'numeric', month: 'short' })}`
  : `${fmt(a, { day: 'numeric', month: 'short' })} – ${fmt(b, { day: 'numeric', month: 'short' })}`;

/** The month cut into Monday–Sunday weeks, trimmed to the month so weeks add up to its total. */
export function weeksOfMonth(s: string) {
  const out: { from: string; to: string }[] = [];
  const end = monthEnd(s);
  for (let from = monthStart(s); from <= end;) {
    const sunday = addDays(weekStart(from), 6);
    const to = sunday < end ? sunday : end;
    out.push({ from, to });
    from = addDays(to, 1);
  }
  return out;
}

export const naira = (n: number) =>
  `${n < 0 ? '−' : ''}₦${Math.abs(n).toLocaleString('en-NG', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const compact = (n: number) =>
  n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}K` : String(n);
export const between = (e: Entry[], from: string, to: string) => e.filter((x) => x.entry_date >= from && x.entry_date <= to);
export const sum = (e: Entry[], kind?: Kind) => {
  // Add in kobo so that decimals never drift.
  const k = e.reduce((t, x) => (!kind || x.kind === kind ? t + Math.round(x.amount * 100) : t), 0);
  return k / 100;
};
export const parseAmount = (s: string) => {
  const clean = s.replace(/[₦,\s]/g, '');
  return /^\d+(\.\d{1,2})?$/.test(clean) && Number(clean) > 0 && Number(clean) < 1e12 ? Number(clean) : null;
};
export const message = (e: unknown) =>
  e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : 'Something went wrong';
export const KIND: Record<Kind, string> = { income: 'Income', expense: 'Expense', saving: 'Saved to bank' };
