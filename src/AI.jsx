import React, { useEffect, useRef, useState } from 'react';
import { useRequest } from './account';
import { Sparkles } from 'lucide-react';
import Markdown from 'react-markdown';

// Treat replies as untrusted text. Keep formatting, without HTML, links or remote images.
const allowed = [
  'p',
  'strong',
  'em',
  'code',
  'pre',
  'ul',
  'ol',
  'li',
  'blockquote',
  'br',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
];
export function AIText({ children }) {
  return (
    <div className="ai-text">
      <Markdown
        skipHtml
        allowedElements={allowed}
        unwrapDisallowed
        components={{ h1: 'h3', h2: 'h3' }}
      >
        {children}
      </Markdown>
    </div>
  );
}

export function AIAction({
  payload,
  label,
  onResult,
  disabled = false,
  endpoint = 'ai',
  primary = false,
  onBusy,
}) {
  const request = useRequest();
  const [busy, setBusy] = useState(false);
  const [error, warn] = useState('');
  const controller = useRef(null);
  const key = JSON.stringify(payload);
  useEffect(() => {
    warn('');
    return () => controller.current?.abort();
  }, [key]);
  async function ask() {
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    onBusy?.(true);
    warn('');
    try {
      const result = await request(endpoint, payload, abort.signal);
      if (!abort.signal.aborted) onResult(result);
    } catch (e) {
      if (!abort.signal.aborted) warn(e.message);
    } finally {
      if (controller.current === abort) {
        setBusy(false);
        onBusy?.(false);
      }
    }
  }
  return (
    <div className="ai-action">
      {busy ? (
        <>
          <span role="status">Working with AI… Some replies take over a minute.</span>
          <button className="link" type="button" onClick={() => controller.current?.abort()}>
            Cancel
          </button>
        </>
      ) : (
        <button
          className={primary ? 'button green' : 'button ai-button'}
          type="button"
          disabled={disabled}
          onClick={ask}
        >
          <Sparkles />
          {label}
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function Advice({ children }) {
  return children ? (
    <section className="advice" aria-live="polite">
      <h3>AI suggestions</h3>
      <AIText>{children}</AIText>
    </section>
  ) : null;
}
