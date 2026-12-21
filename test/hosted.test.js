import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { PGlite } from '@electric-sql/pglite';
import { postgres } from '../api/postgres.js';
import { createApi } from '../api/app.js';
import { generate, parseReply } from '../api/ai.js';
import { hostedText } from '../api/providers.js';
import { settings } from '../api/settings.js';
import { checkResume, emptyJob, matchesSkillInputs, questionsFor, stats } from '../src/model.js';

test('incomplete hosted configuration cannot silently switch to local authentication', () => {
  for (const input of [
    { NODE_ENV: 'production' },
    { NEXTHIRE_MODE: 'hosted' },
    { CLERK_PUBLISHABLE_KEY: 'example' },
  ]) {
    assert.throws(() => settings(input), /CLERK_SECRET_KEY/);
  }
});
test('provider adapters use the correct key and decode structured replies', async () => {
  const config = {
    geminiKey: 'g-test',
    openRouterKey: 'o-test',
    openRouterModel: 'example',
    geminiModel: 'example',
  };
  const messages = [
    { role: 'system', content: 'Help' },
    { role: 'user', content: 'Question' },
  ];
  const draft = { subject: 'Interview follow-up', body: 'Hello, thank you for meeting with me.' };
  const json = await hostedText(config, 'email', messages, undefined, async (url, { headers }) => {
    assert.equal(headers.Authorization, 'Bearer o-test');
    assert.match(url, /openrouter.ai/);
    assert.ok(!headers['x-goog-api-key']);
    return Response.json({ choices: [{ message: { content: JSON.stringify(draft) } }] });
  });
  assert.deepEqual(parseReply('email', json), draft);
  assert.throws(() => parseReply('email', '{"subject":"Missing message"}'));
  const content = await hostedText(
    config,
    'resume',
    messages,
    undefined,
    async (url, { headers }) => {
      assert.equal(headers['x-goog-api-key'], 'g-test');
      assert.ok(!headers.Authorization);
      assert.match(url, /generativelanguage.googleapis.com/);
      return Response.json({ candidates: [{ content: { parts: [{ text: 'Sample feedback' }] } }] });
    },
  );
  assert.deepEqual(parseReply('resume', content), { text: 'Sample feedback' });
});

test('resume rewrites must use the quoted achievement, not separate skills or job requirements', async () => {
  const source = 'Built a searchable library for 20 users, reduced load time by 25%.';
  const resume = 'Projects: ' + source + ' Skills: JavaScript, React.';
  const review = async (rewrite, quote = source) => {
    const result = await generate(
      { task: 'resume', resume, description: 'React and Jest developer' },
      {},
      undefined,
      { mode: 'hosted' },
      async (_, opts) => {
        const { generationConfig } = JSON.parse(opts.body);
        assert.deepEqual(generationConfig.responseJsonSchema.required, [
          'suggestions',
          'source',
          'rewrite',
        ]);
        const text = JSON.stringify({
          suggestions: ['First', 'Second', 'Third'],
          source: quote,
          rewrite,
        });
        return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
      },
    );
    assert.match(result.text, /3\. Third/);
    return result.text;
  };
  assert.match(
    await review('Built a library for 20 users. Reduced load time by 25%.'),
    /Suggested bullet/,
  );
  for (const bullet of [
    source + ' Used React.',
    source + ' Used Jest.',
    source.replace('25%', '50%'),
  ]) {
    assert.doesNotMatch(await review(bullet), /Suggested bullet/);
  }
  assert.doesNotMatch(await review('Built with React', 'Built with React'), /Suggested bullet/);
  assert.doesNotMatch(await review(source + ' React', resume), /Suggested bullet/);
});

test('mentor passes prior turns in order without sharing database identifiers', async () => {
  const profile = {
    tasks: [],
    history: [],
    mentorTurns: [{ prompt: 'First', text: '**Advice**' }],
  };
  const input = { task: 'mentor', threadId: 'private-id', question: 'What next?' };
  await generate(input, profile, undefined, { mode: 'hosted' }, async (_, opts) => {
    const { messages } = JSON.parse(opts.body);
    assert.deepEqual(messages.slice(1, -1), [
      { role: 'user', content: 'First' },
      { role: 'assistant', content: '**Advice**' },
    ]);
    assert.equal(JSON.parse(messages.at(-1).content).question, input.question);
    assert.doesNotMatch(opts.body, /private-id/);
    return Response.json({ choices: [{ message: { content: 'Next step' } }] });
  });
});

test('skill coaching follows saved AI gaps and avoids contradictory totals', async () => {
  const input = {
    task: 'skills',
    have: 'JavaScript, Node.js, Jest',
    need: 'Node.js, TypeScript, SQL, REST APIs, Jest, sql',
  };
  const rows = [
    { skill: 'JavaScript', application: 'Use familiar syntax when adding types in TypeScript.' },
    { skill: 'Jest', application: 'Test how a REST endpoint responds to bad input.' },
  ];
  const content = JSON.stringify({
    rows,
    text: 'Practice all four unconfirmed areas in one project. Write four tests.',
  });
  const skills = {
    have: input.have,
    need: input.need,
    assessment: [],
    gaps: ['TypeScript', 'REST APIs'],
  };
  const result = await generate(
    input,
    { skills },
    undefined,
    { mode: 'hosted' },
    async (_, opts) => {
      const { messages, response_format, max_tokens, reasoning } = JSON.parse(opts.body);
      assert.equal(max_tokens, 1100);
      assert.equal(reasoning.enabled, false);
      assert.equal(response_format.json_schema.name, 'transferable_skills');
      assert.deepEqual(response_format.json_schema.schema.required, ['rows', 'text']);
      assert.deepEqual(JSON.parse(messages.at(-1).content).context.gaps, skills.gaps);
      return Response.json({ choices: [{ message: { content } }] });
    },
  );
  assert.equal(result.text, 'Practice these unconfirmed areas in one project. Write four tests.');
  assert.deepEqual(result.rows, rows);
});

test('transferable skills rejects incomplete rows and first-person claims', () => {
  const parse = (rows) =>
    parseReply('skills', JSON.stringify({ rows, text: 'Try a small project.' }));
  for (const rows of [
    [],
    [{ skill: 'Git' }],
    [{ skill: 'Git', application: ' ' }],
    [{ skill: 'Git', application: 'I built the pipeline.' }],
  ]) {
    assert.throws(() => parse(rows));
  }
});

test('free skill coaching can recover from a stalled model within the request deadline', async (t) => {
  const deadline = new AbortController().signal;
  const result = {
    rows: [{ skill: 'Git', application: 'Review server code changes.' }],
    text: 'Review a diff.',
  };
  let attempts = 0;
  t.mock.method(AbortSignal, 'timeout', () =>
    AbortSignal.abort(new DOMException('Timed out', 'TimeoutError')),
  );
  const reply = await generate(
    { task: 'skills', have: 'Git', need: 'Backend' },
    {},
    deadline,
    { mode: 'hosted', openRouterModel: 'openrouter/free' },
    async (_, opts) => {
      attempts++;
      opts.signal.throwIfAborted();
      assert.equal(opts.signal, deadline);
      assert.equal(JSON.parse(opts.body).response_format, undefined);
      return Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] });
    },
  );
  assert.equal(attempts, 2);
  assert.deepEqual(reply, result);
});

test('free email requests a strict draft schema and falls back when unsupported', async () => {
  const input = { task: 'email', prompt: 'Follow up', tone: 'Professional' };
  const draft = { subject: 'Next steps', body: 'Thanks for meeting with me.' };
  const config = { mode: 'hosted', openRouterModel: 'openrouter/free' };
  let attempts = 0;
  const result = await generate(input, {}, undefined, config, async (_, opts) => {
    const { response_format } = JSON.parse(opts.body);
    if (++attempts === 1) {
      const spec = response_format.json_schema;
      assert.equal(spec.name, 'email_draft');
      assert.equal(spec.strict, true);
      assert.equal(spec.schema.additionalProperties, false);
      assert.deepEqual(spec.schema.required, ['subject', 'body']);
      return new Response(null, { status: 404 });
    }
    assert.equal(response_format, undefined);
    return Response.json({ choices: [{ message: { content: JSON.stringify(draft) } }] });
  });
  assert.deepEqual(result, draft);
  assert.equal(attempts, 2);
});

test('free email retries a malformed response once, then validates the draft', async () => {
  const config = { mode: 'hosted', openRouterModel: 'openrouter/free' };
  const input = { task: 'email', prompt: 'Internship request', tone: 'Professional' };
  const draft = { subject: 'Internship', body: 'Hello' };
  let attempts = 0;
  const result = await generate(input, {}, undefined, config, async () => {
    const content = ++attempts === 1 ? 'Incomplete' : JSON.stringify(draft);
    return Response.json({ choices: [{ message: { content } }] });
  });
  assert.deepEqual(result, draft);
  assert.equal(attempts, 2);
});

test('free email retries are bounded and skip access errors, quota limits, paid models and cancellation', async () => {
  for (const [status, model, expected] of [
    [503, 'openrouter/free', 2],
    [429, 'openrouter/free', 1],
    [401, 'openrouter/free', 1],
    [503, 'another-model', 1],
  ]) {
    let attempts = 0;
    const config = { mode: 'hosted', openRouterModel: model };
    const fetcher = async () => {
      attempts++;
      return new Response(null, { status });
    };
    await assert.rejects(generate({ task: 'email' }, {}, undefined, config, fetcher), { status });
    await assert.rejects(generate({ task: 'email' }, {}, AbortSignal.abort(), config, fetcher), {
      name: 'AbortError',
    });
    assert.equal(attempts, expected);
  }
});

test('AI interview rejects duplicate questions and retries with structured output', async () => {
  const questions = questionsFor('Web developer');
  let attempts = 0;
  const result = await generate(
    { task: 'questions', role: 'Web developer', topic: '' },
    {},
    undefined,
    { mode: 'hosted', openRouterModel: 'openrouter/free' },
    async (_, opts) => {
      const { response_format } = JSON.parse(opts.body);
      assert.equal(response_format.json_schema.name, 'interview_questions');
      const items =
        ++attempts === 1 ? ['What changed?', 'WHAT   changed?', 'What else?'] : questions;
      return Response.json({ choices: [{ message: { content: JSON.stringify({ items }) } }] });
    },
  );
  assert.deepEqual(result.items, questions);
  assert.equal(attempts, 2);
});

test('free Mentor and skills requests recover once from incomplete replies and respect quota limits', async () => {
  for (const task of ['mentor', 'skills']) {
    const config = { mode: 'hosted', openRouterModel: 'openrouter/free' };
    const profile = { tasks: [], history: [] };
    let attempts = 0;
    const input = task === 'skills' ? { task, have: 'JS', need: 'JS, SQL' } : { task };
    const result = await generate(input, profile, undefined, config, async () =>
      Response.json({
        choices: [
          {
            message: {
              content:
                task === 'skills'
                  ? JSON.stringify({
                      rows: [{ skill: 'JS', application: 'Use JavaScript to query a database.' }],
                      text: 'Practice an API call.',
                    })
                  : 'Practice an API call.',
            },
            finish_reason: ++attempts === 1 ? 'length' : 'stop',
          },
        ],
      }),
    );
    assert.equal(result.text, 'Practice an API call.');
    assert.equal(attempts, 2);
    await assert.rejects(
      generate(input, profile, undefined, config, async () => {
        attempts++;
        return new Response(null, { status: 429 });
      }),
      { status: 429 },
    );
    assert.equal(attempts, 3);
  }
});

test('free roadmap requests three structured strings and retries invalid or truncated output only once', async () => {
  const config = { mode: 'hosted', openRouterModel: 'openrouter/free' };
  const input = { task: 'roadmap', gaps: ['typescript', 'rest apis', 'jest'] };
  const plan = { items: ['Define a type', 'Build a route', 'Test the route'] };
  const respond = (value, finish_reason = 'stop') =>
    Response.json({ choices: [{ finish_reason, message: { content: JSON.stringify(value) } }] });
  for (const bad of [
    respond({ items: ['One', 'Two'] }),
    respond(plan, 'length'),
    respond({ items: ['One', ' one ', 'Two'] }),
  ]) {
    let attempts = 0;
    const result = await generate(input, {}, undefined, config, async (_, opts) => {
      const { response_format } = JSON.parse(opts.body);
      assert.equal(response_format.type, 'json_schema');
      assert.equal(response_format.json_schema.strict, true);
      assert.equal(response_format.json_schema.schema.properties.items.minItems, 3);
      return ++attempts === 1 ? bad : respond(plan);
    });
    assert.deepEqual(result, plan);
    assert.equal(attempts, 2);
  }
});

test('roadmap fallback remains validated and never retries quota, credentials or paid requests', async () => {
  const input = { task: 'roadmap', gaps: ['testing'] };
  for (const [status, model, expected] of [
    [404, 'openrouter/free', 2],
    [503, 'openrouter/free', 2],
    [429, 'openrouter/free', 1],
    [401, 'openrouter/free', 1],
    [503, 'custom', 1],
  ]) {
    let attempts = 0;
    const config = { mode: 'hosted', openRouterModel: model };
    const fetcher = async (_, opts) => {
      const body = JSON.parse(opts.body);
      assert.equal(!!body.response_format, model === 'openrouter/free' && !attempts);
      if (++attempts === 1) return new Response(null, { status });
      return Response.json({ choices: [{ message: { content: '{"items":["only one"]}' } }] });
    };
    await assert.rejects(
      generate(input, {}, undefined, config, fetcher),
      expected === 2 ? { name: 'ZodError' } : { status },
    );
    assert.equal(attempts, expected);
  }
});

async function hostedFixture(t) {
  const db = new PGlite();
  const store = postgres(null, {
    query: async (text, params) => (await db.query(text, params)).rows,
  });
  const config = { mode: 'hosted', secretKey: 'test_secret', publishableKey: 'test_public' };
  // This boundary exists only inside this fixture. Live requests use Clerk middleware.
  let user = 'first';
  const auth = {
    middleware: (req, res, next) => next(),
    userId: () => user,
    name: async (id) => id,
  };
  const api = createApi({
    config,
    store,
    auth,
    ai: async ({ prompt, task }, profile) =>
      task === 'mentor'
        ? { text: profile.mentorTurns?.at(-1).prompt ?? '**First reply**' }
        : { subject: prompt, body: 'Test response' },
  });
  const server = api.listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  });
  await once(server, 'listening');
  config.origin = 'http://127.0.0.1:' + server.address().port;
  async function call(path, data, status = 200, expectedUser = user) {
    const result = await fetch(config.origin + '/' + path, {
      method: !data ? 'GET' : path === 'workspace' ? 'PATCH' : 'POST',
      headers: {
        origin: config.origin,
        'content-type': 'application/json',
        'x-nexthire': '1',
        ...(expectedUser && { 'x-nexthire-account': expectedUser }),
      },
      body: JSON.stringify(data),
    });
    const value = await result.json();
    assert.equal(result.status, status, JSON.stringify(value));
    return value;
  }
  return {
    call,
    store,
    switchUser: (id) => {
      user = id;
    },
  };
}

test('hosted workspaces, emails and chats stay separate in both directions after account changes', async (t) => {
  const { call, switchUser } = await hostedFixture(t);
  const results = [];
  for (const account of ['first', 'second']) {
    switchUser(account);
    const { session } = await call('session');
    assert.equal(session.accountId, account);
    assert.equal(stats(session.data).readiness, null);
    assert.deepEqual(session.data.jobs, []);
    assert.deepEqual(session.data.tasks, []);
    assert.deepEqual(session.data.history, []);
    assert.equal((await call('user/history')).total, 0);
    assert.deepEqual((await call('mentor/history')).items, []);
    if (results.length)
      await call(
        'workspace',
        { revision: results[0].revision, patch: { role: 'Wrong owner' } },
        409,
      );
    const patch = {
      jobs: [
        {
          ...emptyJob(),
          id: crypto.randomUUID(),
          company: account,
          role: 'Intern',
          notes: account + ' notes',
        },
      ],
      tasks: [{ title: account + ' task', done: account === 'first' }],
      resume: { ...checkResume('Projects'), advice: account + ' feedback' },
      skills: { have: account, need: account + ', SQL', score: 50, gaps: ['SQL'] },
      history: [
        {
          role: account,
          date: 'Today',
          questions: questionsFor(account),
          answers: [account, '', ''],
        },
      ],
    };
    const { revision } = await call('workspace', { revision: session.revision, patch });
    const chat = await call('ai', { task: 'mentor', question: account + ' plan' });
    await call('ai/generate-email', { tone: 'Friendly', prompt: account + ' letter' });
    results.push({ account, revision, patch, chat });
  }
  for (const { account, patch, chat, revision } of results) {
    switchUser(account);
    const other = results.find((r) => r.account !== account);
    for (const path of ['session', 'mentor/history', 'user/history']) {
      const error = await call(path, undefined, 401, other.account);
      assert.match(error.error, /account changed/);
    }
    await call('ai', { task: 'mentor', question: 'Stale tab' }, 401, other.account);
    await call(
      'ai/generate-email',
      { tone: 'Friendly', prompt: 'Stale draft' },
      401,
      other.account,
    );
    await call('workspace', { revision, patch: { role: 'Stale edit' } }, 401, other.account);
    const { session } = await call('session');
    assert.equal(session.revision, revision);
    for (const key of Object.keys(patch)) assert.deepEqual(session.data[key], patch[key]);
    assert.deepEqual(
      (await call('user/history')).items.map((t) => t.prompt),
      [account + ' letter'],
    );
    assert.deepEqual(
      (await call('mentor/history')).items.map((t) => t.threadId),
      [chat.threadId],
    );
    await call('mentor/history?threadId=' + other.chat.threadId, undefined, 404);
    await call(
      'ai',
      { task: 'mentor', threadId: other.chat.threadId, question: 'Wrong chat' },
      404,
    );
  }
  switchUser(null);
  await call('session', undefined, 401, 'first');
  await call('workspace', { revision: results[0].revision, patch: { role: 'Signed out' } }, 401);
  assert.equal((await call('session')).session, null);
});

test('hosted AI limits follow the authenticated account on a shared connection', async (t) => {
  const { call, switchUser } = await hostedFixture(t);
  const draft = { tone: 'Friendly', prompt: 'Practice' };
  for (let i = 0; i < 20; i++) await call('ai/generate-email', draft);
  await call('ai', { task: 'mentor', question: 'Next?' }, 429);
  switchUser('second');
  await call('ai/generate-email', draft);
  assert.equal((await call('user/history')).total, 1);
});

test('partial saves preserve other fields and history reads skip the workspace payload', async (t) => {
  const { call, store } = await hostedFixture(t);
  const { session } = await call('session');
  const changed = await call('workspace', {
    revision: session.revision,
    patch: { role: 'Engineer', resume: checkResume('Skills') },
  });
  await call('workspace', { revision: changed.revision, patch: { resume: null } });
  const restored = (await call('session')).session;
  assert.deepEqual(restored.data, { ...session.data, role: 'Engineer' });
  assert.deepEqual(await store.current(session.accountId, false), { revision: restored.revision });
  store.record = async () => undefined;
  await call('ai/generate-email', { tone: 'Professional', prompt: 'Thanks' }, 401);
});

test('email history stays newest first across pages when IDs reach two digits', async (t) => {
  const { call, store } = await hostedFixture(t);
  const { session } = await call('session');
  for (let i = 1; i <= 12; i++) {
    await store.record(session.accountId, 'email', 'Draft ' + i, {
      subject: 'Draft ' + i,
      body: 'Example',
      tone: 'Professional',
    });
  }
  const first = await call('user/history?type=email&page=1&limit=3');
  const second = await call('user/history?type=email&page=2&limit=3');
  assert.deepEqual(
    first.items.map((item) => item.id),
    ['12', '11', '10'],
  );
  assert.deepEqual(
    second.items.map((item) => item.id),
    ['9', '8', '7'],
  );
});

test('hosted API uses PostgreSQL and isolates email history, with simulated identity and AI', async (t) => {
  const { call, store, switchUser } = await hostedFixture(t);
  assert.deepEqual(await call('config'), { mode: 'hosted', publishableKey: 'test_public' });
  const { session } = await call('session');
  await call('workspace', { revision: session.revision, patch: { role: 'Developer' } });
  await call('workspace', { revision: session.revision, patch: { role: 'Stale' } }, 409);
  assert.equal((await call('session')).session.data.role, 'Developer');
  const comparison = {
    have: 'HTML, CSS, JS, React, Git',
    need: 'HTML, CSS, JavaScript, React, Git, TypeScript, REST APIs, Jest',
    gaps: ['TypeScript', 'REST APIs', 'Jest'],
    score: 63,
    assessment: Array.from({ length: 8 }, (_, i) =>
      i < 5
        ? { status: 'match', reason: 'Skill confirmed.' }
        : { status: 'missing', reason: 'No evidence.' },
    ),
  };
  const tasks = comparison.gaps.map((skill) => ({ title: 'Practice ' + skill, done: false }));
  const saved = await call('workspace', {
    revision: (await call('session')).session.revision,
    patch: { skills: comparison, tasks },
  });
  assert.equal(matchesSkillInputs((await call('session')).session.data.skills, comparison), true);
  const skills = {
    ...comparison,
    transfers: [{ skill: 'JS', application: 'JavaScript functions can be typed incrementally.' }],
    advice: 'Build a typed API client.',
  };
  await call('workspace', { revision: saved.revision, patch: { skills } });
  const restored = (await call('session')).session.data;
  assert.deepEqual(restored.skills, skills);
  assert.equal(restored.skills.score, 63);
  assert.equal(matchesSkillInputs(restored.skills, comparison), true);
  assert.deepEqual(restored.tasks, tasks);
  const completed = tasks.map((task, i) => ({ ...task, done: i === 0 }));
  const history = [
    {
      role: 'Developer',
      date: 'Today',
      questions: questionsFor('Developer'),
      answers: ['First', 'Second', 'Third'],
      review: 'Practice explaining your decisions.',
    },
  ];
  const resume = {
    ...checkResume('example@example.com Projects Skills Education'),
    advice: 'Show your results.',
  };
  const updated = await call('workspace', {
    revision: (await call('session')).session.revision,
    patch: { tasks: completed, history, resume },
  });
  const reloaded = (await call('session')).session.data;
  assert.deepEqual(reloaded.tasks, completed);
  assert.deepEqual(reloaded.history, history);
  assert.deepEqual(reloaded.resume, resume);
  assert.equal(stats(reloaded).readiness, 81);
  await call('workspace', {
    revision: updated.revision,
    patch: {
      skills: {
        ...comparison,
        have: skills.have + ', Jest',
        score: 75,
        gaps: comparison.gaps.slice(0, 2),
        assessment: comparison.assessment.with(7, { status: 'match', reason: 'Jest is listed.' }),
      },
    },
  });
  const changed = (await call('session')).session.data;
  assert.equal(stats(changed).readiness, 85);
  assert.deepEqual(changed.tasks, completed);
  assert.deepEqual(changed.history, history);
  await call('register', {}, 404);
  await call('ai/generate-email', { tone: 'Invalid', prompt: '123' }, 400);
  const tones = ['Friendly', 'Professional', 'Urgent', 'Persuasive'];
  for (const tone of tones) await call('ai/generate-email', { tone, prompt: tone + ' draft' });
  const page = await call('user/history?type=email&page=1&limit=3');
  assert.equal(page.totalPages, 2);
  assert.deepEqual(
    page.items.map((item) => item.content.tone),
    tones.slice(1).reverse(),
  );
  assert.equal(
    (await call('ai/generate-email/history?page=2')).items[0].content.subject,
    'Friendly draft',
  );
  const first = await call('ai', { task: 'mentor', question: 'Plan for Jest' });
  const beforeFollowUp = await call('mentor/history');
  assert.equal(beforeFollowUp.items[0].turns, 1);
  assert.equal(beforeFollowUp.items[0].id, first.id);
  const followUp = { task: 'mentor', threadId: first.threadId, question: 'What about day two?' };
  const second = await call('ai', followUp);
  assert.equal(second.text, first.prompt);
  const chatPath = 'mentor/history?threadId=' + first.threadId;
  const threads = await call('mentor/history');
  assert.equal(threads.items.length, 1);
  assert.equal(threads.items[0].turns, 2);
  assert.equal(threads.items[0].id, second.id);
  assert.equal(threads.items[0].prompt, first.prompt);
  assert.equal(threads.items[0].threadId, first.threadId);
  assert.deepEqual(
    (await call(chatPath)).items.map((t) => t.text),
    [second.text, first.text],
  );
  assert.equal((await call(chatPath + '&before=' + second.id)).items.length, 1);
  switchUser('second');
  assert.deepEqual((await call('mentor/history')).items, []);
  await call(chatPath, undefined, 404);
  await call('ai', followUp, 404);
  assert.equal((await call('session')).session.data.skills, null);
  assert.equal((await call('user/history?type=email')).total, 0);
  assert.equal((await call('session')).session.data.role, '');
  const record = store.record;
  let writes = 0;
  store.record = async () => {
    writes++;
    throw Error('private DB error');
  };
  const failed = await call('ai/generate-email', { tone: 'Friendly', prompt: 'Save test' }, 503);
  assert.match(failed.error, /Email history/);
  assert.doesNotMatch(failed.error, /private DB error/);
  assert.equal(writes, 1);
  const unsaved = await call('ai', { task: 'mentor', question: 'Save test' }, 503);
  assert.match(unsaved.error, /conversation history/);
  assert.doesNotMatch(unsaved.error, /private DB error/);
  assert.deepEqual((await call('mentor/history')).items, []);
  store.record = record;
  await call('ai/generate-image', {}, 404);
  await call('ai/remove-image-background', {}, 404);
  await call('ai/remove-image-object', {}, 404);
  await call('user/get-published-creations', undefined, 404);
  switchUser(null);
  await call('mentor/history', undefined, 401);
  await call('user/history', undefined, 401);
  await call('ai/generate-email', { tone: 'Friendly', prompt: 'Test' }, 401);
});
