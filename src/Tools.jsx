import React, { useState } from 'react';
import { ArrowRight, Check, Trash2 } from 'lucide-react';
import { AIAction, Advice } from './AI';
import { MentorChat } from './MentorChat';
import { Motion } from './Motion';
import {
  stats,
  checkResume,
  maxRequirements,
  skillsOf,
  skillAdvice,
  matchesSkillInputs,
  newRoadmapTasks,
  percent,
  questionsFor,
  eventsFor,
  reviewMissedAnswer,
} from './model';

function feedback(answer) {
  if (!answer.trim()) return 'Skipped. Try drafting one concrete example.';
  if (answer.trim().split(/\s+/).length < 20)
    return 'Expand your answer with the situation, your action and the result.';
  if (!/\d|result|outcome|impact|improved|learned/i.test(answer))
    return 'Add a concrete result or what you learned.';
  return 'You included an outcome or number. Check that your own contribution is clear.';
}
function Review({ session, data, update }) {
  const missed = reviewMissedAnswer(session);
  return (
    <div className="stack">
      {session.questions.map((q, i) => (
        <section key={i}>
          <h3>
            {i + 1}. {q}
          </h3>
          <p className="answer">{session.answers[i]}</p>
          <p className="hint">{feedback(session.answers[i])}</p>
        </section>
      ))}
      {missed ? (
        <p role="status">
          Your answers are saved. The previous review missed an answer. Refresh feedback to review
          this interview again.
        </p>
      ) : (
        <Advice>{session.review}</Advice>
      )}
      {!data.demo && (!session.review || missed) && (
        <AIAction
          label={missed ? 'Refresh AI feedback' : 'Get AI feedback'}
          payload={{
            task: 'feedback',
            role: session.role,
            answers: session.answers,
            questions: session.questions,
          }}
          onResult={({ text }) =>
            update({
              history: data.history.map((s) => (s === session ? { ...s, review: text } : s)),
            })
          }
        />
      )}
    </div>
  );
}
function HistoryEntry({ session, data, update }) {
  // Defer Markdown and feedback controls until the entry is opened. Keep any request
  // in progress if the user collapses the entry while waiting for a reply.
  const [opened, setOpened] = useState(false);
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) setOpened(true);
      }}
    >
      <summary>
        {session.role} · {session.date}
      </summary>
      {opened && <Review session={session} data={data} update={update} />}
    </details>
  );
}
function Interview({ data, update }) {
  const [role, setRole] = useState(
    data.role || eventsFor(data.jobs)[0]?.role || data.jobs[0]?.role || '',
  );
  const [topic, setTopic] = useState('');
  const [step, next] = useState(-1),
    [answers, write] = useState(['', '', '']);
  const [questions, setQuestions] = useState([]);
  function start(items) {
    update({ role: role.trim() });
    setQuestions(items);
    next(0);
  }
  if (step < 0)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (role.trim()) {
            start(questionsFor(role.trim(), topic));
          }
        }}
      >
        <p>
          Practice three written questions in about 10 minutes.{' '}
          {data.demo
            ? 'Demo answers disappear when you leave the demo or refresh.'
            : 'Completed answers and requested feedback are saved to your account.'}
        </p>
        <label>
          Target role
          <input
            value={role}
            required
            maxLength="100"
            list="roles"
            onChange={(e) => setRole(e.target.value)}
          />
        </label>
        <datalist id="roles">
          {data.jobs.map((j) => (
            <option key={j.id} value={j.role}>
              {j.company}
            </option>
          ))}
        </datalist>
        <label>
          Focus skill (optional)
          <input
            value={topic}
            maxLength="80"
            placeholder="Prioritization"
            onChange={(e) => setTopic(e.target.value)}
          />
        </label>
        {!data.demo && (
          <AIAction
            label="Start AI interview"
            disabled={!role.trim()}
            payload={{ task: 'questions', role: role.trim(), topic }}
            onResult={({ items }) => start(items)}
          />
        )}
        <button className={data.demo ? 'button green' : 'button'} disabled={!role.trim()}>
          {data.demo ? 'Start practice' : 'Use standard questions'} <ArrowRight />
        </button>
      </form>
    );
  if (step === questions.length)
    return (
      <div className="stack">
        <h2>Interview review</h2>
        <Review session={data.history[0]} data={data} update={update} />
        <div className="actions">
          <button
            className="button"
            onClick={() => {
              write(['', '', '']);
              next(-1);
            }}
          >
            Practice again
          </button>
          <a href="#history">Practice history</a>
        </div>
      </div>
    );
  return (
    <div className="stack">
      <p>
        {role} · Question {step + 1} of {questions.length}
      </p>
      <h2 aria-live="polite">{questions[step]}</h2>
      <label>
        Your answer
        <textarea
          maxLength="4000"
          rows="8"
          value={answers[step]}
          onChange={(e) => write(answers.map((a, i) => (i === step ? e.target.value : a)))}
        />
      </label>
      <div className="actions">
        <button className="button" disabled={step === 0} onClick={() => next(step - 1)}>
          Back
        </button>
        <button
          className="button green"
          onClick={() => {
            if (step === questions.length - 1)
              update({
                history: [
                  { role, answers, questions, date: new Date().toLocaleString() },
                  ...data.history,
                ],
              });
            next(step + 1);
          }}
        >
          {step === questions.length - 1
            ? 'Finish interview'
            : answers[step].trim()
              ? 'Next question'
              : 'Skip'}
        </button>
      </div>
    </div>
  );
}
function Resume({ data, update }) {
  const [text, setText] = useState('');
  const [description, setDescription] = useState('');
  const [reviewed, setReviewed] = useState(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        const result = checkResume(text);
        if (reviewed?.text === text && reviewed.description === description)
          result.advice = reviewed.advice;
        update({ resume: result });
      }}
    >
      <p>
        {data.demo
          ? 'Try the five-point checklist with a fictional resume. Log in for an AI review.'
          : 'Use the five-point checklist or request a review from AI. Only the results are saved. Remove contact details before requesting AI advice.'}
      </p>
      <label>
        Resume text
        <textarea
          value={text}
          maxLength="12000"
          rows="8"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {!data.demo && (
        <>
          <label>
            Target job description (optional)
            <textarea
              rows="4"
              maxLength="4000"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <AIAction
            label="Review with AI"
            disabled={!text.trim()}
            payload={{ task: 'resume', resume: text, description }}
            onResult={(result) => {
              setReviewed({ text, description, advice: result.text });
              update({ resume: { ...checkResume(text), advice: result.text } });
            }}
          />
        </>
      )}
      <button className="button green" disabled={!text.trim()}>
        Run checklist
      </button>
      {data.resume ? (
        <section aria-live="polite">
          <h2>Checklist · {percent(data.resume.score)}</h2>
          {data.resume.checks.map(([label, done]) => (
            <p key={label}>
              {done ? 'Found' : 'To review'} · {label}
            </p>
          ))}
          <Advice>{data.resume.advice}</Advice>
          <a href="#gaps">Compare your skills</a>
        </section>
      ) : (
        data.demo && <p>82% is a sample score. Run the checklist to replace it.</p>
      )}
    </form>
  );
}
const ratingLabels = { match: 'Match', partial: 'Partial match', missing: 'No evidence' };
function TransferAdvice({ result }) {
  const { transfers, advice, gaps } = result;
  // Older workspaces have only a paragraph. Keep it readable until the user asks again.
  if (!transfers?.length) return <Advice>{skillAdvice(advice)}</Advice>;
  const target = gaps.length === 1 && gaps[0].length <= 40 ? gaps[0] : null;
  return (
    <section className="advice transfer-advice">
      <h3 id="transfer-title">Transferable skills</h3>
      <table className="skill-table" aria-labelledby="transfer-title">
        <thead>
          <tr>
            <th scope="col">Existing skill</th>
            <th scope="col">
              {target ? 'How it helps with ' + target : 'How it helps on the job'}
            </th>
          </tr>
        </thead>
        <tbody>
          {transfers.map(({ skill, application }, index) => (
            <tr key={index}>
              <th scope="row">{skill}</th>
              <td>{application}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {advice && (
        <p>
          <strong>Try this</strong> {advice}
        </p>
      )}
    </section>
  );
}

function Gaps({ data, update, visit, modal, saving, issue }) {
  const [have, setHave] = useState(data.skills?.have || ''),
    [need, setNeed] = useState(data.skills?.need || '');
  const [busy, setBusy] = useState(false);
  const terms = skillsOf(need);
  const overLimit = terms.length > maxRequirements;
  const result = matchesSkillInputs(data.skills, { have, need }) ? data.skills : null;
  if (data.demo)
    return (
      <div className="stack">
        <p>Log in to compare your skills with a job using AI and save your results.</p>
        <button className="button green" onClick={() => modal('login')}>
          Log in
        </button>
      </div>
    );
  return (
    <div className="stack skill-comparison">
      <p>
        Separate skills with commas or new lines. AI compares their meaning, including abbreviations
        and different names for the same skill.
      </p>
      <label>
        Your skills
        <textarea
          maxLength="4000"
          rows="3"
          value={have}
          onChange={(e) => setHave(e.target.value)}
        />
      </label>
      <label>
        Skills in the job description
        <textarea
          maxLength="4000"
          rows="3"
          value={need}
          onChange={(e) => setNeed(e.target.value)}
        />
      </label>
      {overLimit && <p role="alert">Compare up to {maxRequirements} job requirements at a time.</p>}
      <AIAction
        primary
        disabled={busy || saving || overLimit || !skillsOf(have).length || !terms.length}
        onBusy={setBusy}
        label="Compare skills"
        payload={{ task: 'compare', have, need }}
        onResult={({ assessment, score, gaps }) =>
          update({ skills: { have, need, assessment, score, gaps } })
        }
      />
      {result && !result.assessment && (
        <p>Your previous score used exact names. Select Compare skills to update it with AI.</p>
      )}
      {result?.assessment && (
        <section aria-live="polite">
          <h2>Coverage · {percent(result.score)}</h2>
          <p>
            Each match earns one point. Partial matches earn half a point. Unconfirmed skills earn
            zero.
          </p>
          <table className="skill-table skill-ratings" aria-label="Skill comparison">
            <thead>
              <tr>
                <th scope="col">Skill</th>
                <th scope="col">Match status</th>
                <th scope="col">Explanation</th>
              </tr>
            </thead>
            <tbody>
              {result.assessment.map(({ status, reason }, index) => (
                <tr key={terms[index]}>
                  <th scope="row">{terms[index]}</th>
                  <td className={status}>{ratingLabels[status]}</td>
                  <td>{reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!!result.gaps.length && (
            <button
              type="button"
              className="link"
              onClick={() => {
                const titles = result.gaps.slice(0, 50).map((s) => 'Practice ' + s.slice(0, 380));
                const tasks = newRoadmapTasks(data.tasks, titles);
                if (tasks.length) update({ tasks: [...data.tasks, ...tasks] });
                visit('plan');
              }}
            >
              Add skill gaps to roadmap <ArrowRight />
            </button>
          )}
          <AIAction
            disabled={busy || saving || !!issue}
            onBusy={setBusy}
            label="Ask AI about transferable skills"
            payload={{ task: 'skills', have, need }}
            onResult={({ rows, text }) =>
              update({ skills: { ...result, transfers: rows, advice: text } })
            }
          />
          <TransferAdvice result={result} />
        </section>
      )}
    </div>
  );
}
function Plan({ data, update }) {
  const { tasks } = data;
  const [ideas, setIdeas] = useState([]);
  const [message, notify] = useState('');
  function addTasks(titles) {
    const added = newRoadmapTasks(tasks, titles);
    if (!added.length) {
      notify(titles.length ? 'Already on your roadmap.' : 'Select at least one task.');
      return false;
    }
    update({ tasks: [...tasks, ...added] });
    notify(added.length < titles.length ? 'Added the new tasks and skipped duplicates.' : '');
    return true;
  }
  const gaps = data.skills?.gaps.slice(0, 10).map((s) => s.slice(0, 400)) || [];
  return (
    <div className="stack">
      <p>
        {tasks.filter((t) => t.done).length} of {tasks.length} tasks complete ·{' '}
        <a href="#gaps">Find skill gaps</a>
      </p>
      {!data.demo && gaps.length > 0 && (
        <>
          <AIAction
            label="Suggest a practice plan"
            payload={{ task: 'roadmap', gaps }}
            onResult={({ items }) => setIdeas(items)}
          />
          {ideas.length > 0 && (
            <form
              onChange={() => notify('')}
              onSubmit={(e) => {
                e.preventDefault();
                const selected = new FormData(e.currentTarget).getAll('idea');
                if (addTasks(selected)) setIdeas([]);
              }}
            >
              <h3>Choose tasks to add</h3>
              {ideas.map((title, i) => (
                <label className="suggestion" key={i}>
                  <input type="checkbox" name="idea" value={title} defaultChecked />
                  {title}
                </label>
              ))}
              <button className="button green">Add selected tasks</button>
            </form>
          )}
        </>
      )}
      <form
        className="actions"
        onChange={() => notify('')}
        onSubmit={(e) => {
          e.preventDefault();
          const title = e.target.elements.task.value.trim();
          if (title && addTasks([title])) e.target.reset();
        }}
      >
        <input
          required
          aria-label="New task"
          pattern=".*\S.*"
          title="Enter a task with at least one visible character."
          name="task"
          maxLength="170"
          placeholder="Practice presenting a project"
        />
        <button className="button green">Add task</button>
      </form>
      {message && <p role="status">{message}</p>}
      {tasks.map((t, i) => (
        <div key={i} className="task">
          <label>
            <input
              type="checkbox"
              checked={t.done}
              onChange={() =>
                update({
                  tasks: tasks.map((item, k) => (k === i ? { ...item, done: !item.done } : item)),
                })
              }
            />
            {t.title}
          </label>
          <button
            aria-label={'Remove ' + t.title}
            onClick={() => update({ tasks: tasks.filter((_, k) => i !== k) })}
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </div>
  );
}
function Report({ data }) {
  const s = stats(data);
  return (
    <div className="stack">
      <h2>Readiness · {percent(s.readiness)}</h2>
      <p>
        Your score averages the checks you’ve completed. Interview completion counts questions you
        answered. It doesn’t grade your answers or predict hiring chances.
      </p>
      {data.demo && <p>Demo values are examples until you run each check.</p>}
      {[
        ['resume', 'Resume checklist', s.resume],
        ['history', 'Latest interview completion', s.practice],
        ['gaps', 'Skill coverage', s.skills],
      ].map(([link, name, value]) => (
        <a className="task" key={name} href={'#' + link}>
          {name}
          <strong>{value === null ? 'Not assessed' : percent(value)}</strong>
        </a>
      ))}
    </div>
  );
}
function DemoMentor({ data }) {
  const [index, pick] = useState(0);
  const task = data.tasks.find((t) => !t.done);
  const options = [
    [
      'What should I do today?',
      task
        ? 'Start with your next task: ' + task.title
        : 'Compare your skills with one target job. Choose one requirement you can demonstrate with a real project.',
      task ? 'plan' : 'gaps',
    ],
    [
      'How can I prepare for an interview?',
      'Write a short example of a challenge you faced. Explain what you did, why you chose it and what changed.',
      'practice',
    ],
    [
      'How do I improve my resume?',
      'Choose an achievement relevant to the role. Replace a task description with your specific action and a result you can support.',
      'resume',
    ],
  ];
  return (
    <div className="stack">
      <p>Offline preview · Guided prompts use local suggestions. Live AI is not connected.</p>
      {options.map(([question], i) => (
        <button
          key={question}
          aria-pressed={i === index}
          className="button"
          onClick={() => pick(i)}
        >
          {question}
        </button>
      ))}
      <p aria-live="polite">{options[index][1]}</p>
      <a href={'#' + options[index][2]}>
        Take the next step <ArrowRight />
      </a>
    </div>
  );
}
function Preferences({ data, update, motion, modal, saving, issue }) {
  const [saved, show] = useState(false);
  return (
    <form
      onChange={() => show(false)}
      onSubmit={(e) => {
        e.preventDefault();
        const values = Object.fromEntries(new FormData(e.target));
        if (data.demo || values.name.trim()) {
          update({
            ...(!data.demo && { name: values.name.trim() }),
            role: values.role.trim(),
            experience: values.experience.trim(),
            goal: values.goal.trim(),
          });
          show(true);
        }
      }}
    >
      <p>
        {data.demo
          ? 'These details are temporary. Log in to save your preferences.'
          : 'Settings and preparation history are saved in your account. AI uses these preferences when you request advice.'}
      </p>
      {!data.demo && (
        <label>
          Name
          <input
            name="name"
            maxLength="40"
            required
            pattern=".*\S.*"
            title="Enter a name with at least one visible character."
            defaultValue={data.name}
          />
        </label>
      )}
      <label>
        Target role
        <input name="role" maxLength="100" defaultValue={data.role} />
      </label>
      <label>
        Experience
        <input
          name="experience"
          maxLength="300"
          defaultValue={data.experience || ''}
          placeholder="Two years in customer support"
        />
      </label>
      <label>
        Preparation goal
        <input
          name="goal"
          maxLength="300"
          defaultValue={data.goal || ''}
          placeholder="Prepare for a team lead interview"
        />
      </label>
      <div className="actions">
        <button className="button green">{data.demo ? 'Apply to demo' : 'Save settings'}</button>
        {saved && !saving && !issue && (
          <span role="status">
            <Check /> {data.demo ? 'Applied to demo' : 'Saved'}
          </span>
        )}
      </div>
      <Motion {...motion} />
      {data.demo && (
        <button type="button" className="link" onClick={() => modal('login')}>
          Log in
        </button>
      )}
    </form>
  );
}
import EmailWriter from './EmailWriter';
const modules = {
  email: EmailWriter,
  resume: Resume,
  practice: Interview,
  plan: Plan,
  gaps: Gaps,
  readiness: Report,
  mentor: ({ data }) => (data.demo ? <DemoMentor data={data} /> : <MentorChat data={data} />),
  settings: Preferences,
};
import { pages } from './model';
export default function Tools(props) {
  const { page, data } = props,
    Module = modules[page];
  return (
    <div className="tools">
      <h1>{pages[page]}</h1>
      {!data.demo &&
        props.hosted &&
        ['email', 'mentor', 'practice', 'history', 'plan', 'resume', 'gaps'].includes(page) && (
          <p className="provider-notice">
            AI requests share the submitted text and relevant career details with{' '}
            {['resume', 'history'].includes(page)
              ? 'Gemini'
              : page === 'practice'
                ? 'OpenRouter for questions and Gemini for feedback'
                : 'OpenRouter'}
            . NextHire masks common personal details before sending, but it can miss some. Remove
            sensitive information first.
          </p>
        )}
      <div className="panel tool">
        {page === 'history' ? (
          <div className="stack">
            {!data.history.length && <p>No interviews completed yet.</p>}
            {data.history.map((s, i) => (
              <HistoryEntry key={i} session={s} data={data} update={props.update} />
            ))}
            <a href="#practice">Start a new interview</a>
          </div>
        ) : (
          <Module {...props} />
        )}
      </div>
    </div>
  );
}
