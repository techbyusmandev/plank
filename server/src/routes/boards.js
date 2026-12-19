import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { requireMember, requireOwner } from '../access.js';

const router = Router();
router.use(requireAuth);

const ID = ':id(\\d{1,9})';
const boardSchema = z.object({ name: z.string().trim().min(1, 'Enter a name').max(100) });
const listSchema = z.object({ title: z.string().trim().min(1, 'Enter a title').max(100) });
const memberSchema = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email address') });

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT b.id, b.name, b.created_at, bm.role,
              (SELECT count(*) FROM cards c JOIN lists l ON l.id = c.list_id WHERE l.board_id = b.id)::int AS card_count,
              (SELECT count(*) FROM board_members m WHERE m.board_id = b.id)::int AS member_count
       FROM boards b
       JOIN board_members bm ON bm.board_id = b.id AND bm.user_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.id],
    );
    res.json(rows);
  }),
);

router.post(
  '/',
  validate(boardSchema),
  asyncHandler(async (req, res) => {
    const board = await withTransaction(async (c) => {
      const { rows: [b] } = await c.query('INSERT INTO boards (name, owner_id) VALUES ($1,$2) RETURNING id, name', [req.body.name, req.user.id]);
      await c.query(`INSERT INTO board_members (board_id, user_id, role) VALUES ($1,$2,'owner')`, [b.id, req.user.id]);
      await c.query(
        `INSERT INTO lists (board_id, title, position) VALUES ($1,'To do',0), ($1,'In progress',1), ($1,'Done',2)`,
        [b.id],
      );
      return b;
    });
    res.status(201).json(board);
  }),
);

// The whole board in one request: members, lists and cards
router.get(
  `/${ID}`,
  asyncHandler(async (req, res) => {
    const boardId = Number(req.params.id);
    const role = await requireMember(req.user.id, boardId);

    const [board, members, lists, cards] = await Promise.all([
      query('SELECT id, name FROM boards WHERE id = $1', [boardId]),
      query(
        `SELECT u.id, u.name, u.email, bm.role FROM board_members bm
         JOIN users u ON u.id = bm.user_id WHERE bm.board_id = $1 ORDER BY bm.role DESC, u.name`,
        [boardId],
      ),
      query('SELECT id, title, position FROM lists WHERE board_id = $1 ORDER BY position, id', [boardId]),
      query(
        `SELECT c.id, c.list_id, c.title, c.description, c.due_date, c.position
         FROM cards c JOIN lists l ON l.id = c.list_id
         WHERE l.board_id = $1 ORDER BY c.position, c.id`,
        [boardId],
      ),
    ]);

    const byList = new Map(lists.rows.map((l) => [l.id, { ...l, cards: [] }]));
    for (const card of cards.rows) byList.get(card.list_id)?.cards.push(card);

    res.json({ ...board.rows[0], role, members: members.rows, lists: [...byList.values()] });
  }),
);

router.patch(
  `/${ID}`,
  validate(boardSchema),
  asyncHandler(async (req, res) => {
    await requireOwner(req.user.id, Number(req.params.id));
    const { rows } = await query('UPDATE boards SET name = $1 WHERE id = $2 RETURNING id, name', [req.body.name, req.params.id]);
    res.json(rows[0]);
  }),
);

router.delete(
  `/${ID}`,
  asyncHandler(async (req, res) => {
    await requireOwner(req.user.id, Number(req.params.id));
    await query('DELETE FROM boards WHERE id = $1', [req.params.id]);
    res.status(204).end();
  }),
);

router.post(
  `/${ID}/members`,
  validate(memberSchema),
  asyncHandler(async (req, res) => {
    const boardId = Number(req.params.id);
    await requireOwner(req.user.id, boardId);
    const { rows } = await query('SELECT id, name, email FROM users WHERE email = $1', [req.body.email]);
    if (!rows[0]) throw new HttpError(404, 'No Plank account uses that email yet');
    const added = await query(
      `INSERT INTO board_members (board_id, user_id, role) VALUES ($1,$2,'member') ON CONFLICT DO NOTHING`,
      [boardId, rows[0].id],
    );
    if (!added.rowCount) throw new HttpError(409, 'That person is already on this board');
    res.status(201).json({ ...rows[0], role: 'member' });
  }),
);

router.delete(
  `/${ID}/members/:userId(\\d{1,9})`,
  asyncHandler(async (req, res) => {
    const boardId = Number(req.params.id);
    await requireOwner(req.user.id, boardId);
    if (Number(req.params.userId) === req.user.id) throw new HttpError(400, 'The owner cannot be removed');
    const { rowCount } = await query('DELETE FROM board_members WHERE board_id = $1 AND user_id = $2', [boardId, req.params.userId]);
    if (!rowCount) throw new HttpError(404, 'Member not found');
    res.status(204).end();
  }),
);

router.post(
  `/${ID}/lists`,
  validate(listSchema),
  asyncHandler(async (req, res) => {
    const boardId = Number(req.params.id);
    await requireMember(req.user.id, boardId);
    const { rows } = await query(
      `INSERT INTO lists (board_id, title, position)
       VALUES ($1, $2, COALESCE((SELECT MAX(position) + 1 FROM lists WHERE board_id = $1), 0))
       RETURNING id, title, position`,
      [boardId, req.body.title],
    );
    res.status(201).json({ ...rows[0], cards: [] });
  }),
);

export default router;
