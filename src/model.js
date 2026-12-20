export const statuses = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected'];
export const pages = {
  dashboard: 'Dashboard',
  jobs: 'Job Tracker',
  resume: 'Resume Lab',
  practice: 'Mock Interview',
  gaps: 'Skill Gaps',
  plan: 'Learning Roadmap',
  mentor: 'AI Mentor',
  email: 'Smart Email Writer',
  settings: 'Settings',
  history: 'Practice history',
  readiness: 'Career readiness',
};
export const today = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
};
export const dayDiff = (date) => (Date.parse(date) - Date.parse(today())) / 86400000;
export const eventsFor = (jobs, now = new Date()) =>
  jobs
    .filter((j) => {
      if (!j.date || j.status === 'Rejected') return false;
      // Dates and times in the job editor are local. Include the whole scheduled minute.
      return new Date(j.date + 'T' + (j.time || '23:59') + ':59.999') >= now;
    })
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
export const emptyJob = () => ({
  company: '',
  role: '',
  status: 'Saved',
  date: '',
  time: '',
  event: '',
  notes: '',
});
export function initialProfile(name, demo = false) {
  const jobs = demo
    ? [
        ['Northstar', 'Operations manager', 'Interview', 'Panel interview', 2, '10:00'],
        ['Atlas', 'Team lead', 'Applied', 'Follow up', 4, '14:00'],
        ['Evergreen', 'Project manager', 'Saved'],
        ['Fieldwork', 'Delivery manager', 'Applied'],
        ['Zenith', 'Team lead', 'Interview'],
        ['Juniper', 'Operations lead', 'Applied'],
        ['Slope', 'Business analyst', 'Applied'],
        ['Mainstay', 'Operations lead', 'Interview'],
        ['Onward', 'Program manager', 'Applied'],
        ['Orchid', 'Team lead', 'Rejected'],
        ['Scout', 'Project manager', 'Interview'],
        ['Bayline', 'Team lead', 'Applied'],
        ['Cedar', 'Project coordinator', 'Applied'],
        ['Copper', 'Operations manager', 'Applied'],
        ['Trellis', 'Business analyst', 'Applied'],
        ['Frame', 'Delivery lead', 'Applied'],
        ['Monarch', 'Operations lead', 'Applied'],
        ['Prospect', 'Project manager', 'Applied'],
      ].map(([company, role, status, event = '', offset, time = ''], i) => ({
        ...emptyJob(),
        id: String(i),
        company,
        role,
        status,
        event,
        date: offset ? today(offset) : '',
        time,
      }))
    : [];
  return {
    name,
    jobs,
    history: [],
    tasks: [],
    resume: null,
    skills: null,
    role: demo ? 'Operations manager' : '',
    demo,
  };
}
export function demoProfile() {
  return initialProfile('Guest', true);
}

export function stats(data) {
  const interviews = data.jobs.filter((j) => j.status === 'Interview').length;
  const resume = data.resume?.score ?? (data.demo ? 82 : null);
  const latest = data.history[0];
  const practice = latest
    ? Math.round((100 * latest.answers.filter((a) => a.trim()).length) / latest.questions.length)
    : data.demo
      ? 70
      : null;
  const skills = data.skills
    ? compareSkills(data.skills.have, data.skills.need).score
    : data.demo
      ? 76
      : null;
  const scores = [resume, practice, skills].filter((n) => n !== null);
  const readiness = scores.length
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;
  return { interviews, resume, practice, skills, readiness };
}
export function checkResume(text) {
  const checks = [
    ['Include a contact email', /\S+@\S+\.\S+/.test(text)],
    ['Include experience or project work', /experience|projects?|internship|volunteer/i.test(text)],
    ['List your skills', /skills|technologies|competencies|tools/i.test(text)],
    [
      'Include education or training',
      /education|university|college|certificat|training|degree/i.test(text),
    ],
    [
      'Quantify an outcome',
      /\d+(\.\d+)?\s*(%|x\b|hours|days|people|users|clients|teams|customers)/i.test(text),
    ],
  ];
  return { checks, score: checks.filter((c) => c[1]).length * 20 };
}
export const skillsOf = (text) => [
  ...new Set(
    text
      .split(/[,;\n]/)
      .map((s) => s.toLowerCase().trim())
      .filter(Boolean),
  ),
];
export function compareSkills(have, need) {
  const known = new Set(skillsOf(have)),
    required = skillsOf(need);
  const gaps = required.filter((s) => !known.has(s));
  return {
    have,
    need,
    gaps,
    score: required.length
      ? Math.round((100 * (required.length - gaps.length)) / required.length)
      : null,
  };
}
// Keep existing tasks and their completion state when adding suggestions a second time.
export function newRoadmapTasks(tasks, titles) {
  const key = (title) => title.trim().replace(/\s+/g, ' ').toLowerCase();
  const seen = new Set(tasks.map((task) => key(task.title)));
  const added = [];
  for (const title of titles) {
    const normalized = key(title);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    added.push({ title: title.trim(), done: false });
  }
  return added;
}
// PostgreSQL may reorder JSON object keys. Advice belongs to the exact input pair.
export function matchesSkillInputs(saved, { have, need }) {
  return saved?.have === have && saved?.need === need;
}
// The comparison owns the totals. Avoid repeating a model's conflicting total,
// including in advice saved before the model received the exact list of gaps.
export function skillAdvice(text) {
  return text?.replace(
    /\ball (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten) ((?:unconfirmed|unlisted|missing) (?:areas|skills|requirements))\b/gi,
    (phrase, label) => (phrase.startsWith('A') ? 'These ' : 'these ') + label,
  );
}
// Older free-text reviews sometimes labelled short answers as skipped.
export function reviewMissedAnswer({ review, answers }) {
  return (
    !!review &&
    answers.some(
      (answer, index) =>
        answer.trim() &&
        new RegExp(
          '\\b(?:question|q)\\s*' +
            (index + 1) +
            '\\b[\\s:.*·–—-]*(?:was\\s+)?(?:skipped|unanswered)\\b',
          'i',
        ).test(review),
    )
  );
}
export function questionsFor(role, topic) {
  return [
    'What experience prepares you for the ' + role + ' role?',
    topic
      ? 'Tell me about a time you used ' + topic + '. How did you measure the result?'
      : 'Tell me about a time two teams needed the same resource. How did you decide what to do first?',
    'What would you prioritize during your first month as ' + role + ', and why?',
  ];
}
export const percent = (n) => (n == null ? '—' : n + '%');
