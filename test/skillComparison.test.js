import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { generate } from '../api/ai.js';
import { skillComparison } from '../api/skillComparison.js';
import { aiInput, changes } from '../api/schema.js';
import { stats, initialProfile } from '../src/model.js';

const config = { mode: 'hosted', openRouterModel: 'openrouter/free' };
const reply = (result) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] });
const match = { status: 'match', reason: 'JS is an abbreviation for JavaScript.' };
const partial = {
  status: 'partial',
  reason: 'JS transfers to TypeScript, but static typing is unconfirmed.',
};
const missing = { status: 'missing', reason: 'No experience with SQL was listed.' };
const input = { task: 'compare', have: 'JS', need: 'JavaScript, TypeScript, SQL, sql' };

test('OpenRouter grades by meaning, redacts personal details and keeps each reason with its requirement', async () => {
  const result = await generate(
    { ...input, have: 'JS, test@example.com', need: input.need + ', test@example.com' },
    { name: 'Taylor', goal: 'Private goal' },
    undefined,
    config,
    async (url, { body }) => {
      assert.match(url, /openrouter\.ai/);
      assert.doesNotMatch(body, /test@example|Private goal/);
      const { messages, response_format } = JSON.parse(body);
      const payload = JSON.parse(messages.at(-1).content);
      assert.equal(payload.have, 'JS, [EMAIL]');
      assert.deepEqual(payload.requirements, {
        r1: 'JavaScript',
        r2: 'TypeScript',
        r3: 'SQL',
        r4: '[EMAIL]',
      });
      assert.equal(response_format.json_schema.name, 'skill_comparison');
      assert.deepEqual(response_format.json_schema.schema.required, ['r1', 'r2', 'r3', 'r4']);
      return reply({ r3: missing, r2: partial, r4: missing, r1: match });
    },
  );
  assert.equal(result.score, 38);
  assert.deepEqual(result.assessment, [match, partial, missing, missing]);
  assert.deepEqual(result.gaps, ['TypeScript', 'SQL', 'test@example.com']);
});

test('only complete assessments consistent with the saved score and roadmap pass validation', () => {
  const model = skillComparison(input);
  for (const rows of [
    { r1: match },
    { r1: match, r2: partial, r3: missing, r4: missing },
    { r1: match, r2: partial, r3: { status: 'unknown', reason: '?' } },
    { r1: match, r2: partial, r3: { status: 'match', reason: ' ' } },
  ]) {
    assert.throws(() => model.parse(JSON.stringify(rows)));
  }
  const result = model.parse(JSON.stringify({ r1: match, r2: partial, r3: missing }));
  const skills = { have: input.have, need: input.need, ...result };
  const save = (change) =>
    changes.safeParse({ revision: randomUUID(), patch: { skills: { ...skills, ...change } } })
      .success;
  assert(save({}));
  assert(!save({ score: 100 }));
  assert(!save({ gaps: [] }));
  assert(!save({ assessment: [match] }));
  assert.equal(stats({ ...initialProfile('Test'), skills }).readiness, 50);
  assert.equal(aiInput.safeParse({ ...input, need: ' , ; ' }).success, false);
  assert.equal(aiInput.safeParse({ ...input, have: '' }).success, false);
  assert.equal(
    aiInput.safeParse({
      ...input,
      need: Array.from({ length: 31 }, (_, i) => 'skill' + i).join(','),
    }).success,
    false,
  );
});

test('malformed output retries once, with no exact-name fallback or local AI request', async () => {
  let calls = 0;
  await assert.rejects(
    generate(input, {}, undefined, config, async () => {
      calls++;
      return reply({ r1: match });
    }),
  );
  assert.equal(calls, 2);
  await assert.rejects(
    generate(input, {}, undefined, { mode: 'local' }, () => assert.fail()),
    { status: 503 },
  );
});
