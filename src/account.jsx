import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { demoProfile } from './model';

export const AccountScope = createContext(null);

export function useRequest() {
  const accountId = useContext(AccountScope);
  return useCallback((path, body, signal) => request(path, body, signal, accountId), [accountId]);
}

export async function request(path, body, signal, accountId) {
  let response;
  try {
    response = await fetch('/api/' + path, {
      method: body === undefined ? 'GET' : path === 'workspace' ? 'PATCH' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-NextHire': '1',
        ...(accountId && { 'X-NextHire-Account': accountId }),
      },
      body: JSON.stringify(body),
      signal,
      cache: 'no-store',
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw Error('Cannot reach the NextHire server. Check the connection and try again.');
  }
  const result = await response.json().catch(() => null);
  if (!result || !response.ok)
    throw Object.assign(Error(result?.error || 'The NextHire API is unavailable.'), {
      status: response.status,
    });
  return result;
}

export function useAccount(clerk) {
  const request = useRequest();
  const [account, setAccount] = useState(null);
  const [loading, wait] = useState(true);
  const [issue, warn] = useState('');
  const [saving, mark] = useState(false);
  // Guest work lives only in this mounted workspace. Never restore older browser copies.
  const [demo, setDemo] = useState(demoProfile);
  const resetDemo = useCallback(() => setDemo(demoProfile()), []);
  const current = useRef(null);
  function enter(session) {
    if (session) resetDemo();
    current.current = session && { ...session, queue: [], busy: false };
    setAccount(session);
    mark(false);
    warn('');
    wait(false);
  }
  async function restore() {
    wait(true);
    try {
      if (clerk && !clerk.userId) {
        enter(null);
        return;
      }
      const { session } = await request('session');
      if (clerk) {
        if (session?.accountId !== clerk.userId)
          throw Error('Unable to load the signed-in account. Please try again.');
        session.email = clerk.email || 'Clerk account';
      }
      enter(session);
    } catch (error) {
      warn(error.message);
      wait(false);
    }
  }
  useEffect(() => {
    restore();
  }, []);
  useEffect(() => {
    const onExit = (e) => {
      if (current.current?.queue.length) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener('beforeunload', onExit);
    return () => window.removeEventListener('beforeunload', onExit);
  }, []);
  async function sync() {
    const state = current.current;
    if (!state || state.busy) return;
    state.busy = true;
    mark(true);
    warn('');
    try {
      while (state.queue.length && state === current.current) {
        const response = await request('workspace', {
          revision: state.revision,
          patch: state.queue[0],
        });
        state.revision = response.revision;
        state.queue.shift();
      }
    } catch (error) {
      if (state === current.current) warn('Changes were not saved. ' + error.message);
    } finally {
      state.busy = false;
      if (state === current.current) mark(false);
    }
  }
  function update(patch) {
    if (!account) {
      setDemo((previous) => ({ ...previous, ...patch }));
      return;
    }
    const state = current.current;
    if (!state || state.email !== account.email) return;
    state.data = { ...state.data, ...patch };
    setAccount({ ...account, data: state.data });
    state.queue.push(patch);
    sync();
  }
  async function logout() {
    if (
      current.current?.queue.length &&
      !window.confirm('Some edits are unsaved. Log out and discard those edits?')
    )
      return false;
    if (clerk) await clerk.logout();
    else await request('logout', {});
    enter(null);
    return true;
  }
  return {
    data: account?.data || demo,
    resetDemo,
    email: account?.email,
    update,
    loading,
    saving,
    issue,
    enter,
    logout,
    retry: account ? sync : restore,
  };
}
export function PasswordField({ label = 'Password', ...props }) {
  const id = React.useId();
  const [visible, setVisible] = useState(false);
  const action = visible ? 'Hide password' : 'Show password';
  return (
    <div className="password-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-control">
        <input {...props} id={id} name="password" type={visible ? 'text' : 'password'} required />
        <button
          type="button"
          aria-label={action}
          title={action}
          aria-controls={id}
          onClick={() => setVisible((shown) => !shown)}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export function Credentials({ signup, modal, onSuccess, preview }) {
  const [error, warn] = useState('');
  const [rejected, setRejected] = useState(false);
  const [working, wait] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (working || rejected) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    wait(true);
    warn('');
    try {
      onSuccess(await request(signup ? 'register' : 'login', values));
    } catch (e) {
      warn(e.message);
      setRejected(!signup && e.status === 401);
      wait(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      onInput={() => {
        setRejected(false);
        warn('');
      }}
    >
      <p>
        {signup
          ? 'Create a local workspace on this computer for your applications and interview practice.'
          : 'Continue on this computer with your saved applications and practice history.'}
      </p>
      {signup && (
        <>
          <label>
            Your name
            <input name="name" autoComplete="name" required maxLength="40" pattern=".*\S.*" />
          </label>
          <label>
            Target role (optional)
            <input name="role" maxLength="100" placeholder="Operations manager" />
          </label>
        </>
      )}
      <label>
        Email
        <input name="email" type="email" autoComplete="username" required maxLength="254" />
      </label>
      <PasswordField
        minLength="12"
        maxLength="128"
        autoComplete={signup ? 'new-password' : 'current-password'}
      />
      {signup && (
        <small>Use at least 12 characters. This local server has no email recovery.</small>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button disabled={working || rejected} className="button green">
        {working ? 'Please wait…' : signup ? 'Create account' : 'Log in'}
      </button>
      <button
        disabled={working}
        type="button"
        className="link"
        onClick={() => modal(signup ? 'login' : 'signup')}
      >
        {signup ? 'Already registered? Log in' : 'Create an account'}
      </button>
      <button disabled={working} type="button" className="button" onClick={preview}>
        Explore the dashboard
      </button>
    </form>
  );
}
