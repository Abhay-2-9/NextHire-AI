import { z } from 'zod';
import { maxRequirements, skillsOf } from '../src/model.js';

const rating = z.strictObject({
  status: z.enum(['match', 'partial', 'missing']),
  reason: z.string().trim().min(1).max(350),
});
export const assessment = z.array(rating).min(1).max(maxRequirements);
export const transferRows = z
  .array(
    z.strictObject({
      skill: z.string().trim().min(1).max(100),
      application: z.string().trim().min(1).max(360),
    }),
  )
  .min(1)
  .max(6);

// Avoid first-person claims that could pass off a suggestion as the applicant's experience.
export const coaching = z
  .strictObject({
    rows: transferRows,
    text: z.string().trim().min(1).max(600),
  })
  .refine(({ rows }) => rows.every(({ application }) => !/\b(?:I|my|we|our)\b/i.test(application)));
export const coachingFormat = z.toJSONSchema(coaching);
delete coachingFormat.$schema;

function summarize(terms, ratings) {
  const credit = { match: 1, partial: 0.5, missing: 0 };
  const total = ratings.reduce((sum, row) => sum + credit[row.status], 0);
  return {
    score: Math.round((100 * total) / terms.length),
    gaps: terms.filter((_, i) => ratings[i].status !== 'match'),
  };
}

export function consistentSkills({ need, assessment, score, gaps }) {
  if (!assessment) return true; // Existing workspaces predate AI comparisons.
  const terms = skillsOf(need);
  if (!terms.length || terms.length !== assessment.length) return false;
  const expected = summarize(terms, assessment);
  return (
    score === expected.score &&
    gaps.length === expected.gaps.length &&
    gaps.every((gap, i) => gap === expected.gaps[i])
  );
}

export function skillComparison({ have, need }) {
  const terms = skillsOf(need);
  // Stable keys survive redaction and prevent a reordered response from shifting scores.
  const keys = terms.map((_, i) => 'r' + (i + 1));
  const requirements = Object.fromEntries(keys.map((key, i) => [key, terms[i]]));
  const schema = z.strictObject(Object.fromEntries(keys.map((key) => [key, rating])));
  const format = z.toJSONSchema(schema);
  delete format.$schema;
  return {
    input: { have, requirements },
    format,
    parse(text) {
      const content = z.string().trim().min(1).parse(text);
      const response = schema.parse(
        JSON.parse(content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')),
      );
      const ratings = keys.map((key) => response[key]);
      return { assessment: ratings, ...summarize(terms, ratings) };
    },
  };
}
