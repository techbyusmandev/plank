import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { asyncHandler } from '../middleware/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { accessForList } from '../access.js';
import { cardCreateSchema } from './cards.js';

const router = Router();
router.use(requireAuth);

const ID = ':id(\\d{1,9})';
const listSchema = z.object({ title: z.string().trim().min(1, 'Enter a title').max(100) });

router.patch(
  `/${ID}`,
  validate(listSchema),
  asyncHandler(async (req, res) => {
    await accessForList(req.user.id, Number(req.params.id));
    const { rows } = await query('UPDATE lists SET title = $1 WHERE id = $2 RETURNING id, title, position', [req.body.title, req.params.id]);
    res.json(rows[0]);
  }),
);

router.delete(
  `/${ID}`,
  asyncHandler(async (req, res) => {
    await accessForList(req.user.id, Number(req.params.id));
    await query('DELETE FROM lists WHERE id = $1', [req.params.id]);
    res.status(204).end();
  }),
);

router.post(
  `/${ID}/cards`,
  validate(cardCreateSchema),
  asyncHandler(async (req, res) => {
    const listId = Number(req.params.id);
    await accessForList(req.user.id, listId);
    const { title, description, due_date } = req.body;
    const { rows } = await query(
      `INSERT INTO cards (list_id, title, description, due_date, position)
       VALUES ($1,$2,$3,$4, COALESCE((SELECT MAX(position) + 1 FROM cards WHERE list_id = $1), 0))
       RETURNING id, list_id, title, description, due_date, position`,
      [listId, title, description, due_date ?? null],
    );
    res.status(201).json(rows[0]);
  }),
);

export default router;
