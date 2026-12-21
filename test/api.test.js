import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createApi } from '../api/app.js';
import { emptyJob, checkResume, questionsFor } from '../src/model.js';

async function server(options = {}) {
  const app = createApi({ file: ':memory:', ...options });
  const listener = app.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const origin = 'http://127.0.0.1:' + listener.address().port;
  async function send(path, cookie = '', body, more = {}) {
    const result = await fetch(origin + '/' + path, {
      method: body === undefined ? 'GET' : path === 'workspace' ? 'PATCH' : 'POST',
      headers: { cookie, origin, 'x-nexthire': '1', 'content-type': 'application/json', ...more },
      body: JSON.stringify(body),
    });
    const header = result.headers.get('set-cookie') || '';
    return {
      status: result.status,
      body: await result.json(),
      header,
      cookie: header.split(';')[0],
    };
  }
  return {
    send,
    close: async () => {
      await new Promise((done) => listener.close(done));
      app.locals.close();
    },
  };
}
const person = () => ({
  email: randomUUID() + '@example.com',
  password: randomUUID(),
  name: 'Test user',
  role: 'QA lead',
});
test('registration, login, session rotation and logout', async (t) => {
  const { send, close } = await server();
  t.after(close);
  const { email, password, ...other } = person();
  assert.equal((await send('register', '', { email, ...other, password: 'short' })).status, 400);
  const signup = await send('register', '', { email, password, ...other });
  assert.equal(signup.status, 200);
  assert.match(signup.header, /HttpOnly/i);
  assert.match(signup.header, /SameSite=Strict/i);
  assert.doesNotMatch(JSON.stringify(signup.body), /password|digest/i);
  assert.equal(
    (await send('register', '', { email: email.toUpperCase(), password, ...other })).status,
    409,
  );
  assert.equal((await send('login', '', { email, password: randomUUID() })).status, 401);
  const login = await send('login', signup.cookie, { email, password });
  assert.equal(login.status, 200);
  assert.notEqual(login.cookie, signup.cookie);
  assert.equal((await send('session', signup.cookie)).body.session, null);
  assert.equal((await send('session', login.cookie)).body.session.email, email);
  assert.equal((await send('logout', login.cookie, {})).status, 200);
  assert.equal((await send('session', login.cookie)).body.session, null);
});
test('real workspace data persists after SQLite closes and reopens', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'nexthire-test-'));
  const file = join(directory, 'test.sqlite');
  let instance = await server({ file });
  t.after(async () => {
    await instance?.close();
    rmSync(directory, { recursive: true, force: true });
  });
  const account = await instance.send('register', '', person());
  const patch = {
    name: 'Updated',
    role: 'Team lead',
    experience: '3 years',
    goal: 'Interview practice',
    jobs: [
      {
        ...emptyJob(),
        id: randomUUID(),
        company: 'Example',
        role: 'Team lead',
        date: '2027-03-13',
        time: '09:30',
      },
    ],
    tasks: [{ title: 'Practice presenting', done: true }],
    skills: { have: 'excel', need: 'excel, sql', score: 50, gaps: ['sql'] },
    resume: { ...checkResume('Projects'), advice: 'Add more detail.' },
    history: [
      {
        role: 'Team lead',
        date: 'Today',
        answers: ['A', 'B', 'C'],
        questions: questionsFor('Team lead'),
        review: 'Well done.',
      },
    ],
  };
  const saved = await instance.send('workspace', account.cookie, {
    revision: account.body.revision,
    patch,
  });
  assert.equal(saved.status, 200);
  await instance.close();
  instance = null;
  instance = await server({ file });
  const { session } = (await instance.send('session', account.cookie)).body;
  assert.deepEqual(session.data, { ...patch, demo: false });
  assert.equal(session.revision, saved.body.revision);
});
test('private data cannot cross accounts or be overwritten by stale requests', async (t) => {
  const { send, close } = await server();
  t.after(close);
  const a = await send('register', '', person()),
    b = await send('register', '', person());
  const request = { revision: a.body.revision, patch: { role: 'Researcher' } };
  assert.equal((await send('workspace', '', request)).status, 401);
  assert.equal((await send('workspace', b.cookie, request)).status, 409);
  assert.equal(
    (await send('workspace', a.cookie, { ...request, patch: { demo: true } })).status,
    400,
  );
  assert.equal(
    (await send('workspace', a.cookie, { ...request, patch: { jobs: [{ role: 'Malformed' }] } }))
      .status,
    400,
  );
  assert.equal((await send('workspace', a.cookie, request)).status, 200);
  assert.equal((await send('workspace', a.cookie, request)).status, 409);
  assert.equal((await send('session', b.cookie)).body.session.data.role, 'QA lead');
});
test('rejects cross-origin writes and missing custom headers', async (t) => {
  const { send, close } = await server();
  t.after(close);
  assert.equal(
    (await send('register', '', person(), { origin: 'https://other.example' })).status,
    403,
  );
  assert.equal((await send('register', '', person(), { 'x-nexthire': '' })).status, 403);
});
test('AI requires authentication, validates requests and returns safe outage errors', async (t) => {
  const { send, close } = await server({
    ai: async (p, user) => {
      if (p.question === 'fail') throw Error('private error');
      return { text: user.role };
    },
  });
  t.after(close);
  const { cookie } = await send('register', '', person());
  const question = { task: 'mentor', question: 'Help me prepare' };
  assert.equal((await send('ai', '', question)).status, 401);
  assert.equal((await send('ai', cookie, { task: 'unknown' })).status, 400);
  assert.equal((await send('ai', cookie, question)).body.text, 'QA lead');
  const failure = await send('ai', cookie, { ...question, question: 'fail' });
  assert.equal(failure.status, 503);
  assert.doesNotMatch(failure.body.error, /private error/);
  assert.equal((await send('mentor/history', cookie)).body.items.length, 1);
});
test('mentor restores private conversations, pages replies and limits follow-up context', async (t) => {
  let previous;
  const { send, close } = await server({
    ai: async ({ question }, profile) => {
      previous = profile.mentorTurns?.map((turn) => turn.prompt) ?? [];
      return { text: '**Answer** ' + question };
    },
  });
  t.after(close);
  const { email, password, ...details } = person();
  const { cookie } = await send('register', '', { email, password, ...details });
  const ask = async (question, threadId) => {
    const result = await send('ai', cookie, { task: 'mentor', question, threadId });
    assert.equal(result.status, 200);
    return result.body;
  };
  const first = await ask('Question 1');
  const other = await ask('New topic');
  assert.notEqual(first.threadId, other.threadId);
  assert.deepEqual(previous, []);
  for (let i = 2; i <= 11; i++) await ask('Question ' + i, first.threadId);
  assert.deepEqual(
    previous,
    [7, 8, 9, 10].map((i) => 'Question ' + i),
  );
  await send('logout', cookie, {});
  assert.equal((await send('mentor/history', cookie)).status, 401);
  const login = await send('login', '', { email, password });
  const { items } = (await send('mentor/history', login.cookie)).body;
  assert.deepEqual(
    items.map((t) => [t.prompt, t.turns]),
    [
      ['Question 1', 11],
      ['New topic', 1],
    ],
  );
  const path = 'mentor/history?threadId=' + first.threadId;
  const recent = (await send(path, login.cookie)).body;
  assert.equal(recent.items.length, 10);
  assert.equal(recent.items[0].prompt, 'Question 11');
  const older = (await send(path + '&before=' + recent.next, login.cookie)).body;
  assert.equal(older.items.length, 1);
  assert.equal(older.items[0].text, first.text);
  assert.equal(older.next, null);
  assert.equal((await send(path + '&before=bad', login.cookie)).status, 400);
  const stranger = await send('register', '', person());
  assert.equal((await send(path, stranger.cookie)).status, 404);
});
