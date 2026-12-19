import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { accessForCard } from '../access.js';

const router = Router();
router.use(requireAuth);

const ID = ':id(\\d{1,9})';

const dueDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((v) => new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), 'That date does not exist')
  .nullable()
  .optional();

export const cardCreateSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(200),
  description: z.string().max(5000).default(''),
  due_date: dueDate,
});
const cardUpdateSchema = cardCreateSchema.partial();
const UPDATABLE = ['title', 'description', 'due_date'];

const moveSchema = z.object({
  listId: z.number().int().positive(),
  index: z.number().int().min(0),
});

router.patch(
  `/${ID}`,
  validate(cardUpdateSchema),
  asyncHandler(async (req, res) => {
    await accessForCard(req.user.id, Number(req.params.id));
    const keys = UPDATABLE.filter((k) => k in req.body);
    if (!keys.length) throw new HttpError(400, 'Nothing to update');
    // Column names come from the whitelist above; values are always parameterised
    const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
    const { rows } = await query(
      `UPDATE cards SET ${sets}, updated_at = now() WHERE id = $${keys.length + 1}
       RETURNING id, list_id, title, description, due_date, position`,
      [...keys.map((k) => req.body[k]), req.params.id],
    );
    res.json(rows[0]);
  }),
);

router.delete(
  `/${ID}`,
  asyncHandler(async (req, res) => {
    await accessForCard(req.user.id, Number(req.params.id));
    await query('DELETE FROM cards WHERE id = $1', [req.params.id]);
    res.status(204).end();
  }),
);

async function renumber(client, listId, orderedIds) {
  if (!orderedIds.length) return;
  await client.query(
    `UPDATE cards SET list_id = $1, position = v.pos, updated_at = now()
     FROM unnest($2::int[], $3::int[]) AS v(id, pos) WHERE cards.id = v.id`,
    [listId, orderedIds, orderedIds.map((_, i) => i)],
  );
}

// Move a card to any list on the same board at a given index, in one transaction.
router.post(
  `/${ID}/move`,
  validate(moveSchema),
  asyncHandler(async (req, res) => {
    const cardId = Number(req.params.id);
    const { listId: targetId, index } = req.body;
    const { board_id, list_id: sourceId } = await accessForCard(req.user.id, cardId);

    await withTransaction(async (c) => {
      // Lock both lists (in id order, to avoid deadlocks) so concurrent moves serialise
      const { rows: locked } = await c.query(
        'SELECT id, board_id FROM lists WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE',
        [[sourceId, targetId]],
      );
      const target = locked.find((l) => l.id === targetId);
      if (!target || target.board_id !== board_id) throw new HttpError(400, 'Cards can only move within their board');

      const { rows: targetCards } = await c.query(
        'SELECT id FROM cards WHERE list_id = $1 AND id <> $2 ORDER BY position, id',
        [targetId, cardId],
      );
      const order = targetCards.map((r) => r.id);
      order.splice(Math.min(index, order.length), 0, cardId);
      await renumber(c, targetId, order);

      if (sourceId !== targetId) {
        const { rows: sourceCards } = await c.query('SELECT id FROM cards WHERE list_id = $1 ORDER BY position, id', [sourceId]);
        await renumber(c, sourceId, sourceCards.map((r) => r.id));
      }
    });

    res.status(204).end();
  }),
);

export default router;
