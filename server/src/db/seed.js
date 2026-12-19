import bcrypt from 'bcryptjs';
import { pool, withTransaction } from './pool.js';
import { migrate } from './migrate.js';

const EMAIL = 'demo@plank.dev';
const PASSWORD = 'demo1234';

try {
  await migrate();
  await withTransaction(async (c) => {
    const hash = await bcrypt.hash(PASSWORD, 12);
    const { rows: [user] } = await c.query(
      `INSERT INTO users (email, name, password_hash) VALUES ($1, 'Demo User', $2)
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash RETURNING id`,
      [EMAIL, hash],
    );
    const existing = await c.query('SELECT 1 FROM boards WHERE owner_id = $1', [user.id]);
    if (existing.rowCount) return;

    const { rows: [board] } = await c.query(
      `INSERT INTO boards (name, owner_id) VALUES ('Product launch', $1) RETURNING id`, [user.id]);
    await c.query(`INSERT INTO board_members (board_id, user_id, role) VALUES ($1, $2, 'owner')`, [board.id, user.id]);

    const data = {
      'To do': [
        ['Write release notes', 'Summarise the headline features and known issues.', '2026-12-28'],
        ['Record product demo', '', null],
        ['Prepare launch email', 'Draft, review with marketing, schedule for Tuesday.', '2027-01-04'],
      ],
      'In progress': [['Fix checkout bug on Safari', 'Payment button is unresponsive after address autofill.', '2026-12-22']],
      Done: [['Set up CI pipeline', '', null], ['Design landing page', '', null]],
    };
    let listPos = 0;
    for (const [title, cards] of Object.entries(data)) {
      const { rows: [list] } = await c.query(
        'INSERT INTO lists (board_id, title, position) VALUES ($1,$2,$3) RETURNING id', [board.id, title, listPos++]);
      let pos = 0;
      for (const [t, d, due] of cards) {
        await c.query('INSERT INTO cards (list_id, title, description, due_date, position) VALUES ($1,$2,$3,$4,$5)',
          [list.id, t, d, due, pos++]);
      }
    }
  });
  console.log(`Seed complete. Sign in with ${EMAIL} / ${PASSWORD}`);
} finally {
  await pool.end();
}
