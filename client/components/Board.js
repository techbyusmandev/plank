'use client';

import { Fragment, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { applyMove, dueState, formatDue } from '@/lib/boardState';
import CardDialog from './CardDialog';

const ACCENTS = ['#0b6e6e', '#b8730a', '#5b50c9', '#2f7d32', '#b3463a'];

// Index among the list's cards, ignoring the one being dragged, based on pointer position
function indexFromPointer(e, listEl, draggedId) {
  const cards = [...listEl.querySelectorAll('[data-card-id]')].filter((el) => Number(el.dataset.cardId) !== draggedId);
  for (let i = 0; i < cards.length; i++) {
    const r = cards[i].getBoundingClientRect();
    if (e.clientY < r.top + r.height / 2) return i;
  }
  return cards.length;
}

export default function Board({ board, setBoard, reload, notify }) {
  const [drag, setDrag] = useState(null); // { cardId }
  const [over, setOver] = useState(null); // { listId, index }
  const [openCard, setOpenCard] = useState(null);
  const [newList, setNewList] = useState('');

  async function moveCard(cardId, toListId, index) {
    const previous = board;
    setBoard((b) => applyMove(b, cardId, toListId, index)); // optimistic
    try {
      await api(`/cards/${cardId}/move`, { method: 'POST', body: { listId: toListId, index } });
    } catch (err) {
      setBoard(previous);
      notify(`Could not move the card. ${errorText(err)}`);
    }
  }

  function onDragOver(e, listId) {
    if (!drag) return;
    e.preventDefault();
    const index = indexFromPointer(e, e.currentTarget, drag.cardId);
    if (!over || over.listId !== listId || over.index !== index) setOver({ listId, index });
  }

  function onDrop(e, listId) {
    if (!drag) return;
    e.preventDefault();
    const index = over?.listId === listId ? over.index : indexFromPointer(e, e.currentTarget, drag.cardId);
    const source = board.lists.find((l) => l.cards.some((c) => c.id === drag.cardId));
    const unchanged = source.id === listId && source.cards.findIndex((c) => c.id === drag.cardId) === index;
    if (!unchanged) moveCard(drag.cardId, listId, index);
    setDrag(null);
    setOver(null);
  }

  async function addList(e) {
    e.preventDefault();
    if (!newList.trim()) return;
    try {
      const list = await api(`/boards/${board.id}/lists`, { method: 'POST', body: { title: newList } });
      setBoard((b) => ({ ...b, lists: [...b.lists, list] }));
      setNewList('');
    } catch (err) {
      notify(errorText(err));
    }
  }

  const patchList = (listId, fn) => setBoard((b) => ({ ...b, lists: b.lists.map((l) => (l.id === listId ? fn(l) : l)) }));

  return (
    <div className="board-scroll">
      <div className="lists">
        {board.lists.map((list, li) => {
          const visibleCount = list.cards.filter((c) => c.id !== drag?.cardId).length;
          let seen = 0;
          return (
            <section key={list.id} className="list" style={{ '--accent': ACCENTS[li % ACCENTS.length] }} aria-label={list.title}>
              <ListHeader
                list={list}
                notify={notify}
                onRenamed={(title) => patchList(list.id, (l) => ({ ...l, title }))}
                onDeleted={() => setBoard((b) => ({ ...b, lists: b.lists.filter((l) => l.id !== list.id) }))}
              />

              <ul
                className="cards"
                onDragOver={(e) => onDragOver(e, list.id)}
                onDrop={(e) => onDrop(e, list.id)}
              >
                {list.cards.map((card) => {
                  const dragged = drag?.cardId === card.id;
                  const lineBefore = over?.listId === list.id && !dragged && over.index === seen;
                  if (!dragged) seen += 1;
                  const state = dueState(card.due_date);
                  return (
                    <Fragment key={card.id}>
                      {lineBefore && <li className="drop-line" aria-hidden="true" />}
                      <li
                        className={`card${dragged ? ' dragging' : ''}`}
                        data-card-id={card.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', String(card.id));
                          setDrag({ cardId: card.id });
                        }}
                        onDragEnd={() => { setDrag(null); setOver(null); }}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          className="card-face"
                          onClick={() => setOpenCard(card.id)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenCard(card.id); } }}
                        >
                          <span className="card-title">{card.title}</span>
                          {card.due_date && <span className={`due ${state}`}>{state === 'overdue' ? 'Overdue, ' : ''}{formatDue(card.due_date)}</span>}
                          {card.description && <span className="has-desc" title="Has a description">Notes</span>}
                        </div>
                      </li>
                    </Fragment>
                  );
                })}
                {over?.listId === list.id && over.index === visibleCount && <li className="drop-line" aria-hidden="true" />}
              </ul>

              <AddCard
                listId={list.id}
                notify={notify}
                onAdded={(card) => patchList(list.id, (l) => ({ ...l, cards: [...l.cards, card] }))}
              />
            </section>
          );
        })}

        <form className="list add-list" onSubmit={addList}>
          <label htmlFor="new-list" className="sr-only">New list title</label>
          <input id="new-list" value={newList} onChange={(e) => setNewList(e.target.value)} placeholder="Add another list" maxLength={100} />
          {newList.trim() && <button className="btn small">Add list</button>}
        </form>
      </div>

      {openCard && (
        <CardDialog key={openCard} board={board} cardId={openCard} reload={reload} notify={notify} onClose={() => setOpenCard(null)} />
      )}
    </div>
  );
}

function ListHeader({ list, onRenamed, onDeleted, notify }) {
  async function rename(e) {
    const title = e.target.value.trim();
    if (!title || title === list.title) {
      e.target.value = list.title;
      return;
    }
    try {
      await api(`/lists/${list.id}`, { method: 'PATCH', body: { title } });
      onRenamed(title);
    } catch (err) {
      e.target.value = list.title;
      notify(errorText(err));
    }
  }

  async function remove() {
    const n = list.cards.length;
    if (!confirm(`Delete "${list.title}"${n ? ` and its ${n} ${n === 1 ? 'card' : 'cards'}` : ''}?`)) return;
    try {
      await api(`/lists/${list.id}`, { method: 'DELETE' });
      onDeleted();
    } catch (err) {
      notify(errorText(err));
    }
  }

  return (
    <header className="list-head">
      <input
        key={list.title}
        className="list-title"
        defaultValue={list.title}
        aria-label={`List title, ${list.cards.length} cards`}
        maxLength={100}
        onBlur={rename}
        onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
      />
      <span className="count">{list.cards.length}</span>
      <button className="icon-btn" onClick={remove} aria-label={`Delete list ${list.title}`} title="Delete list">&times;</button>
    </header>
  );
}

function AddCard({ listId, onAdded, notify }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const t = title.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      onAdded(await api(`/lists/${listId}/cards`, { method: 'POST', body: { title: t } }));
      setTitle('');
    } catch (err) {
      notify(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open) return <button className="add-btn" onClick={() => setOpen(true)}>+ Add a card</button>;

  return (
    <form onSubmit={submit} className="add-form">
      <textarea
        autoFocus
        rows={2}
        value={title}
        placeholder="What needs doing?"
        aria-label="Card title"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) submit(e);
          if (e.key === 'Escape') { setOpen(false); setTitle(''); }
        }}
      />
      <div className="add-actions">
        <button className="btn small" disabled={busy}>Add card</button>
        <button type="button" className="link-btn" onClick={() => { setOpen(false); setTitle(''); }}>Cancel</button>
      </div>
    </form>
  );
}
