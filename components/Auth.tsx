'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { message } from '@/lib/util';

type Mode = 'in' | 'up' | 'forgot';

export function Auth() {
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const go = (m: Mode) => { setMode(m); setError(''); setNotice(''); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const redirectTo = window.location.origin;
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
        if (error) throw error;
        if (!data.session) setNotice('Check your email and tap the link to finish creating your account.');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        setNotice('If that email has an account, a reset link is on its way.');
      }
    } catch (err) { setError(message(err)); }
    setBusy(false);
  }

  return (
    <main className="shell" style={{ paddingTop: '12vh' }}>
      <div><h1 className="h1">EveryKobo</h1><p className="muted">Know what you make, spend and save.</p></div>
      <form className="card stack" onSubmit={submit}>
        <h2 className="h2">{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create your account' : 'Reset your password'}</h2>
        <label className="field">Email
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'forgot' && <label className="field">Password{mode === 'up' && ' (8 characters or more)'}
          <input className="input" type="password" required minLength={mode === 'up' ? 8 : undefined}
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>}
        {error && <p className="err" role="alert">{error}</p>}
        {notice && <p className="small" role="status">{notice}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}
        </button>
      </form>
      <div className="row">
        <button className="link" onClick={() => go(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Create an account' : 'Back to sign in'}</button>
        {mode === 'in' && <button className="link" onClick={() => go('forgot')}>Forgot password?</button>}
      </div>
    </main>
  );
}

export function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) setError(error.message); else onDone();
  }
  return (
    <main className="shell" style={{ paddingTop: '12vh' }}>
      <form className="card stack" onSubmit={submit}>
        <h1 className="h2">Choose a new password</h1>
        <label className="field">New password (8 characters or more)
          <input className="input" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn primary">Save password</button>
      </form>
    </main>
  );
}

export function Onboard({ onDone }: { onDone: () => void }) {
  const [join, setJoin] = useState(false);
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    const { error } = join
      ? await supabase.rpc('join_business', { invite_code: value, my_name: name })
      : await supabase.rpc('create_business', { business_name: value, my_name: name });
    setBusy(false);
    if (error) setError(error.message); else onDone();
  }
  return (
    <main className="shell" style={{ paddingTop: '8vh' }}>
      <h1 className="h1">Set up your business</h1>
      <div className="seg">
        <button aria-pressed={!join} onClick={() => { setJoin(false); setValue(''); setError(''); }}>Start new</button>
        <button aria-pressed={join} onClick={() => { setJoin(true); setValue(''); setError(''); }}>I have a code</button>
      </div>
      <form className="card stack" onSubmit={submit}>
        <label className="field">Your name
          <input className="input" required maxLength={40} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">{join ? 'Invite code' : 'Business name'}
          <input className="input" required maxLength={60} autoCapitalize={join ? 'characters' : 'words'} autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{join ? 'Join business' : 'Create business'}</button>
      </form>
      <button className="link" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </main>
  );
}
