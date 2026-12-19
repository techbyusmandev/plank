'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useUser } from '@/lib/useUser';
import TopBar from '@/components/TopBar';
import Board from '@/components/Board';
import ShareDialog from '@/components/ShareDialog';

export default function BoardPage() {
  const { id } = useParams();
  const router = useRouter();
  const user = useUser();
  const [board, setBoard] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    try {
      setBoard(await api(`/boards/${id}`));
    } catch (err) {
      if (err.status === 401) router.replace('/login');
      else setError(err.status === 404 ? 'We could not find that board.' : err.message);
    }
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  return (
    <>
      <TopBar user={user}>
        {board && (
          <>
            <a href="/boards" className="crumb">Boards</a>
            <span className="crumb-sep" aria-hidden="true">/</span>
            <h1 className="board-title">{board.name}</h1>
            <button className="btn small ghost" onClick={() => setSharing(true)}>
              Share, {board.members.length} {board.members.length === 1 ? 'person' : 'people'}
            </button>
          </>
        )}
      </TopBar>

      {error && (
        <main className="page">
          <p className="error">{error}</p>
          <p><a href="/boards">Back to your boards</a></p>
        </main>
      )}
      {board && <Board board={board} setBoard={setBoard} reload={load} notify={notify} />}
      {sharing && board && <ShareDialog board={board} me={user} reload={load} onClose={() => setSharing(false)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
