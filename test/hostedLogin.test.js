import test from 'node:test';
import assert from 'node:assert/strict';
import { beginLogin, loginError, loginReturnUrl, loginStep } from '../src/hostedLogin.js';

const email = new URL('http://127.0.0.1:5183/#email');
test('login ignores legacy demo transfer links and keeps the selected tool', () => {
  const old = new URL('/?nh_review=old#jobs', email);
  assert.equal(loginReturnUrl(old), 'http://127.0.0.1:5183/?nh_login=1#jobs');
});
test('a stale guest view reconnects through a new document without another credential prompt', async () => {
  const session = { accountId: 'existing' };
  const next = await beginLogin(
    'login',
    email,
    async () => ({ session }),
    {},
    (url) => url,
  );
  assert.equal(next, 'http://127.0.0.1:5183/?nh_login=1#email');
  assert.equal(new URL(next).origin, email.origin);
  assert.equal(new URL(loginReturnUrl(new URL('/#home', email))).hash, '#dashboard');
  assert.equal(
    new URL(loginReturnUrl(new URL('/#jobs?stage=Saved', email))).hash,
    '#jobs?stage=Saved',
  );
});

test('an active Clerk session before or during the session check never opens a second prompt', async () => {
  for (const alreadyActive of [true, false]) {
    const clerk = {
      session: alreadyActive ? { status: 'active' } : null,
      openSignIn: () => assert.fail('Unexpected second password prompt'),
    };
    const destination = await beginLogin(
      'login',
      email,
      async () => {
        assert.equal(alreadyActive, false);
        clerk.session = { status: 'active' };
        return { session: null };
      },
      clerk,
      (url) => url,
    );
    assert.equal(destination, loginReturnUrl(email));
  }
});

test('signed-out users get the inline login and other Clerk methods preserve the tool', async () => {
  const guest = async () => ({ session: null });
  const clerk = { openSignIn: (opts) => opts, openSignUp: (opts) => opts };
  const url = loginReturnUrl(email);
  assert.equal(await beginLogin('login', email, guest, clerk), 'password');
  assert.deepEqual(await beginLogin('other', email, guest, clerk), {
    forceRedirectUrl: url,
    signUpForceRedirectUrl: url,
  });
  assert.deepEqual(await beginLogin('signup', email, guest, clerk), {
    forceRedirectUrl: url,
    signInForceRedirectUrl: url,
  });
  await assert.rejects(
    beginLogin(
      'login',
      email,
      async () => {
        throw Error('offline');
      },
      clerk,
    ),
    /offline/,
  );
});

test('a rejected password stops after one attempt even if Clerk still has a previous status', async () => {
  const error = { errors: [{ code: 'form_password_incorrect' }] };
  let attempts = 0;
  const signIn = {
    status: 'complete',
    password: async () => {
      attempts++;
      return { error };
    },
    finalize: () => assert.fail('Rejected sign-in must not start a session'),
  };
  await assert.rejects(
    loginStep(signIn, 'password', { email: 'test@example.com', password: 'wrong' }),
    (reason) => reason === error && loginError(reason).rejected,
  );
  assert.equal(attempts, 1);
  assert.equal(loginError({ code: 'form_password_or_identifier_incorrect' }).rejected, true);
  assert.equal(loginError(Error('offline')).rejected, false);
});

test('a corrected submission sends the exact password and finalizes only once', async () => {
  let sessions = 0;
  const signIn = {
    password: async (input) => {
      assert.deepEqual(input, { emailAddress: 'test@example.com', password: ' keep spaces ' });
      signIn.status = 'complete';
      return { error: null };
    },
    finalize: async ({ navigate }) => {
      navigate();
      return { error: null };
    },
  };
  const fields = { email: ' test@example.com ', password: ' keep spaces ' };
  assert.equal(await loginStep(signIn, 'password', fields, () => sessions++), 'complete');
  assert.equal(sessions, 1);
});

test('device verification uses a code without resubmitting the password', async () => {
  const calls = [];
  const signIn = {
    status: 'needs_client_trust',
    supportedSecondFactors: [{ strategy: 'email_code' }],
    password: async () => {
      calls.push('password');
      return {};
    },
    mfa: {
      sendEmailCode: async () => {
        calls.push('send');
        return {};
      },
      verifyEmailCode: async () => {
        calls.push('verify');
        signIn.status = 'complete';
        return {};
      },
    },
    finalize: async () => {
      calls.push('finalize');
      return {};
    },
  };
  assert.equal(
    await loginStep(signIn, 'password', { email: 'test@example.com', password: 'fixture' }),
    'verify',
  );
  assert.equal(await loginStep(signIn, 'verify', { code: '123456' }), 'complete');
  assert.deepEqual(calls, ['password', 'send', 'verify', 'finalize']);
});

test('password recovery requests a code only on explicit submission and requires verification', async () => {
  const calls = [];
  const signIn = {
    create: async ({ identifier }) => {
      calls.push(identifier);
      return {};
    },
    resetPasswordEmailCode: {
      sendCode: async () => {
        calls.push('send');
        return {};
      },
      verifyCode: async () => {
        calls.push('verify');
        signIn.status = 'needs_new_password';
        return {};
      },
      submitPassword: async () => {
        calls.push('reset');
        signIn.status = 'complete';
        return {};
      },
    },
    finalize: async () => {
      calls.push('finalize');
      return {};
    },
  };
  assert.equal(await loginStep(signIn, 'forgot', { email: 'test@example.com' }), 'resetCode');
  assert.equal(await loginStep(signIn, 'resetCode', { code: '123456' }), 'reset');
  assert.equal(await loginStep(signIn, 'reset', { password: 'fixture' }), 'complete');
  assert.deepEqual(calls, ['test@example.com', 'send', 'verify', 'reset', 'finalize']);
});
