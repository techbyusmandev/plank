// Pure helpers, kept separate from components so they are easy to test.
export function applyMove(board, cardId, toListId, index) {
  let moving = null;
  const lists = board.lists.map((l) => {
    const found = l.cards.find((c) => c.id === cardId);
    if (found) moving = found;
    return { ...l, cards: l.cards.filter((c) => c.id !== cardId) };
  });
  if (!moving) return board;
  return {
    ...board,
    lists: lists.map((l) =>
      l.id !== toListId
        ? l
        : { ...l, cards: [...l.cards.slice(0, index), { ...moving, list_id: toListId }, ...l.cards.slice(index)] },
    ),
  };
}

const parse = (due) => {
  const [y, m, d] = due.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function dueState(due) {
  if (!due) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((parse(due) - today) / 86400000);
  return diff < 0 ? 'overdue' : diff <= 2 ? 'soon' : 'later';
}

export const formatDue = (due) => parse(due).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
