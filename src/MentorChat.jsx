import React, { useEffect, useRef, useState } from 'react';
import { History, Plus, Sparkles } from 'lucide-react';
import { useRequest } from './account';
import { AIText } from './AI';

const starters = [
  'What should I practice today?',
  'How do I explain a career change?',
  'Help me prepare for my next interview.',
];
const empty = { items: [], next: null };
const stamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function MentorChat({ data }) {
  const request = useRequest();
  const [threads, setThreads] = useState(null);
  const [threadId, select] = useState();
  const [turns, setTurns] = useState(empty);
  const [question, write] = useState('');
  const [busy, setBusy] = useState('loading');
  const [error, warn] = useState('');
  const active = useRef(null);
  const composer = useRef(null);
  const latest = useRef(null);

  function historyPage(id, before, signal) {
    const params = new URLSearchParams();
    if (id) params.set('threadId', id);
    if (before) params.set('before', before);
    return request('mentor/history?' + params, undefined, signal);
  }

  async function run(action, work) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(action);
    warn('');
    try {
      await work(controller.signal);
    } catch (e) {
      if (!controller.signal.aborted) warn(e.message);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy('');
      }
    }
  }

  async function openThread(id, signal) {
    const page = id ? await historyPage(id, null, signal) : empty;
    if (signal.aborted) return;
    select(id);
    setTurns({ ...page, items: [...page.items].reverse() });
    setThreads(null);
    write('');
  }
  function restore() {
    return run('loading', async (signal) => {
      const page = await historyPage(null, null, signal);
      if (signal.aborted) return;
      await openThread(page.items[0]?.threadId, signal);
    });
  }
  useEffect(() => {
    restore();
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, []);

  function toggleHistory() {
    if (threads) return setThreads(null);
    // A reply may have been saved in another tab or after a connection dropped.
    run('loading', async (signal) => {
      const page = await historyPage(null, null, signal);
      if (!signal.aborted) setThreads(page);
    });
  }
  function loadOlder(chats) {
    run('loading', async (signal) => {
      if (chats) {
        const page = await historyPage(null, threads.next, signal);
        setThreads({ ...page, items: [...threads.items, ...page.items] });
      } else {
        const page = await historyPage(threadId, turns.next, signal);
        setTurns({ ...page, items: [...page.items.reverse(), ...turns.items] });
      }
    });
  }
  function send(event) {
    event.preventDefault();
    if (!question.trim() || busy) return;
    run('sending', async (signal) => {
      setThreads(null);
      const turn = await request('ai', { task: 'mentor', question, threadId }, signal);
      if (signal.aborted) return;
      select(turn.threadId);
      setTurns({ ...turns, items: [...turns.items, turn] });
      write('');
      requestAnimationFrame(() => latest.current?.scrollIntoView({ block: 'start' }));
    });
  }

  return (
    <div className="stack mentor">
      <div className="actions mentor-toolbar">
        <button
          className="button"
          disabled={!!busy}
          aria-expanded={!!threads}
          onClick={toggleHistory}
        >
          <History />
          Conversation history
        </button>
        <button
          className="button"
          disabled={!!busy}
          onClick={() => run('loading', (signal) => openThread(undefined, signal))}
        >
          <Plus />
          New chat
        </button>
      </div>
      {threads && (
        <nav aria-label="Conversation history" className="mentor-list">
          {!threads.items.length && <p>No saved conversations yet.</p>}
          {threads.items.map((t) => (
            <button
              key={t.threadId}
              aria-current={t.threadId === threadId ? 'true' : undefined}
              disabled={!!busy}
              onClick={() => run('loading', (signal) => openThread(t.threadId, signal))}
            >
              <span>{t.prompt}</span>
              <small>
                {stamp.format(new Date(t.updated))} · {t.turns}{' '}
                {t.turns === 1 ? 'reply' : 'replies'}
              </small>
            </button>
          ))}
          {threads.next && (
            <button className="link" disabled={!!busy} onClick={() => loadOlder(true)}>
              Older conversations
            </button>
          )}
        </nav>
      )}
      {busy === 'loading' && <p role="status">Loading conversations…</p>}
      {turns.next && (
        <button className="link" disabled={!!busy} onClick={() => loadOlder(false)}>
          Show earlier messages
        </button>
      )}
      <div className="mentor-turns" aria-live="polite">
        {turns.items.map((turn, index) => (
          <article key={turn.id} ref={index === turns.items.length - 1 ? latest : null}>
            <div className="mentor-question">
              <small>
                You ·{' '}
                <time dateTime={turn.created_at}>{stamp.format(new Date(turn.created_at))}</time>
              </small>
              <p>{turn.prompt}</p>
            </div>
            <h3>
              <Sparkles /> AI Mentor
            </h3>
            <AIText>{turn.text}</AIText>
          </article>
        ))}
      </div>
      {!threadId && !busy && (
        <div className="actions">
          {starters.map((q) => (
            <button
              key={q}
              className="button"
              onClick={() => {
                write(q);
                composer.current?.focus();
              }}
            >
              {q}
            </button>
          ))}
        </div>
      )}
      {error && (
        <div role="alert" className="error">
          {error}{' '}
          {!threads && !threadId && !question && (
            <button className="link" onClick={restore}>
              Retry
            </button>
          )}
        </div>
      )}
      <form onSubmit={send}>
        <label>
          {threadId ? 'Follow-up question' : 'Your question'}
          <textarea
            ref={composer}
            rows={3}
            maxLength={1500}
            value={question}
            disabled={!!busy}
            onChange={(e) => write(e.target.value)}
            placeholder={
              threadId
                ? 'Ask about this advice…'
                : 'How can I prepare for a ' + (data.role || 'new') + ' role?'
            }
          />
        </label>
        <div className="actions">
          {busy === 'sending' ? (
            <>
              <span role="status">Working on your reply…</span>
              <button type="button" className="link" onClick={() => active.current?.abort()}>
                Cancel
              </button>
            </>
          ) : (
            <button
              type="submit"
              className="button ai-button"
              disabled={!!busy || !question.trim()}
            >
              <Sparkles />
              Ask AI Mentor
            </button>
          )}
          <small>
            Chats are saved to your account. Follow-ups use up to four recent exchanges in this
            chat.
          </small>
        </div>
      </form>
    </div>
  );
}
