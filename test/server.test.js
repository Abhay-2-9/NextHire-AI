import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { get } from 'node:http';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../api/app.js';
import { webServer } from '../api/server.js';
import { serverSettings } from '../api/settings.js';

const example = {
  HOST: '0.0.0.0',
  PORT: '8080',
  NEXTHIRE_MODE: 'hosted',
  FRONTEND_ORIGIN: 'https://jobs.example.test',
  CLERK_SECRET_KEY: 'sk_live_fixture',
  CLERK_PUBLISHABLE_KEY: 'pk_live_fixture',
  DATABASE_URL: 'postgresql://user:fixture@db.example.test/jobs?sslmode=require',
  OPENROUTER_API_KEY: 'fixture',
  GEMINI_API_KEY: 'fixture',
};

const preview = {
  ...example,
  FRONTEND_ORIGIN: undefined,
  NEXTHIRE_PREVIEW: 'render',
  RENDER_EXTERNAL_URL: 'https://next-test-123.onrender.com',
  CLERK_SECRET_KEY: 'sk_test_fixture',
  CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
};

test('only an explicit Render preview accepts test keys on the assigned HTTPS domain', () => {
  const { config } = serverSettings(preview, true);
  assert.equal(config.mode, 'hosted');
  assert.equal(config.preview, true);
  assert.equal(config.origin, preview.RENDER_EXTERNAL_URL);
  assert.equal(config.openRouterModel, 'openrouter/free');
  for (const patch of [
    { NEXTHIRE_MODE: 'local' },
    { NEXTHIRE_PREVIEW: 'typo' },
    { NEXTHIRE_PREVIEW: undefined, FRONTEND_ORIGIN: preview.RENDER_EXTERNAL_URL },
    { FRONTEND_ORIGIN: 'https://another.onrender.com' },
    { RENDER_EXTERNAL_URL: undefined },
    { RENDER_EXTERNAL_URL: 'http://next-test-123.onrender.com' },
    { RENDER_EXTERNAL_URL: 'https://next-test-123.onrender.com.example.test' },
    { RENDER_EXTERNAL_URL: 'https://next-test-123.onrender.com/some/path' },
    { CLERK_SECRET_KEY: example.CLERK_SECRET_KEY },
    { CLERK_PUBLISHABLE_KEY: example.CLERK_PUBLISHABLE_KEY },
    { DATABASE_URL: 'postgresql://user:pass@db.example.test/preview' },
    { OPENROUTER_MODEL: 'other' },
  ])
    assert.throws(() => serverSettings({ ...preview, ...patch }, true));
});

test('preview config reveals only public fields and rejects other origins and guest history', async (t) => {
  const { config } = serverSettings(preview, true);
  const api = createApi({
    config,
    store: { close() {} },
    auth: { middleware: (_req, _res, next) => next(), userId: () => null },
  });
  const server = api.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const read = (path, origin = config.origin, host = new URL(config.origin).host) =>
    new Promise((resolve, reject) => {
      get(
        { hostname: '127.0.0.1', port: server.address().port, path, headers: { host, origin } },
        async (res) => {
          let body = '';
          for await (const chunk of res) body += chunk;
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        },
      ).on('error', reject);
    });
  assert.deepEqual(await read('/config'), {
    status: 200,
    body: { mode: 'hosted', preview: true, publishableKey: preview.CLERK_PUBLISHABLE_KEY },
  });
  assert.equal((await read('/session', 'https://other.onrender.com')).status, 403);
  assert.equal((await read('/config', config.origin, 'other.onrender.com')).status, 403);
  assert.equal((await read('/mentor/history')).status, 401);
});

test('public launch rejects local settings, development keys and incomplete origins', () => {
  assert.equal(serverSettings(example).port, 8080);
  for (const patch of [
    { NEXTHIRE_MODE: 'local' },
    { PORT: 'invalid' },
    { CLERK_SECRET_KEY: 'sk_test_fixture' },
    { FRONTEND_ORIGIN: undefined },
    { FRONTEND_ORIGIN: 'http://jobs.example.test' },
    { FRONTEND_ORIGIN: 'https://jobs.example.test/path' },
    { DATABASE_URL: 'postgres://user:pass@db.example.test/app' },
  ])
    assert.throws(() => serverSettings({ ...example, ...patch }));
  assert.equal(serverSettings({ NEXTHIRE_MODE: 'local' }).host, '127.0.0.1');
  assert.throws(() => serverSettings({ NEXTHIRE_MODE: 'local' }, true));
});

test('production server separates health, private API, mutable HTML and cached compressed assets', async (t) => {
  const dist = await mkdtemp(join(tmpdir(), 'nexthire-test-'));
  t.after(() => rm(dist, { recursive: true, force: true }));
  const api = createApi({ file: ':memory:' });
  t.after(api.locals.close);
  assert.throws(() => webServer(api, dist), /build/);
  await mkdir(join(dist, 'assets'));
  await writeFile(join(dist, 'index.html'), '<title>NextHire</title>');
  const js = 'const demo=true;'.repeat(200);
  await writeFile(join(dist, 'assets', 'entry-hash.js'), js);
  const server = webServer(api, dist).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const get = (path) =>
    fetch('http://127.0.0.1:' + server.address().port + path, {
      headers: { 'accept-encoding': 'gzip' },
    });
  assert.deepEqual(await (await get('/healthz')).json(), { ok: true });
  const html = await get('/');
  assert.equal(html.headers.get('cache-control'), 'no-cache');
  assert.equal(html.headers.get('x-frame-options'), 'DENY');
  const asset = await get('/assets/entry-hash.js');
  assert.match(asset.headers.get('cache-control'), /immutable/);
  assert.equal(asset.headers.get('content-encoding'), 'gzip');
  assert.equal(await asset.text(), js);
  const session = await get('/api/session');
  assert.equal(session.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await session.json(), { session: null });
});
