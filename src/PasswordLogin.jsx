import React, { useRef, useState } from 'react';
import { useSignIn } from '@clerk/react';
import { PasswordField } from './account';
import { loginError, loginReturnUrl, loginStep } from './hostedLogin';

const labels = {
  password: 'Log in',
  forgot: 'Send reset code',
  resetCode: 'Verify reset code',
  reset: 'Set new password',
  verify: 'Verify and log in',
};

export function PasswordLogin({ modal }) {
  const { signIn } = useSignIn();
  const [step, setStep] = useState('password');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const password = step === 'password';
  const requestCode = step === 'forgot';
  const destination = loginReturnUrl(location);

  function changeStep(next) {
    setError(null);
    setStep(next);
  }

  async function run(action) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (reason) {
      setError(loginError(reason));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (error?.rejected || pending.current) return;
    const form = event.currentTarget;
    // Keep the masked password only in this input. A rejection leaves the form mounted.
    run(async () => {
      const next = await loginStep(
        signIn,
        step,
        Object.fromEntries(new FormData(form)),
        ({ decorateUrl }) => location.replace(decorateUrl(destination)),
      );
      changeStep(next);
    });
  }

  function google() {
    run(async () => {
      const callback = new URL(destination);
      callback.search = '?nh_sso=1';
      const { error } = await signIn.sso({
        strategy: 'oauth_google',
        redirectUrl: destination,
        redirectCallbackUrl: callback.href,
      });
      if (error) throw error;
    });
  }

  if (step === 'complete') return <p role="status">Opening your account…</p>;
  if (step === 'other')
    return (
      <div className="stack">
        <p>Clerk needs an additional verification step.</p>
        <button className="button green" onClick={() => modal('other')}>
          Continue verification
        </button>
      </div>
    );
  return (
    <form onSubmit={submit} onInput={() => setError(null)}>
      {password && (
        <button type="button" className="button" disabled={busy} onClick={google}>
          Continue with Google
        </button>
      )}
      <label>
        Email address
        <input
          type="email"
          name="email"
          autoComplete="username"
          required
          readOnly={busy || !(password || requestCode)}
        />
      </label>
      {(password || step === 'reset') && (
        <PasswordField
          key={step}
          label={password ? 'Password' : 'New password'}
          readOnly={busy}
          autoComplete={password ? 'current-password' : 'new-password'}
          aria-invalid={error?.rejected || undefined}
          aria-describedby={error ? 'login-error' : undefined}
        />
      )}
      {step === 'reset' && (
        <label className="suggestion">
          <input type="checkbox" name="signOut" /> Sign out of other devices
        </label>
      )}
      {(step === 'verify' || step === 'resetCode') && (
        <label>
          Enter the verification code sent to your email
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            readOnly={busy}
          />
        </label>
      )}
      {error && (
        <p className="error" id="login-error" role="alert">
          {error.message}
        </p>
      )}
      <button type="submit" className="button green" disabled={busy || error?.rejected}>
        {busy ? 'Please wait…' : labels[step]}
      </button>
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={() => changeStep(password ? 'forgot' : 'password')}
      >
        {password ? 'Forgot password?' : 'Back to log in'}
      </button>
      {password && (
        <button type="button" className="link" disabled={busy} onClick={() => modal('signup')}>
          Create an account
        </button>
      )}
    </form>
  );
}
