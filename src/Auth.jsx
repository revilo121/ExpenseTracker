import { useState } from 'react';
import { supabase } from './supabase.js';

export default function Auth() {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', err: false });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg({ text: '', err: false });
    const creds = { email: email.trim(), password };
    const { data, error } =
      mode === 'signin' ? await supabase.auth.signInWithPassword(creds) : await supabase.auth.signUp(creds);
    setBusy(false);
    if (error) return setMsg({ text: error.message, err: true });
    if (mode === 'signup' && !data.session) {
      setMsg({ text: 'Check your email and tap the link to confirm, then sign in here.', err: false });
      setMode('signin');
    }
  }

  return (
    <>
      <header className="band top">
        <div className="wrap">
          <h1 className="title">Monthly Expenses</h1>
          <p className="sub">Keep track of what you spend each month.</p>
        </div>
      </header>
      <main className="band">
        <div className="wrap">
          <form className="card narrow" onSubmit={submit}>
            <h2>{mode === 'signin' ? 'Sign in' : 'Create your account'}</h2>
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button className="primary" disabled={busy}>
              {busy ? 'One moment…' : mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>
            <div className={'msg' + (msg.err ? ' err' : '')} role="status">{msg.text}</div>
            <button type="button" className="link" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
              {mode === 'signin' ? 'New here? Create an account' : 'Already have an account? Sign in'}
            </button>
          </form>
        </div>
      </main>
    </>
  );
}
