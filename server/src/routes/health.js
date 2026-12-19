import { Router } from 'express';
import { query } from '../db/pool.js';

const router = Router();

router.get('/', async (req, res) => {
  const started = performance.now();
  try {
    await query('SELECT 1');
    res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()), dbLatencyMs: Math.round((performance.now() - started) * 10) / 10 });
  } catch {
    res.status(503).json({ status: 'degraded' });
  }
});

export default router;
