// Exercise the full HTTP API without writing test accounts to the app database.
import { createApi } from '../api/app.js';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const app = createApi({ file: ':memory:' });
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const root = 'http://127.0.0.1:' + server.address().port;
const headers = { 'content-type': 'application/json', 'x-nexthire': '1' };
async function send(path, data) {
  const response = await fetch(root + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
  });
  if (response.headers.has('set-cookie'))
    headers.cookie = response.headers.get('set-cookie').split(';')[0];
  const body = await response.json();
  assert.ok(response.ok, body.error);
  return body;
}
try {
  const role = 'Customer support lead';
  await send('/register', {
    name: 'Sample',
    email: 'test@example.com',
    password: randomUUID(),
    role,
  });
  let questions;
  for (const request of [
    { task: 'questions', role, topic: 'coaching teammates' },
    { task: 'feedback', role, answers: ['I led two agents.', 'I made a training plan.', ''] },
    { task: 'mentor', question: 'What should I practice before a support team interview?' },
    {
      task: 'resume',
      resume: 'Experience: Trained 3 new customer support agents and documented ticket triage.',
      description: 'Coach agents and resolve escalations.',
    },
    { task: 'skills', have: 'Writing, ticket triage', need: 'Coaching, writing' },
    { task: 'roadmap', gaps: ['Coaching', 'ticket quality reviews'] },
  ]) {
    if (request.task === 'feedback') request.questions = questions;
    console.time(request.task);
    const result = await send('/ai', request);
    if (request.task === 'questions') questions = result.items;
    if (['questions', 'roadmap'].includes(request.task)) assert.equal(result.items.length, 3);
    else assert.ok(result.text.length > 12);
    console.timeEnd(request.task);
    console.log((result.text || result.items[0]).slice(0, 110));
  }
} finally {
  server.close();
  app.locals.close();
}
