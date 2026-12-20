// A hash-only redirect can leave a guest tab mounted after Clerk signs in.
// Change the document URL, keeping the requested tool as the destination.
export function loginReturnUrl({ origin, pathname, hash }) {
  const url = new URL(origin);
  url.pathname = pathname;
  url.searchParams.set('nh_login', '1');
  url.hash = !hash || hash === '#home' ? '#dashboard' : hash;
  return url.href;
}

export async function beginLogin(mode, url, requestSession, clerk, navigate) {
  const forceRedirectUrl = loginReturnUrl(url);
  // Clerk may finish signing in in another tab while the guest view is still mounted.
  if (clerk.session?.status === 'active') return navigate(forceRedirectUrl);
  const { session } = await requestSession();
  // A redirect only refreshes the view. The API still checks the actual signed-in account.
  if (session?.accountId || clerk.session?.status === 'active') return navigate(forceRedirectUrl);
  if (mode === 'signup')
    return clerk.openSignUp({ forceRedirectUrl, signInForceRedirectUrl: forceRedirectUrl });
  if (mode === 'other')
    return clerk.openSignIn({ forceRedirectUrl, signUpForceRedirectUrl: forceRedirectUrl });
  return 'password';
}

export function loginError(error) {
  const reason = error?.errors?.[0] || error;
  if (
    [
      'form_password_incorrect',
      'form_password_or_identifier_incorrect',
      'form_identifier_not_found',
    ].includes(reason?.code)
  ) {
    return {
      rejected: true,
      message: 'Incorrect email or password. Check your details and try again.',
    };
  }
  return {
    rejected: false,
    message: reason?.longMessage || 'Could not sign in. Check your connection and try again.',
  };
}

// Only a successful Clerk result can advance the form or activate a session.
export async function loginStep(signIn, step, fields, navigate) {
  async function check(operation) {
    const { error } = await operation;
    if (error) throw error;
  }
  switch (step) {
    case 'password':
      await check(
        signIn.password({ emailAddress: fields.email.trim(), password: fields.password }),
      );
      break;
    case 'forgot':
      await check(signIn.create({ identifier: fields.email.trim() }));
      await check(signIn.resetPasswordEmailCode.sendCode());
      return 'resetCode';
    case 'resetCode':
      await check(signIn.resetPasswordEmailCode.verifyCode({ code: fields.code.trim() }));
      break;
    case 'reset':
      await check(
        signIn.resetPasswordEmailCode.submitPassword({
          password: fields.password,
          signOutOfOtherSessions: !!fields.signOut,
        }),
      );
      break;
    case 'verify':
      await check(signIn.mfa.verifyEmailCode({ code: fields.code.trim() }));
      break;
    default:
      throw Error('Unknown sign-in step');
  }
  if (signIn.status === 'complete') {
    await check(signIn.finalize({ navigate }));
    return 'complete';
  }
  if (signIn.status === 'needs_new_password') return 'reset';
  if (
    ['needs_client_trust', 'needs_second_factor'].includes(signIn.status) &&
    signIn.supportedSecondFactors.some((factor) => factor.strategy === 'email_code')
  ) {
    await check(signIn.mfa.sendEmailCode());
    return 'verify';
  }
  return 'other';
}
