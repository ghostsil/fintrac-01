import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

// Must run each time: a cached response would never reach the database.
export const dynamic = 'force-dynamic';

export async function GET() {
  const { error } = await supabase.rpc('ping');
  if (error) {
    console.error('Ping failed:', error.message);
    return NextResponse.json({ success: false }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
