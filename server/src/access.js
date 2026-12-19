// Authorization helpers. A user who is not a member of a board gets 404, not 403,
// so board ids cannot be probed.
import { query } from './db/pool.js';
import { HttpError } from './middleware/errors.js';

export async function requireMember(userId, boardId) {
  const { rows } = await query('SELECT role FROM board_members WHERE board_id = $1 AND user_id = $2', [boardId, userId]);
  if (!rows[0]) throw new HttpError(404, 'Board not found');
  return rows[0].role;
}

export async function requireOwner(userId, boardId) {
  const role = await requireMember(userId, boardId);
  if (role !== 'owner') throw new HttpError(403, 'Only the board owner can do this');
}

export async function accessForList(userId, listId) {
  const { rows } = await query(
    `SELECT l.board_id, bm.role FROM lists l
     JOIN board_members bm ON bm.board_id = l.board_id AND bm.user_id = $2
     WHERE l.id = $1`,
    [listId, userId],
  );
  if (!rows[0]) throw new HttpError(404, 'List not found');
  return rows[0];
}

export async function accessForCard(userId, cardId) {
  const { rows } = await query(
    `SELECT l.board_id, c.list_id, bm.role FROM cards c
     JOIN lists l ON l.id = c.list_id
     JOIN board_members bm ON bm.board_id = l.board_id AND bm.user_id = $2
     WHERE c.id = $1`,
    [cardId, userId],
  );
  if (!rows[0]) throw new HttpError(404, 'Card not found');
  return rows[0];
}
