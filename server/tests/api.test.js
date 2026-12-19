// Integration tests against a real PostgreSQL (DATABASE_URL). Tests that need the
// database are skipped automatically when it is unreachable.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
const { app } = await import('../src/app.js');
const { pool } = await import('../src/db/pool.js');
const { migrate } = await import('../src/db/migrate.js');

let dbUp = true;
try {
  await migrate();
} catch {
  dbUp = false;
}
after(() => pool.end());

const run = Date.now();
const user = (tag) => ({ name: `User ${tag}`, email: `${tag}.${run}@example.com`, password: 'password123' });

async function signUp(tag) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send(user(tag));
  assert.equal(res.status, 201);
  return agent;
}

const cardIds = (list) => list.cards.map((c) => c.title);

test('protected routes require a session', async () => {
  assert.equal((await request(app).get('/api/boards')).status, 401);
  assert.equal((await request(app).post('/api/cards/1/move').send({})).status, 401);
});

test('registration validates input', async () => {
  const res = await request(app).post('/api/auth/register').send({ name: '', email: 'bad', password: 'short' });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body.issues.map((i) => i.field).sort(), ['email', 'name', 'password']);
});

test('register, sign out, sign in', { skip: !dbUp }, async () => {
  const agent = await signUp('auth');
  assert.equal((await agent.get('/api/auth/me')).status, 200);
  await agent.post('/api/auth/logout');
  assert.equal((await agent.get('/api/auth/me')).status, 401);

  assert.equal((await request(app).post('/api/auth/login').send({ email: user('auth').email, password: 'wrong-password' })).status, 401);
  assert.equal((await agent.post('/api/auth/login').send({ email: user('auth').email, password: 'password123' })).status, 200);
  assert.equal((await request(app).post('/api/auth/register').send(user('auth'))).status, 409);
});

test('boards, cards, ordering and moves', { skip: !dbUp }, async () => {
  const agent = await signUp('owner');

  const created = await agent.post('/api/boards').send({ name: 'Sprint 1' });
  assert.equal(created.status, 201);
  const boardId = created.body.id;

  let board = (await agent.get(`/api/boards/${boardId}`)).body;
  assert.deepEqual(board.lists.map((l) => l.title), ['To do', 'In progress', 'Done']);
  const [todo, doing] = board.lists;

  for (const title of ['A', 'B', 'C']) {
    assert.equal((await agent.post(`/api/lists/${todo.id}/cards`).send({ title })).status, 201);
  }
  board = (await agent.get(`/api/boards/${boardId}`)).body;
  assert.deepEqual(cardIds(board.lists[0]), ['A', 'B', 'C']);

  // Reorder inside a list: move C to the top
  const c = board.lists[0].cards[2];
  assert.equal((await agent.post(`/api/cards/${c.id}/move`).send({ listId: todo.id, index: 0 })).status, 204);
  board = (await agent.get(`/api/boards/${boardId}`)).body;
  assert.deepEqual(cardIds(board.lists[0]), ['C', 'A', 'B']);

  // Move across lists: A into "In progress"
  const a = board.lists[0].cards[1];
  assert.equal((await agent.post(`/api/cards/${a.id}/move`).send({ listId: doing.id, index: 0 })).status, 204);
  board = (await agent.get(`/api/boards/${boardId}`)).body;
  assert.deepEqual(cardIds(board.lists[0]), ['C', 'B']);
  assert.deepEqual(cardIds(board.lists[1]), ['A']);
  assert.deepEqual(board.lists[0].cards.map((x) => x.position), [0, 1]);

  // Edit a card
  const patched = await agent.patch(`/api/cards/${a.id}`).send({ title: 'A (edited)', due_date: '2027-01-31' });
  assert.equal(patched.body.title, 'A (edited)');
  assert.equal(patched.body.due_date, '2027-01-31');
  assert.equal((await agent.patch(`/api/cards/${a.id}`).send({ due_date: '2027-02-31' })).status, 400);
});

test('other users cannot see or touch a board', { skip: !dbUp }, async () => {
  const owner = await signUp('private-owner');
  const outsider = await signUp('outsider');
  const { body: board } = await owner.post('/api/boards').send({ name: 'Secret' });
  const full = (await owner.get(`/api/boards/${board.id}`)).body;
  const card = (await owner.post(`/api/lists/${full.lists[0].id}/cards`).send({ title: 'Hidden' })).body;

  assert.equal((await outsider.get(`/api/boards/${board.id}`)).status, 404);
  assert.equal((await outsider.delete(`/api/boards/${board.id}`)).status, 404);
  assert.equal((await outsider.patch(`/api/cards/${card.id}`).send({ title: 'x' })).status, 404);
  assert.equal((await outsider.get('/api/boards')).body.length, 0);
});

test('sharing: owner invites a member, member cannot manage the board', { skip: !dbUp }, async () => {
  const owner = await signUp('share-owner');
  const member = await signUp('share-member');
  const { body: board } = await owner.post('/api/boards').send({ name: 'Shared' });

  assert.equal((await owner.post(`/api/boards/${board.id}/members`).send({ email: 'nobody@example.com' })).status, 404);
  assert.equal((await owner.post(`/api/boards/${board.id}/members`).send({ email: user('share-member').email })).status, 201);
  assert.equal((await owner.post(`/api/boards/${board.id}/members`).send({ email: user('share-member').email })).status, 409);

  assert.equal((await member.get(`/api/boards/${board.id}`)).status, 200);
  assert.equal((await member.delete(`/api/boards/${board.id}`)).status, 403);
  assert.equal((await member.post(`/api/boards/${board.id}/members`).send({ email: 'x@example.com' })).status, 403);
});

test('cards cannot move to another board', { skip: !dbUp }, async () => {
  const agent = await signUp('cross-board');
  const b1 = (await agent.post('/api/boards').send({ name: 'One' })).body;
  const b2 = (await agent.post('/api/boards').send({ name: 'Two' })).body;
  const l1 = (await agent.get(`/api/boards/${b1.id}`)).body.lists[0];
  const l2 = (await agent.get(`/api/boards/${b2.id}`)).body.lists[0];
  const card = (await agent.post(`/api/lists/${l1.id}/cards`).send({ title: 'Stay' })).body;
  assert.equal((await agent.post(`/api/cards/${card.id}/move`).send({ listId: l2.id, index: 0 })).status, 400);
});
