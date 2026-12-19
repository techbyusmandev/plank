'use client';

import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export default function TopBar({ user, children }) {
  const router = useRouter();

  async function signOut() {
    await api('/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  return (
    <header className="topbar">
      <a href="/boards" className="logo">Plank</a>
      <div className="topbar-middle">{children}</div>
      <div className="topbar-user">
        {user && <span>{user.name}</span>}
        <button className="link-btn" onClick={signOut}>Sign out</button>
      </div>
    </header>
  );
}
