import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../api/ai.js';
import { interviewReview } from '../api/interview.js';
import { reviewMissedAnswer } from '../src/model.js';

const input = {
  task: 'feedback',
  role: 'Developer',
  questions: ['Which tool?', 'Why?', 'How do you test?'],
  answers: ['React', 'Familiarity', 'Jest'],
};
const item = { feedback: 'Relevant choice.', improvement: 'Discuss the tradeoffs.' };
const result = { q1: item, q2: item, q3: item, priority: 'Use a concrete example.' };

test('pairs short answers with their questions and requires a review for each', async () => {
  const reply = await generate(
    input,
    {},
    undefined,
    { mode: 'hosted', geminiModel: 'example' },
    async (_, opts) => {
      const body = JSON.parse(opts.body);
      const { entries } = JSON.parse(body.contents[0].parts[0].text);
      assert.deepEqual(entries.q2, { question: 'Why?', answer: 'Familiarity' });
      assert.deepEqual(entries.q3, { question: 'How do you test?', answer: 'Jest' });
      assert.deepEqual(body.generationConfig.responseJsonSchema.required, [
        'q1',
        'q2',
        'q3',
        'priority',
      ]);
      return Response.json({
        candidates: [{ content: { parts: [{ text: JSON.stringify(result) }] } }],
      });
    },
  );
  assert.doesNotMatch(reply.text, /skipped/i);
  assert.equal(reply.text.match(/Try this next/g).length, 3);
});

test('Gemini retries a temporary failure once with the original feedback schema', async () => {
  const config = { mode: 'hosted', geminiModel: 'example' };
  let calls = 0;
  const reply = await generate(input, {}, undefined, config, async (_, opts) => {
    calls++;
    const { generationConfig } = JSON.parse(opts.body);
    assert.deepEqual(generationConfig.responseJsonSchema.required, ['q1', 'q2', 'q3', 'priority']);
    if (calls === 1) return new Response(null, { status: 503 });
    return Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(result) }] } }],
    });
  });
  assert.equal(calls, 2);
  assert.match(reply.text, /Question 3/);
});

test('Gemini retry is bounded and never repeats access, configuration or quota failures', async () => {
  for (const status of [401, 403, 400, 429, 503]) {
    let calls = 0;
    await assert.rejects(
      generate(input, {}, undefined, { mode: 'hosted' }, async () => {
        calls++;
        return new Response(null, { status });
      }),
      { status },
    );
    assert.equal(calls, status === 503 ? 2 : 1);
  }
});

test('a blank middle answer stays skipped and the last answer stays question 3', () => {
  const review = interviewReview({ ...input, answers: ['Yes', '   ', 'No'] });
  assert.deepEqual(Object.keys(review.input.entries), ['q1', 'q3']);
  const { text } = review.parse(
    JSON.stringify({
      q1: item,
      q3: { ...item, feedback: 'Third response.' },
      priority: result.priority,
    }),
  );
  assert.match(text, /Question 2 · Skipped\n\nQuestion 3\nThird response/);
});

test('reject incomplete reviews, blank suggestions and false skip labels', () => {
  const review = interviewReview(input);
  for (const q2 of [undefined, { ...item, feedback: 'Skipped.' }, { ...item, improvement: ' ' }]) {
    assert.throws(() => review.parse(JSON.stringify({ ...result, q2 })));
  }
});

test('only flag an old skipped label when there is a saved answer', () => {
  const review = 'Question 2: Skipped.\nQuestion 3: Skipped.';
  assert.equal(reviewMissedAnswer({ ...input, review }), true);
  assert.equal(reviewMissedAnswer({ answers: ['A', ' ', ''], review }), false);
  assert.equal(
    reviewMissedAnswer({ answers: ['', 'B', ''], review: 'Question 1: Skipped.' }),
    false,
  );
});

test('empty interviews need no external call', async () => {
  const reply = await generate(
    { ...input, answers: ['', ' ', ''] },
    {},
    undefined,
    { mode: 'hosted' },
    () => assert.fail(),
  );
  assert.match(reply.text, /All three questions were skipped/);
});
