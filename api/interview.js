import { z } from 'zod';

// Each key refers to the original question number, even when a middle answer is empty.
export function interviewReview({ role, questions, answers }) {
  const entries = {};
  const fields = {};
  const item = z.strictObject({ feedback: z.string(), improvement: z.string() });
  answers.forEach((answer, index) => {
    if (!answer.trim()) return;
    const key = 'q' + (index + 1);
    entries[key] = { question: questions[index], answer: answer.trim() };
    fields[key] = item;
  });
  const schema = z.strictObject({ ...fields, priority: z.string() });
  const format = z.toJSONSchema(schema);
  delete format.$schema;

  function comment(value) {
    const text = value.trim();
    if (
      !text ||
      text.length > 750 ||
      /\b(?:skipped|unanswered|no (?:answer|response) (?:was )?(?:given|provided|submitted))\b/i.test(
        text,
      )
    )
      throw new SyntaxError('Missing feedback for a submitted answer');
    return text;
  }

  function parse(text) {
    const result = schema.parse(JSON.parse(text));
    const sections = answers.map((answer, index) => {
      const label = 'Question ' + (index + 1);
      if (!answer.trim()) return label + ' · Skipped';
      const review = result['q' + (index + 1)];
      return (
        label + '\n' + comment(review.feedback) + '\nTry this next: ' + comment(review.improvement)
      );
    });
    sections.push('Practice priority: ' + comment(result.priority));
    return { text: sections.join('\n\n') };
  }

  return { input: { role, entries }, format, parse, empty: !Object.keys(entries).length };
}
