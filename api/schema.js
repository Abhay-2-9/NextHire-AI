import { z } from 'zod';
import { maxRequirements, skillsOf, statuses } from '../src/model.js';
import { assessment, consistentSkills, transferRows } from './skillComparison.js';
const required = (n) => z.string().trim().min(1).max(n);
const text = (n) => z.string().max(n);
const score = z.number().int().min(0).max(100);
const job = z.strictObject({
  id: z.uuid(),
  company: required(80),
  role: required(100),
  status: z.enum(statuses),
  date: z.union([z.literal(''), z.iso.date()]),
  time: z.union([z.literal(''), z.iso.time({ precision: -1 })]),
  event: text(70),
  notes: text(16000),
});
const interview = z.strictObject({
  role: required(100),
  date: required(100),
  questions: z.array(required(700)).length(3),
  answers: z.array(text(4000)).length(3),
  review: text(6000).optional(),
});
const fields = {
  name: required(40),
  role: text(100),
  experience: text(300),
  goal: text(300),
  jobs: z.array(job).max(1000),
  history: z.array(interview).max(500),
  tasks: z.array(z.strictObject({ title: required(400), done: z.boolean() })).max(1000),
  resume: z
    .strictObject({
      score,
      checks: z.array(z.tuple([required(160), z.boolean()])).length(5),
      advice: text(6000).optional(),
    })
    .nullable(),
  skills: z
    .strictObject({
      have: text(4000),
      need: text(4000),
      gaps: z.array(text(4000)).max(2000),
      score,
      assessment: assessment.optional(),
      transfers: transferRows.optional(),
      advice: required(6000).optional(),
    })
    .refine(consistentSkills)
    .nullable(),
};
export const changes = z.strictObject({
  revision: z.uuid(),
  patch: z
    .strictObject(fields)
    .partial()
    .refine((p) => Object.keys(p).length > 0),
});
const credentials = {
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(12).max(128),
};
export const login = z.strictObject(credentials);
export const emailInput = z.strictObject({
  prompt: required(3000),
  tone: z.enum(['Professional', 'Friendly', 'Persuasive', 'Urgent']),
});
export const register = z.strictObject({
  ...credentials,
  name: fields.name,
  role: fields.role.optional(),
});
export const mentorQuery = z.strictObject({
  threadId: z.uuid().optional(),
  before: z
    .string()
    .regex(/^[1-9]\d{0,17}$/)
    .optional(),
});
export const aiInput = z.discriminatedUnion('task', [
  z.strictObject({
    task: z.literal('mentor'),
    question: required(1500),
    threadId: z.uuid().optional(),
  }),
  z.strictObject({ task: z.literal('resume'), resume: required(12000), description: text(4000) }),
  z.strictObject({ task: z.literal('questions'), role: required(100), topic: text(80) }),
  z.strictObject({
    task: z.literal('feedback'),
    role: required(100),
    questions: interview.shape.questions,
    answers: interview.shape.answers,
  }),
  z.strictObject({
    task: z.literal('compare'),
    have: text(4000).refine((value) => skillsOf(value).length > 0),
    need: text(4000).refine((value) => {
      const count = skillsOf(value).length;
      return count > 0 && count <= maxRequirements;
    }),
  }),
  z.strictObject({
    task: z.literal('skills'),
    have: text(4000),
    need: text(4000).refine((value) => !!value.trim()),
  }),
  z.strictObject({ task: z.literal('roadmap'), gaps: z.array(required(400)).min(1).max(10) }),
]);
