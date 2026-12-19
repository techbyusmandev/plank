'use client';

import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '@/lib/api';

export default function CardDialog({ board, cardId, reload, notify, onClose }) {
  const ref = useRef(null);
  const card = board.lists.flatMap((l) => l.cards).find((c) => c.id === cardId);
  const [title, setTitle] = useState(card?.title ?? '');
  const [description, setDescription] = useState(card?.description ?? '');
  const [due, setDue] = useState(card?.due_date ?? '');
  const [listId, setListId] = useState(card?.list_id);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  if (!card) return null;

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/cards/${card.id}`, { method: 'PATCH', body: { title, description, due_date: due || null } });
      if (listId !== card.list_id) {
        const target = board.lists.find((l) => l.id === listId);
        await api(`/cards/${card.id}/move`, { method: 'POST', body: { listId, index: target.cards.length } });
      }
      await reload();
      ref.current.close();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm('Delete this card?')) return;
    try {
      await api(`/cards/${card.id}`, { method: 'DELETE' });
      await reload();
      ref.current.close();
    } catch (err) {
      notify(errorText(err));
    }
  }

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <form onSubmit={save} className="dialog-body form">
        <div className="dialog-head">
          <h2>Edit card</h2>
          <button type="button" className="icon-btn" onClick={() => ref.current.close()} aria-label="Close">&times;</button>
        </div>
        <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required /></label>
        <label>Description<textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} /></label>
        <div className="row-2">
          <label>Due date<input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
          <label>
            List
            <select value={listId} onChange={(e) => setListId(Number(e.target.value))}>
              {board.lists.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="btn" disabled={busy}>Save changes</button>
          <button type="button" className="link-btn danger" onClick={remove}>Delete card</button>
        </div>
      </form>
    </dialog>
  );
}
