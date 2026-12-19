'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { useUser } from '@/lib/useUser';
import TopBar from '@/components/TopBar';

export default function BoardsPage() {
  const router = useRouter();
  const user = useUser();
  const [boards, setBoards] = useState(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api('/boards').then(setBoards).catch((err) => (err.status === 401 ? router.replace('/login') : setError(err.message)));
  }, [router]);

  async function create(e) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const board = await api('/boards', { method: 'POST', body: { name } });
      router.push(`/boards/${board.id}`);
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function remove(board) {
    if (!confirm(`Delete "${board.name}" and all its cards? This cannot be undone.`)) return;
    await api(`/boards/${board.id}`, { method: 'DELETE' });
    setBoards((list) => list.filter((b) => b.id !== board.id));
  }

  return (
    <>
      <TopBar user={user} />
      <main className="page">
        <h1>Your boards</h1>
        {error && <p className="error" role="alert">{error}</p>}

        <div className="board-grid">
          {boards?.map((b) => (
            <div key={b.id} className="board-tile">
              <a href={`/boards/${b.id}`} className="board-tile-link">
                <h2>{b.name}</h2>
                <p>{b.card_count} {b.card_count === 1 ? 'card' : 'cards'}, {b.member_count} {b.member_count === 1 ? 'person' : 'people'}</p>
              </a>
              {b.role === 'owner' ? (
                <button className="link-btn danger" onClick={() => remove(b)}>Delete</button>
              ) : (
                <span className="tag">Shared with you</span>
              )}
            </div>
          ))}

          <form onSubmit={create} className="board-tile new">
            <label htmlFor="new-board">New board</label>
            <input id="new-board" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name your board" maxLength={100} />
            <button className="btn small" disabled={!name.trim()}>Create board</button>
          </form>
        </div>

        {boards && !boards.length && <p className="notice">You have no boards yet. Create your first one to get started.</p>}
      </main>
    </>
  );
}
