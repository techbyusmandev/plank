'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errorText } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function authenticate(path, body) {
    setBusy(true);
    setError('');
    try {
      await api(path, { method: 'POST', body });
      router.push('/boards');
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const submit = (e) => {
    e.preventDefault();
    authenticate(mode === 'login' ? '/auth/login' : '/auth/register', Object.fromEntries(new FormData(e.currentTarget)));
  };

  return (
    <main className="auth">
      <section className="auth-intro">
        <h1>Plank</h1>
        <p>Boards for work that moves. Make lists, drag cards between them, and share a board with your team.</p>
        <ul className="auth-points">
          <li>Drag and drop cards, with order saved instantly</li>
          <li>Due dates that flag what is overdue</li>
          <li>Invite teammates by email</li>
        </ul>
      </section>

      <section className="auth-card">
        <h2>{mode === 'login' ? 'Sign in' : 'Create your account'}</h2>
        <form onSubmit={submit} className="form" key={mode}>
          {mode === 'register' && (
            <label>Name<input name="name" autoComplete="name" required /></label>
          )}
          <label>Email<input name="email" type="email" autoComplete="email" required /></label>
          <label>
            Password
            <input name="password" type="password" minLength={mode === 'register' ? 8 : undefined}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
            {mode === 'register' && <small>At least 8 characters</small>}
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
        </form>

        <p className="auth-switch">
          {mode === 'login' ? 'New to Plank?' : 'Already have an account?'}{' '}
          <button className="link-btn" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
            {mode === 'login' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
        {mode === 'login' && (
          <p className="auth-switch">
            Just looking?{' '}
            <button className="link-btn" disabled={busy} onClick={() => authenticate('/auth/login', { email: 'demo@plank.dev', password: 'demo1234' })}>
              Open the demo account
            </button>
          </p>
        )}
      </section>
    </main>
  );
}
