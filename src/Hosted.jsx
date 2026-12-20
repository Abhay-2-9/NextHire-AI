import React, { useEffect, useRef, useState } from 'react';
import { ClerkProvider, HandleSSOCallback, useClerk, useAuth, useUser } from '@clerk/react';
import { AccountScope, request } from './account';
import { beginLogin, loginReturnUrl } from './hostedLogin';
import { PasswordLogin } from './PasswordLogin';

const loginText = {
  signIn: {
    password: {
      subtitle: 'Use your NextHire password. If you can’t remember it, choose “Forgot password?”.',
    },
  },
  unstable__errors: {
    form_password_incorrect:
      'That password didn’t match. Check your saved password or choose “Forgot password?” to reset it.',
    form_password_or_identifier_incorrect:
      'The email or password didn’t match. Check the email or choose “Forgot password?” to reset your password.',
  },
};

function Workspace({ App, preview }) {
  const clerk = useClerk();
  const { isLoaded, userId } = useAuth();
  const { user, isLoaded: loadedUser } = useUser();
  const checking = useRef(false);
  const [error, setError] = useState('');
  const returning = new URLSearchParams(location.search).get('nh_login') === '1';
  useEffect(() => {
    if (!returning || !userId || !isLoaded || !loadedUser) return;
    const url = new URL(location.href);
    url.searchParams.delete('nh_review');
    url.searchParams.delete('nh_login');
    history.replaceState(history.state, '', url);
  }, [returning, userId, isLoaded, loadedUser]);
  if (!isLoaded || !loadedUser)
    return (
      <div className="loading" role="status">
        Opening your account…
      </div>
    );
  async function open(mode) {
    if (checking.current) return;
    checking.current = true;
    setError('');
    try {
      return await beginLogin(
        mode,
        location,
        () => request('session'),
        clerk,
        (url) => location.replace(url),
      );
    } catch {
      setError('Could not check your session. Check your connection and try again.');
    } finally {
      checking.current = false;
    }
  }
  if (new URLSearchParams(location.search).has('nh_sso')) {
    const destination = loginReturnUrl(location);
    return (
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => location.replace(decorateUrl(destination))}
        navigateToSignIn={() => clerk.openSignIn({ forceRedirectUrl: destination })}
        navigateToSignUp={() => clerk.openSignUp({ forceRedirectUrl: destination })}
      />
    );
  }
  if (returning && !userId)
    return (
      <div className="loading">
        <div className="stack">
          <p role="alert">Your sign-in has not reached this tab. Reload to reconnect.</p>
          <button className="button green" onClick={() => location.reload()}>
            Reload
          </button>
          <a href={location.pathname + location.hash}>Return to NextHire</a>
        </div>
      </div>
    );
  return (
    <AccountScope.Provider value={userId}>
      <App
        preview={preview}
        key={userId || 'guest'}
        clerk={{
          open,
          Login: PasswordLogin,
          userId,
          error,
          email: user?.primaryEmailAddress?.emailAddress,
          logout: () => clerk.signOut({ redirectUrl: location.origin + '/' }),
        }}
      />
    </AccountScope.Provider>
  );
}
export default function Hosted({ publishableKey, App, preview }) {
  return (
    <ClerkProvider publishableKey={publishableKey} localization={loginText}>
      <Workspace App={App} preview={preview} />
    </ClerkProvider>
  );
}
