import React, { useEffect, useState } from 'react';
import { Copy, Check, Mail } from 'lucide-react';
import { useRequest } from './account';
import { AIAction } from './AI';
import './email.css';

const tones = [
  ['Professional', 'Formal and precise'],
  ['Friendly', 'Warm and casual'],
  ['Persuasive', 'Sales-oriented'],
  ['Urgent', 'Time-sensitive'],
];
function CopyText({ text, label }) {
  const [status, set] = useState('');
  useEffect(() => {
    set('');
  }, [text]);
  useEffect(() => {
    if (!status) return;
    const id = setTimeout(() => set(''), 2500);
    return () => clearTimeout(id);
  }, [status]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      set('Copied');
    } catch {
      set('Select the text to copy it manually.');
    }
  }
  return (
    <button
      type="button"
      disabled={!text.trim()}
      className="link"
      onClick={copy}
      aria-live="polite"
    >
      {status === 'Copied' ? <Check /> : <Copy />}
      {status || label}
    </button>
  );
}
function Draft({ content }) {
  const [subject, setSubject] = useState(content.subject);
  const [body, setBody] = useState(content.body);
  return (
    <div className="stack">
      <div className="actions">
        <h3>Generated email</h3>
        <CopyText text={'Subject: ' + subject + '\n\n' + body} label="Copy email" />
      </div>
      <label>
        Subject
        <input value={subject} onChange={(e) => setSubject(e.target.value)} />
      </label>
      <CopyText text={subject} label="Copy subject" />
      <label>
        Message
        <textarea rows="9" value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <CopyText text={body} label="Copy message" />
      <small>History keeps the original draft. Copy your edits before leaving.</small>
    </div>
  );
}
function EmailHistory() {
  const request = useRequest();
  const [page, setPage] = useState(1);
  const [result, show] = useState(null);
  const [issue, warn] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const cancel = new AbortController();
    show(null);
    warn('');
    request('user/history?type=email&page=' + page + '&limit=3', undefined, cancel.signal)
      .then((value) => {
        if (!cancel.signal.aborted) show(value);
      })
      .catch((error) => {
        if (!cancel.signal.aborted) warn(error.message);
      });
    return () => cancel.abort();
  }, [page, attempt, request]);
  return (
    <section className="stack email-history">
      <h2>Email history</h2>
      {issue ? (
        <p role="alert">
          {issue}{' '}
          <button className="link" onClick={() => retry((n) => n + 1)}>
            Retry
          </button>
        </p>
      ) : !result ? (
        <p role="status">Loading drafts…</p>
      ) : result.items.length === 0 ? (
        <p>Your drafts will appear here.</p>
      ) : (
        result.items.map((item) => (
          <details key={item.id}>
            <summary>
              {item.content.subject} · {item.content.tone} ·{' '}
              {new Date(item.created_at).toLocaleString()}
            </summary>
            <p>{item.prompt}</p>
            <Draft content={item.content} />
          </details>
        ))
      )}
      {result?.totalPages > 1 && (
        <div className="actions">
          <button className="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>
            Page {page} of {result.totalPages}
          </span>
          <button
            className="button"
            disabled={page >= result.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
export default function EmailWriter({ data, modal }) {
  const [prompt, write] = useState('');
  const [tone, pick] = useState('Professional');
  const [draft, setDraft] = useState(null);
  const [version, refresh] = useState(0);
  if (data.demo)
    return (
      <div className="stack">
        <h2>Draft an email</h2>
        <p>Sign in to generate an email and keep your drafts in your account.</p>
        <button className="button green" onClick={() => modal('login')}>
          Log in
        </button>
      </div>
    );
  return (
    <div className="stack">
      <div className="email-grid">
        <div className="stack">
          <h2>The situation</h2>
          <label>
            What is the email about?
            <textarea
              maxLength="3000"
              rows="5"
              value={prompt}
              onChange={(e) => write(e.target.value)}
              placeholder="Thank the recruiter for Tuesday’s call and ask about next steps."
            />
          </label>
          <fieldset>
            <legend>Tone</legend>
            {tones.map(([name, hint]) => (
              <label key={name}>
                <input
                  type="radio"
                  name="tone"
                  checked={tone === name}
                  onChange={() => pick(name)}
                />
                <span>
                  {name}
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <AIAction
            endpoint="ai/generate-email"
            label="Generate email"
            disabled={!prompt.trim()}
            payload={{ tone, prompt }}
            onResult={({ content }) => {
              setDraft(content);
              refresh((v) => v + 1);
            }}
          />
          <small>Drafts are saved to your account. NextHire never sends email.</small>
        </div>
        <div className="email-result">
          {draft ? (
            <Draft key={version} content={draft} />
          ) : (
            <div className="empty">
              <Mail />
              <p>Your subject and message will appear here.</p>
            </div>
          )}
        </div>
      </div>
      <EmailHistory key={version} />
    </div>
  );
}
