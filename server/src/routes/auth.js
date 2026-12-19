import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Try again in a few minutes.' },
});

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(200);
const registerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(128),
});
const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password') });

function startSession(res, user) {
  const token = jwt.sign({ sub: user.id, email: user.email, name: user.name }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name });

router.post(
  '/register',
  limiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body;
    const hash = await bcrypt.hash(password, 12);
    try {
      const { rows } = await query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3) RETURNING id, name, email',
        [name, email, hash],
      );
      startSession(res, rows[0]);
      res.status(201).json(publicUser(rows[0]));
    } catch (err) {
      if (err.code === '23505') throw new HttpError(409, 'An account with that email already exists');
      throw err;
    }
  }),
);

router.post(
  '/login',
  limiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { rows } = await query('SELECT id, name, email, password_hash FROM users WHERE email = $1', [req.body.email]);
    const user = rows[0];
    const ok = user && (await bcrypt.compare(req.body.password, user.password_hash));
    if (!ok) throw new HttpError(401, 'Email or password is incorrect');
    startSession(res, user);
    res.json(publicUser(user));
  }),
);

router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.status(204).end();
});

router.get('/me', requireAuth, (req, res) => res.json(req.user));

export default router;
