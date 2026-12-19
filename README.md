# Plank

A full-stack Kanban app. Create boards, add lists and cards, drag cards between lists, set due dates, and share a board with teammates by email.

**Stack:** Next.js 15 (App Router) · Node.js + Express · PostgreSQL 16

## Features

- Accounts with registration and sign-in (bcrypt hashes, JWT in an httpOnly cookie)
- Boards, lists and cards with full create, edit and delete
- Drag and drop with optimistic updates and rollback if the server rejects a move (plus a keyboard-friendly "List" selector in the card dialog)
- Due dates with "soon" and "overdue" highlighting
- Board sharing: the owner invites registered users by email; members can edit cards, only the owner can delete the board or manage people
- Seeded demo account so you can click around immediately

## Run it

Requirements: Node 20+ and Docker (or any PostgreSQL 14+).

```bash
# 1. Database
docker compose up -d

# 2. API  (http://localhost:4000)
cd server
cp .env.example .env
npm install
npm run migrate
npm run seed          # creates demo@plank.dev / demo1234 with a sample board
npm run dev

# 3. Web app  (http://localhost:3000), in a second terminal
cd client
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000 and choose "Open the demo account", or create your own.

## Tests

```bash
cd server && npm test
```

Integration tests run against a real PostgreSQL (`DATABASE_URL`, defaulting to the Docker one) and cover registration and sessions, board access control, card ordering, moves within and across lists, due-date validation, sharing roles, and the rule that cards cannot move to another board. They skip themselves if no database is reachable. CI (`.github/workflows/ci.yml`) runs them against a Postgres service and builds the client.

## What this demonstrates

| Area | Where to look |
| --- | --- |
| Relational schema design | `server/src/db/schema.sql`: foreign keys with `ON DELETE CASCADE`, a many-to-many `board_members` table with a role check, composite indexes for ordered reads |
| Transactions and concurrency | `server/src/routes/cards.js`: a move locks the affected lists (`SELECT ... FOR UPDATE`, in id order to avoid deadlocks), re-sequences positions with a single `UPDATE ... FROM unnest(...)`, and commits atomically |
| Authorization | `server/src/access.js`: every list or card route resolves its board and membership in one query. Non-members get 404, not 403, so ids cannot be probed |
| API hygiene | zod validation with field-level errors, a whitelisted dynamic `UPDATE`, rate limiting on auth, helmet, JSON size limits, centralised error handling, graceful shutdown |
| Frontend architecture | Next.js App Router, route middleware as a first auth gate, a same-origin `/api` rewrite so the cookie never crosses origins, pure state helpers in `client/lib/boardState.js` |
| UX details | Optimistic drag and drop with rollback, inline list renaming, native `<dialog>` for focus trapping, keyboard-operable cards, toast errors |

## API

All routes except `/api/auth/*` and `/api/health` require a session.

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Rate limited |
| GET | `/api/auth/me` | Current user |
| GET, POST | `/api/boards` | List your boards, create one (with default lists) |
| GET | `/api/boards/:id` | Whole board: members, lists, cards |
| PATCH, DELETE | `/api/boards/:id` | Owner only |
| POST | `/api/boards/:id/members` | Owner invites by email |
| DELETE | `/api/boards/:id/members/:userId` | Owner removes a member |
| POST | `/api/boards/:id/lists` | Add a list |
| PATCH, DELETE | `/api/lists/:id` | Rename or delete a list |
| POST | `/api/lists/:id/cards` | Add a card |
| PATCH, DELETE | `/api/cards/:id` | Edit or delete a card |
| POST | `/api/cards/:id/move` | Body `{ "listId": 3, "index": 0 }` |
| GET | `/api/health` | Liveness and DB latency |

## Deploying

- Web: Vercel or any Node host, with `API_URL` pointing at the API.
- API: Render, Railway, Fly.io or a VPS, with `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET` and `CLIENT_ORIGIN` set.
- Database: Neon, Supabase, Railway or RDS. Run `npm run migrate` once.
- Keep the browser talking only to Next.js (it proxies `/api`). If you expose the API on a different site, switch the cookie to `SameSite=None; Secure` and add CSRF protection.

## Ideas to extend it

Real-time updates over WebSockets or SSE, list reordering, card comments and assignees, activity history, file attachments, a TypeScript migration, Playwright end-to-end tests.
