'use client';

import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '@/lib/api';

export default function ShareDialog({ board, me, reload, onClose }) {
  const ref = useRef(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const isOwner = board.role === 'owner';

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function invite(e) {
    e.preventDefault();
    setError('');
    try {
      await api(`/boards/${board.id}/members`, { method: 'POST', body: { email } });
      setEmail('');
      await reload();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function remove(member) {
    try {
      await api(`/boards/${board.id}/members/${member.id}`, { method: 'DELETE' });
      await reload();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <div className="dialog-body form">
        <div className="dialog-head">
          <h2>Share this board</h2>
          <button type="button" className="icon-btn" onClick={() => ref.current.close()} aria-label="Close">&times;</button>
        </div>

        <ul className="members">
          {board.members.map((m) => (
            <li key={m.id}>
              <div>
                <strong>{m.name}{m.id === me?.id ? ' (you)' : ''}</strong>
                <small>{m.email}</small>
              </div>
              {m.role === 'owner' ? <span className="tag">Owner</span> : isOwner && (
                <button className="link-btn danger" onClick={() => remove(m)}>Remove</button>
              )}
            </li>
          ))}
        </ul>

        {isOwner ? (
          <form onSubmit={invite} className="invite">
            <label>
              Invite by email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@example.com" required />
            </label>
            <button className="btn small">Invite</button>
          </form>
        ) : (
          <p className="notice">Only the board owner can invite or remove people.</p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <small>People need a Plank account first. Everyone on a board can edit its lists and cards.</small>
      </div>
    </dialog>
  );
}
