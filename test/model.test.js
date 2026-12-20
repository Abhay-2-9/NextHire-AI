import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialProfile,
  demoProfile,
  stats,
  dayDiff,
  today,
  eventsFor,
  checkResume,
  compareSkills,
  matchesSkillInputs,
  newRoadmapTasks,
  questionsFor,
  percent,
} from '../src/model.js';

test('the demo reproduces the approved dashboard with relative dates', () => {
  const profile = demoProfile();
  assert.equal(profile.name, 'Guest');
  assert.equal(profile.jobs.length, 18);
  assert.deepEqual(stats(profile), {
    interviews: 4,
    resume: 82,
    practice: 70,
    skills: 76,
    readiness: 76,
  });
  assert.deepEqual(
    eventsFor(profile.jobs).map((j) => dayDiff(j.date)),
    [2, 4],
  );
});
test('a new demo ignores all edits from an older browser profile', () => {
  const previous = initialProfile('Old name', true);
  previous.jobs.unshift({ company: 'Personal job' });
  previous.tasks.push({ title: 'Study', done: true });
  previous.history.push({ answers: ['Private'] });
  previous.resume = { score: 40 };
  assert.deepEqual(demoProfile(previous), initialProfile('Guest', true));
});
test('simultaneous demos and signed-in workspaces have separate records', () => {
  const first = demoProfile();
  const second = demoProfile();
  const account = initialProfile('Nia');
  account.tasks.push({ title: 'Private', done: false });
  first.jobs[0].company = 'Edited';
  first.tasks.push({ title: 'Try it', done: true });
  assert.equal(second.jobs[0].company, 'Northstar');
  assert.deepEqual(second.tasks, []);
  assert.deepEqual(account.jobs, []);
  assert.deepEqual(account.tasks, [{ title: 'Private', done: false }]);
});
test('new users see an empty workspace until they run a check', () => {
  const profile = initialProfile('Nia');
  assert.deepEqual(profile.jobs, []);
  assert.equal(percent(stats(profile).readiness), '—');
  assert.equal(percent(0), '0%');
});
test('event list excludes expired and rejected jobs and sorts upcoming events by date and time', () => {
  const now = new Date(today() + 'T13:00:45');
  const schedule = [
    { date: today(1), time: '14:30' },
    { date: today(-1), time: '15:00' },
    { date: today(), time: '08:30', status: 'Rejected' },
    { date: today(1), time: '08:20' },
    { date: today(), time: '14:00' },
    { date: '' },
    { date: today(), time: '12:59' },
    { date: today(), time: '13:00' },
    { date: today(), time: '' },
  ];
  assert.deepEqual(eventsFor(schedule, now), [
    schedule[8],
    schedule[7],
    schedule[4],
    schedule[3],
    schedule[0],
  ]);
  assert.deepEqual(eventsFor(schedule, new Date(today() + 'T23:59:59')), [
    schedule[8],
    schedule[3],
    schedule[0],
  ]);
  assert.equal(dayDiff(today(380)), 380);
});
test('repeat roadmap suggestions keep completed tasks and deduplicate new titles', () => {
  const tasks = [{ title: 'Practice Jest', done: true }];
  assert.deepEqual(newRoadmapTasks(tasks, [' practice  JEST ', '  ', 'Try React', 'try react']), [
    { title: 'Try React', done: false },
  ]);
  assert.deepEqual(newRoadmapTasks(tasks, ['Practice jest']), []);
  assert.deepEqual(tasks, [{ title: 'Practice Jest', done: true }]);
});
test('resume review stores five results without storing the resume itself', () => {
  const result = checkResume('me@example.org Experience · Saved 12 hours. Skills and education');
  assert.equal(result.score, 100);
  assert.equal(result.checks.length, 5);
  assert.ok(!JSON.stringify(result).includes('me@example.org'));
  assert.equal(checkResume('Projects').score, 20);
});
test('skill coverage handles case, repetition, separators and empty requirements', () => {
  const result = compareSkills('Excel; sql', 'SQL, excel, Excel\nNegotiation');
  assert.equal(result.score, 67);
  assert.deepEqual(result.gaps, ['negotiation']);
  assert.equal(compareSkills('Excel', '').score, null);
});
test('skill results survive reordered storage and only appear for the saved inputs', () => {
  const result = compareSkills('React', 'React, Jest');
  const { gaps, have, need, score } = result;
  const reordered = { gaps, have, need, score };
  assert.equal(matchesSkillInputs(null, result), false);
  assert.equal(matchesSkillInputs(reordered, result), true);
  const saved = { ...reordered, advice: 'Write a component test.' };
  assert.equal(matchesSkillInputs(saved, result), true);
  assert.equal(matchesSkillInputs(saved, compareSkills('React, Jest', need)), false);
  assert.equal(matchesSkillInputs(saved, compareSkills(have, 'React, Git')), false);
});
test('coverage rounds exact half points up and readiness corrects older rounded scores', () => {
  const need = Array.from({ length: 40 }, (_, i) => 'skill' + i);
  const result = compareSkills(need.slice(0, 13).join(','), need.join(','));
  assert.equal(result.score, 33);
  const profile = initialProfile('Test');
  profile.skills = { ...result, score: 32 };
  assert.equal(stats(profile).readiness, 33);
});
test('readiness uses completed checks and the newest interview, counting skips correctly', () => {
  const profile = initialProfile('Priya');
  const questions = questionsFor('Team lead', 'mentoring');
  assert.match(questions[0], /Team lead/);
  assert.match(questions[1], /mentoring/);
  profile.history = [
    { questions, answers: ['example', '  ', 'result'] },
    { questions, answers: ['', '', ''] },
  ];
  profile.resume = checkResume('Skills, education and projects');
  assert.equal(stats(profile).practice, 67);
  assert.equal(stats(profile).readiness, 64);
});
test('readiness averages all three scores and updates when skill coverage changes', () => {
  const profile = initialProfile('Sam');
  profile.resume = checkResume('me@example.com Projects Skills Education');
  profile.history = [{ questions: questionsFor('Developer'), answers: ['A', 'B', 'C'] }];
  const required = 'HTML, CSS, JS, React, Git, TypeScript, REST, Jest';
  profile.skills = compareSkills('HTML, CSS, JS, React, Git', required);
  assert.deepEqual(stats(profile), {
    interviews: 0,
    resume: 80,
    practice: 100,
    skills: 63,
    readiness: 81,
  });
  profile.skills = compareSkills(profile.skills.have + ', Jest', required);
  assert.equal(stats(profile).skills, 75);
  assert.equal(stats(profile).readiness, 85);
});
