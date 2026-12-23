import { createClient } from '@supabase/supabase-js';

// Placeholders let the build prerender without credentials; real values come from the environment.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:54321',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'missing-key',
);

export type Kind = 'income' | 'expense' | 'saving';
export interface Entry {
  id: string; kind: Kind; amount: number; category_id: string | null;
  note: string; entry_date: string; created_by: string | null; created_at: string;
}
export interface Category {
  id: string; name: string; is_bill: boolean; monthly_budget: number | null;
  due_day: number | null; archived: boolean;
}
export interface Business { id: string; name: string; weekly_savings_goal: number | null }
export interface Member { user_id: string; display_name: string; role: 'owner' | 'member' }

const PAGE = 1000; // Supabase returns at most this many rows per request.

export async function fetchEntries(businessId: string, from?: string, to?: string): Promise<Entry[]> {
  const all: Entry[] = [];
  for (let start = 0; ; start += PAGE) {
    let q = supabase.from('entries')
      .select('id,kind,amount,category_id,note,entry_date,created_by,created_at')
      .eq('business_id', businessId);
    if (from) q = q.gte('entry_date', from);
    if (to) q = q.lte('entry_date', to);
    const { data, error } = await q
      .order('entry_date', { ascending: false }).order('created_at', { ascending: false }).order('id')
      .range(start, start + PAGE - 1);
    if (error) throw error;
    all.push(...(data as Entry[]));
    if (data.length < PAGE) return all;
  }
}
