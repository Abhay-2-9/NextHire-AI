import React, { useEffect, useState } from 'react';
import interview from './assets/interview.webp';
import {
  ArrowRight,
  Clock,
  BriefcaseBusiness,
  Calendar,
  FileText,
  TrendingUp,
  Plus,
  Trash2,
} from 'lucide-react';
import { emptyJob, eventsFor, dayDiff, stats, statuses, percent } from './model';

function useUpcoming(jobs) {
  const [, refresh] = useState(0);
  useEffect(() => {
    const tick = () => refresh((n) => n + 1);
    const timer = setInterval(tick, 60000);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, []);
  return eventsFor(jobs);
}
export function Upcoming({ jobs, edit }) {
  const events = useUpcoming(jobs);
  return <Schedule events={events} edit={edit} />;
}
function Schedule({ events, edit }) {
  return (
    <section className="panel schedule">
      <h2>Upcoming</h2>
      {events.length === 0 && <p className="empty">Add an event date to a job to see it here.</p>}
      {events.map((j) => {
        const date = new Date(j.date + 'T12:00');
        return (
          <button key={j.id} onClick={() => edit(j)} className="event">
            <time dateTime={j.date}>
              <strong>{date.getDate()}</strong>
              {date.toLocaleString('en-US', { month: 'short' }).toUpperCase()}
            </time>
            <span>
              <strong>{j.event || j.status}</strong>
              {j.company}
              {j.time &&
                ' · ' +
                  new Date(j.date + 'T' + j.time).toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
            </span>
          </button>
        );
      })}
    </section>
  );
}
function JobList({ jobs, edit, recent = false }) {
  return (
    <section className="panel applications">
      {recent && (
        <h2>
          Recent applications{' '}
          <a href="#jobs">
            View all <ArrowRight />
          </a>
        </h2>
      )}
      <div className="row columns">
        <span>Company</span>
        <span>Role</span>
        <span>Status</span>
      </div>
      {!jobs.length && (
        <p className="empty">No matching jobs. Use Add job to save an application.</p>
      )}
      {jobs.map((j) => (
        <button className="row" key={j.id} onClick={() => edit(j)}>
          <strong>
            <b>{j.company[0].toUpperCase()}</b>
            {j.company}
          </strong>
          <span>{j.role}</span>
          <span>
            <em className={j.status}>{j.status}</em>
          </span>
        </button>
      ))}
    </section>
  );
}
export function Dashboard({ data, edit, practiceFor }) {
  const events = useUpcoming(data.jobs),
    next = events.find((e) => e.status === 'Interview');
  const count = next && dayDiff(next.date);
  const when = count === 0 ? 'today' : count === 1 ? 'tomorrow' : 'in ' + count + ' days';
  const { interviews, resume, readiness } = stats(data);
  const headline = data.demo ? 'Welcome!' : 'Welcome back, ' + data.name;
  const tiles = [
    [data.jobs.length, 'Applications', BriefcaseBusiness, 'jobs'],
    [interviews, 'Interview stage', Calendar, 'jobs?stage=Interview'],
    [percent(resume), 'Resume score', FileText, 'resume'],
    [percent(readiness), 'Career readiness', TrendingUp, 'readiness'],
  ];
  return (
    <div className="workspace">
      <section className="welcome">
        <img src={interview} alt="" />
        <div>
          <h1 data-word={headline} className={'stripe ' + (data.name.length > 10 ? 'long' : '')}>
            {headline}
          </h1>
          <p>
            {data.demo
              ? 'Explore NextHire with sample applications and scores.'
              : next
                ? 'Your ' + next.role.toLowerCase() + ' interview is ' + when + '.'
                : 'Get ready for your next interview.'}
          </p>
          <div className="inline">
            <button className="button green" onClick={() => practiceFor(next?.role)}>
              Start mock interview <ArrowRight />
            </button>
            <Clock />
            10 min
          </div>
        </div>
      </section>
      <div className="stats">
        {tiles.map(([n, title, Icon, p]) => (
          <a href={'#' + p} className="panel stat" key={title}>
            <div>
              <strong>{n}</strong>
              {title}
            </div>
            <Icon />
          </a>
        ))}
      </div>
      <div className="lists">
        <JobList jobs={data.jobs.slice(0, 3)} edit={edit} recent />
        <Schedule events={events.slice(0, 2)} edit={edit} />
      </div>
    </div>
  );
}
export function Jobs({ data, edit }) {
  const [stage, filter] = useState(() => {
    const requested = new URLSearchParams(location.hash.split('?')[1]).get('stage');
    return statuses.includes(requested) ? requested : '';
  });
  const [q, search] = useState('');
  const jobs = data.jobs.filter(
    (j) =>
      (!stage || j.status === stage) &&
      (j.role + ' ' + j.company).toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <div className="workspace">
      <h1>Job Tracker</h1>
      <div className="filters">
        <input
          type="search"
          aria-label="Filter applications"
          placeholder="Company or role"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select value={stage} aria-label="Filter status" onChange={(e) => filter(e.target.value)}>
          <option value="">All stages</option>
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className="button green" onClick={() => edit(emptyJob())}>
          <Plus />
          Add job
        </button>
      </div>
      <div className="lists">
        <JobList jobs={jobs} edit={edit} />
        <Upcoming jobs={data.jobs} edit={edit} />
      </div>
    </div>
  );
}
export function JobEditor({ job, data, update, close, practiceFor }) {
  const [removing, ask] = useState(false);
  function save(e) {
    e.preventDefault();
    const values = Object.fromEntries(
      [...new FormData(e.currentTarget)].map(([k, v]) => [k, v.trim()]),
    );
    if (!values.role || !values.company) return;
    const item = { ...values, id: job.id || crypto.randomUUID() };
    update({ jobs: [item, ...data.jobs.filter((j) => j.id !== job.id)] });
    close();
  }
  return (
    <form onSubmit={save}>
      {data.demo && <p>Use fictional details. Demo jobs disappear when you leave or refresh.</p>}
      <label>
        Company
        <input required pattern=".*\S.*" name="company" maxLength="80" defaultValue={job.company} />
      </label>
      <label>
        Role
        <input required pattern=".*\S.*" name="role" maxLength="100" defaultValue={job.role} />
      </label>
      <label>
        Status
        <select name="status" defaultValue={job.status}>
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        Event
        <input
          name="event"
          placeholder="Panel interview or follow up"
          maxLength="70"
          defaultValue={job.event}
        />
      </label>
      <div className="pair">
        <label>
          Date
          <input name="date" type="date" defaultValue={job.date} />
        </label>
        <label>
          Time
          <input name="time" type="time" defaultValue={job.time} />
        </label>
      </div>
      <label>
        Job description or notes
        <textarea maxLength="16000" name="notes" rows="3" defaultValue={job.notes} />
      </label>
      <div className="actions">
        <button className="button green">{data.demo ? 'Save in demo' : 'Save job'}</button>
        {job.id && (
          <button type="button" className="button" onClick={() => practiceFor(job.role)}>
            Practice for this role
          </button>
        )}
        {job.id && (
          <button
            type="button"
            className="danger"
            aria-label="Remove application"
            onClick={() => ask(true)}
          >
            <Trash2 />
          </button>
        )}
      </div>
      {removing && (
        <div className="actions">
          Delete {job.company}?
          <button
            type="button"
            className="button danger"
            onClick={() => {
              update({ jobs: data.jobs.filter((j) => j.id !== job.id) });
              close();
            }}
          >
            Delete job
          </button>
          <button type="button" onClick={() => ask(false)}>
            Cancel
          </button>
        </div>
      )}
    </form>
  );
}
