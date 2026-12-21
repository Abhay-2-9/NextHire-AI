import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { database } from './database.js';
import { register, login, changes, aiInput, mentorQuery } from './schema.js';
import { generate } from './ai.js';
import { ProviderError } from './providers.js';
import { postgres } from './postgres.js';
import { identity } from './identity.js';
import { settings } from './settings.js';
import { emailInput } from './schema.js';

const derive = promisify(scrypt);
const digest = (s) => createHash('sha256').update(s).digest('hex');
const ttl = 7 * 86400000;
const cookie = 'nh_session';
const sign = async (password, salt) =>
  derive(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 });
const limited = (limit, windowMs, keyGenerator) =>
  rateLimit({
    limit,
    windowMs,
    ...(keyGenerator && { keyGenerator }),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again later.' },
  });
function validate(schema, message) {
  return (req, res, next) => {
    const value = schema.safeParse(req.body);
    if (!value.success) return res.status(400).json({ error: message });
    req.body = value.data;
    next();
  };
}
export function createApi({
  file,
  config = { mode: 'local' },
  store: provided,
  auth: injected,
  ai = (input, profile, signal) => generate(input, profile, signal, config),
} = {}) {
  const hosted = config.mode === 'hosted';
  const store = provided || (hosted ? postgres(config.url) : database(file));
  const auth = hosted ? injected || identity(config) : null;
  const app = express();
  app.disable('x-powered-by');
  app.locals.close = store.close;
  const authLimit = limited(15, 15 * 60 * 1000);
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    path: '/api',
    secure: process.env.SECURE_COOKIES === 'true',
  };
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    const host = req.get('host');
    const origin = req.get('origin');
    const badOrigin = hosted
      ? host !== new URL(config.origin).host || (origin && origin !== config.origin)
      : !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host) ||
        (origin && origin !== 'http://' + host && origin !== 'https://' + host);
    if (
      badOrigin ||
      (req.method !== 'GET' && (!req.is('application/json') || req.get('X-NextHire') !== '1'))
    ) {
      return res
        .status(403)
        .json({ error: 'Use the configured NextHire website for this request.' });
    }
    const value = req.get('cookie')?.match(/(?:^|;\s*)nh_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    req.digest = digest(value || '');
    next();
  });
  app.use(express.json({ limit: '2mb' }));
  app.get('/config', (req, res) =>
    res.json({
      mode: config.mode,
      publishableKey: config.publishableKey,
      preview: config.preview || undefined,
    }),
  );
  if (hosted) {
    app.use(auth.middleware);
    app.use(async (req, res, next) => {
      const id = auth.userId(req);
      // Clerk authenticates the request. A tab opened under another account can only
      // veto the request, never select a different workspace.
      const expected = req.get('X-NextHire-Account');
      if (expected && expected !== id)
        return res
          .status(401)
          .json({ error: 'Your account changed. Reload this tab to continue.' });
      if (id) {
        req.digest = id;
        const needData = req.method !== 'PATCH' && !/\/history\/?$/i.test(req.path);
        const profile =
          (await store.current(id, needData)) || (await store.create(id, await auth.name(id)));
        req.user = { ...profile, accountId: id };
      }
      next();
    });
    app.get('/session', (req, res) => res.json({ session: req.user || null }));
  } else {
    function start(req, res, id) {
      const token = randomBytes(32).toString('hex');
      const key = digest(token);
      store.end(req.digest);
      store.start(key, id, Date.now() + ttl);
      res.cookie(cookie, token, { ...cookieOptions, maxAge: ttl });
      res.json(store.current(key));
    }
    const invalid = 'Enter a valid email and a password of 12–128 characters.';
    app.post('/register', authLimit, validate(register, invalid), async (req, res) => {
      const salt = randomBytes(16).toString('hex');
      const key = await sign(req.body.password, salt);
      const account = store.create(req.body, salt + ':' + key.toString('hex'));
      if (!account)
        return res.status(409).json({ error: 'That email is already registered. Try logging in.' });
      start(req, res, account.id);
    });
    app.post('/login', authLimit, validate(login, invalid), async (req, res) => {
      const account = store.credentials(req.body.email);
      const [salt, stored] = account?.password.split(':') || [
        randomBytes(16).toString('hex'),
        '00'.repeat(64),
      ];
      const key = await sign(req.body.password, salt);
      if (!timingSafeEqual(key, Buffer.from(stored, 'hex')) || !account)
        return res.status(401).json({ error: 'Incorrect email or password.' });
      start(req, res, account.id);
    });
    app.post('/logout', (req, res) => {
      store.end(req.digest);
      res.clearCookie(cookie, cookieOptions).json({ ok: true });
    });
    app.get('/session', (req, res) => res.json({ session: store.current(req.digest) }));
    app.use((req, res, next) => {
      req.user = store.current(req.digest);
      next();
    });
  }
  app.use((req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Your session expired. Log in again.' });
    next();
  });
  app.patch(
    '/workspace',
    validate(changes, 'Check the length and format of your entries.'),
    async (req, res) => {
      const { revision, patch } = req.body;
      const next = await store.save(
        req.digest,
        revision,
        hosted ? patch : { ...req.user.data, ...patch },
      );
      if (!next)
        return res.status(409).json({
          error: 'This workspace changed in another tab. Reload before making more edits.',
        });
      res.json({ revision: next });
    },
  );
  app.get(['/user/history', '/ai/generate-email/history'], async (req, res) => {
    const { type = 'email', page = '1', limit = '3' } = req.query;
    if (
      type !== 'email' ||
      !/^\d{1,6}$/.test(page) ||
      !/^\d{1,2}$/.test(limit) ||
      +page < 1 ||
      +limit < 1 ||
      +limit > 30
    )
      return res.status(400).json({ error: 'Invalid history filter.' });
    const data = await store.history(req.digest, type, +page, +limit);
    res.json({ ...data, page: +page, totalPages: Math.ceil(data.total / +limit), success: true });
  });
  app.get('/mentor/history', async (req, res) => {
    const query = mentorQuery.safeParse(req.query);
    if (!query.success) return res.status(400).json({ error: 'Invalid conversation filter.' });
    const { threadId, before } = query.data;
    const limit = 10;
    const rows = threadId
      ? await store.mentorTurns(req.digest, threadId, before, limit + 1)
      : await store.mentorThreads(req.digest, before, limit + 1);
    if (threadId && !before && !rows.length)
      return res.status(404).json({ error: 'Conversation not found.' });
    const items = rows.slice(0, limit);
    res.json({ items, next: rows.length > limit ? items.at(-1).id : null });
  });
  const busy = new Set();
  // Verified identity remains stable behind a reverse proxy or a shared office IP.
  const owner = (req) => req.user.accountId || req.user.email;
  const aiLimit = limited(20, 60000, owner);
  app.post(
    '/ai/generate-email',
    aiLimit,
    validate(emailInput, 'Enter a topic and select one of the four tones.'),
    (req, res) => {
      req.body = { ...req.body, task: 'email' };
      return runAI(req, res);
    },
  );
  app.post(
    '/ai',
    aiLimit,
    validate(aiInput, 'Check your AI request and shorten long entries.'),
    runAI,
  );
  async function runAI(req, res) {
    const account = owner(req);
    const data = req.user.data;
    if (busy.has(account))
      return res.status(429).json({ error: 'Wait for your current AI request to finish.' });
    busy.add(account);
    const controller = new AbortController();
    res.once('close', () => controller.abort());
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(150000)]);
    let generated = false;
    try {
      const { task, threadId } = req.body;
      let profile = data;
      if (task === 'mentor' && threadId) {
        const turns = await store.mentorTurns(req.digest, threadId, undefined, 4);
        if (!turns.length) return res.status(404).json({ error: 'Conversation not found.' });
        profile = { ...data, mentorTurns: turns.reverse() };
      }
      const result = await ai(req.body, profile, signal);
      generated = true;
      signal.throwIfAborted();
      if (!(await store.current(req.digest, false)))
        return res.status(401).json({ error: 'Log in again.' });
      if (task === 'mentor') {
        const chat = threadId || randomUUID();
        const prompt = req.body.question;
        const saved = await store.record(req.digest, 'mentor', prompt, {
          threadId: chat,
          text: result.text,
        });
        if (!saved) return res.status(401).json({ error: 'Log in again.' });
        return res.json({ ...saved, threadId: chat, prompt, text: result.text });
      }
      if (req.body.task === 'email') {
        const saved = await store.record(req.digest, 'email', req.body.prompt, {
          ...result,
          tone: req.body.tone,
        });
        if (!saved) return res.status(401).json({ error: 'Log in again.' });
        return res.json({ success: true, content: result });
      }
      res.json(result);
    } catch (error) {
      if (res.destroyed) return;
      if (generated && req.body.task === 'mentor')
        return res.status(503).json({
          error: 'Could not confirm the save. Check conversation history before asking again.',
        });
      if (generated && req.body.task === 'email')
        return res.status(503).json({
          error: 'Could not confirm the save. Check Email history before generating another draft.',
        });
      if (signal.aborted)
        return res.status(504).json({ error: 'The AI request timed out. Please try again.' });
      if (error instanceof ProviderError && error.status === 429)
        return res
          .status(429)
          .json({ error: 'The AI provider reached its request limit. Please try again later.' });
      if (error instanceof ProviderError && [401, 402, 403].includes(error.status))
        return res.status(503).json({
          error: 'The AI provider denied access. Check the API key, credits and model permissions.',
        });
      if (req.body.task === 'compare' && !hosted)
        return res
          .status(503)
          .json({ error: 'Skill comparison requires OpenRouter in hosted mode.' });
      res.status(503).json({
        error: hosted
          ? 'The AI provider could not return a usable response. Please try again in a moment.'
          : 'Local AI could not finish. Check that Ollama is running with the configured model and try again.',
      });
    } finally {
      busy.delete(account);
    }
  }
  app.use((req, res) => res.status(404).json({ error: 'Unknown API endpoint.' }));
  app.use((error, req, res, next) => {
    const status = error.status === 413 ? 413 : error.status === 400 ? 400 : 500;
    res.status(status).json({
      error:
        status === 413
          ? 'This update is too large.'
          : status === 400
            ? 'Invalid request.'
            : 'The server could not complete your request.',
    });
  });
  return app;
}
export function runtimeApi() {
  return createApi({ config: settings(), file: process.env.NEXTHIRE_DB || undefined });
}
