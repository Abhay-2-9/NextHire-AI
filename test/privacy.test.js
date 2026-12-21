import assert from 'node:assert/strict';
import test from 'node:test';
import { generate } from '../api/ai.js';
import { createRedactor } from '../api/privacy.js';

test('mask common identifiers without losing resume evidence', () => {
  const resume = [
    'Jamie Rivera',
    'jamie+jobs@example.org | +91 98765 43210 | linkedin.com/in/jamie-r',
    '42 Elm Road, Sample City',
    'DOB: 21 March 2001',
    'PAN: ABCDE1234F | Aadhaar: 2345 6789 0123',
    'Backend Developer',
    'Built 12 REST APIs in 2022-2024. Reduced latency by 30% for 12000 users.',
  ].join('\n');
  const masked = createRedactor('Jamie', resume)(resume);
  assert.doesNotMatch(masked, /Jamie|Rivera|example|98765|Elm|2001|ABCDE|6789/i);
  for (const type of ['NAME', 'EMAIL', 'PHONE', 'LINK', 'ADDRESS', 'DOB', 'ID'])
    assert.ok(masked.includes('[' + type + ']'), type);
  assert.ok(masked.endsWith(resume.slice(resume.indexOf('Backend Developer'))));
  const clean = createRedactor();
  assert.equal(clean("I'm Renée O’Neil, call (415) 555-0123"), "I'm [NAME], call [PHONE]");
  assert.equal(clean('My name is Jamie Rivera and I write Node.js'), '[NAME] and I write Node.js');
  assert.equal(clean('password: demoValue'), '[SECRET]');
  assert.equal(clean('What is the name of the project?'), 'What is the name of the project?');
  assert.equal(
    createRedactor('', 'Software Engineer\nReact')('Software Engineer'),
    'Software Engineer',
  );
});

const privateText = 'Jamie, test+tag@example.org, +1 415-555-0100';
const inputs = [
  { task: 'resume', resume: 'Jamie Rivera\n' + privateText, description: privateText },
  {
    task: 'feedback',
    role: privateText,
    questions: [privateText, 'Q2', 'Q3'],
    answers: [privateText, '', ''],
  },
  { task: 'questions', role: 'Engineer', topic: privateText },
  { task: 'roadmap', gaps: [privateText] },
  { task: 'skills', have: 'React', need: privateText },
  { task: 'mentor', question: privateText, threadId: 'internal' },
  { task: 'email', prompt: privateText, tone: 'Professional' },
];
for (const input of inputs) {
  test(input.task + ' masks outbound data while preserving the original workspace', async () => {
    const profile = {
      name: 'Jamie',
      role: 'Developer',
      goal: privateText,
      experience: privateText,
      skills: { have: 'x '.repeat(296) + 'hidden@example.com', gaps: [privateText] },
      tasks: [{ title: privateText }],
      history: [{ role: privateText }],
      mentorTurns: [{ prompt: privateText, text: 'x '.repeat(1196) + 'hidden@example.com' }],
    };
    const before = structuredClone({ profile, input });
    let calls = 0;
    await generate(
      input,
      profile,
      undefined,
      { mode: 'hosted', openRouterModel: 'openrouter/free' },
      async (_, { body }) => {
        calls++;
        assert.doesNotMatch(
          body,
          /jamie|rivera|hidden|example\.(com|org)|test\+tag|415|0100|internal/i,
        );
        const { messages, contents } = JSON.parse(body);
        const payload = JSON.parse(messages?.at(-1).content ?? contents[0].parts[0].text);
        assert.match(JSON.stringify(payload), /\[EMAIL\]/);
        if (input.task === 'mentor') {
          assert.match(messages[1].content, /\[PHONE\]/);
          assert.match(messages[2].content, /\[EMAIL\]/);
          assert.equal(payload.context.role, 'Developer');
        }
        if (input.task === 'email' && calls === 1) return new Response(null, { status: 404 });
        if (contents) {
          const text =
            input.task === 'feedback'
              ? JSON.stringify({
                  q1: { feedback: 'Good', improvement: 'More detail' },
                  priority: 'Projects',
                })
              : JSON.stringify({ suggestions: ['One', 'Two', 'Three'], source: '', rewrite: '' });
          return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
        }
        const content =
          input.task === 'email'
            ? JSON.stringify({ subject: 'Follow up', body: 'Thanks' })
            : input.task === 'skills'
              ? JSON.stringify({
                  rows: [{ skill: 'React', application: 'Practice building accessible forms.' }],
                  text: 'Test a form.',
                })
              : JSON.stringify({ items: ['One', 'Two', 'Three'] });
        return Response.json({ choices: [{ message: { content } }] });
      },
    );
    assert.equal(calls, input.task === 'email' ? 2 : 1);
    assert.deepEqual({ profile, input }, before);
  });
}
