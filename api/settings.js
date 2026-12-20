import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env.local', import.meta.url));
if (existsSync(envFile)) loadEnvFile(envFile);

export function settings(env = process.env) {
  const preview = env.NEXTHIRE_PREVIEW === 'render';
  if (env.NEXTHIRE_PREVIEW && !preview) throw Error('Unknown NEXTHIRE_PREVIEW setting.');
  const required = [
    'CLERK_PUBLISHABLE_KEY',
    'CLERK_SECRET_KEY',
    'DATABASE_URL',
    'OPENROUTER_API_KEY',
    'GEMINI_API_KEY',
  ];
  const mode =
    env.NEXTHIRE_MODE ||
    (required.some((key) => env[key]) || env.NODE_ENV === 'production' ? 'hosted' : 'local');
  if (!['local', 'hosted'].includes(mode)) throw Error('Unknown NEXTHIRE_MODE');
  if (preview && mode !== 'hosted') throw Error('The Render preview requires hosted mode.');
  if (mode === 'local') return { mode };
  const missing = required.filter((k) => !env[k]?.trim());
  if (missing.length)
    throw Error('Missing NextHire settings in nexthire/.env.local: ' + missing.join(', '));
  // Never infer the allowed login origin from a request or a forwarded header.
  const address = preview
    ? env.RENDER_EXTERNAL_URL
    : env.FRONTEND_ORIGIN || 'http://127.0.0.1:5183';
  if (preview) {
    if (!/^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.onrender\.com\/?$/.test(address))
      throw Error('Preview requires the HTTPS onrender.com address in RENDER_EXTERNAL_URL.');
    if (env.FRONTEND_ORIGIN && env.FRONTEND_ORIGIN !== new URL(address).origin)
      throw Error('Remove FRONTEND_ORIGIN for the Render preview.');
    if (
      !env.CLERK_PUBLISHABLE_KEY.startsWith('pk_test_') ||
      !env.CLERK_SECRET_KEY.startsWith('sk_test_')
    )
      throw Error('The Render preview requires Clerk development keys.');
    if (env.OPENROUTER_MODEL && env.OPENROUTER_MODEL !== 'openrouter/free')
      throw Error('The Render preview uses openrouter/free only.');
  }
  if (!URL.canParse(address)) throw Error('Invalid FRONTEND_ORIGIN.');
  const origin = new URL(address);
  if (
    !['http:', 'https:'].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.pathname !== '/' ||
    origin.search ||
    origin.hash
  )
    throw Error('FRONTEND_ORIGIN must contain only the protocol, hostname and optional port.');
  if (origin.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(origin.hostname))
    throw Error('Use HTTPS for the public FRONTEND_ORIGIN.');
  return {
    mode,
    preview,
    origin: origin.origin,
    publishableKey: env.CLERK_PUBLISHABLE_KEY,
    secretKey: env.CLERK_SECRET_KEY,
    url: env.DATABASE_URL,
    openRouterKey: env.OPENROUTER_API_KEY,
    geminiKey: env.GEMINI_API_KEY,
    openRouterModel: env.OPENROUTER_MODEL || 'openrouter/free',
    geminiModel: env.GEMINI_MODEL || 'gemini-flash-latest',
  };
}

const loopback = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export function serverSettings(env = process.env, requirePublic = false) {
  const config = settings(env);
  const host = env.HOST || '127.0.0.1';
  const port = Number(env.PORT || 5183);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error('PORT must be an integer from 1 to 65535.');
  const origin = config.origin && new URL(config.origin);
  if (
    requirePublic ||
    config.preview ||
    !loopback.has(host) ||
    (origin && !loopback.has(origin.hostname))
  ) {
    if (config.mode !== 'hosted') throw Error('Public deployment requires hosted mode.');
    if (origin.protocol !== 'https:' || loopback.has(origin.hostname))
      throw Error('Set FRONTEND_ORIGIN to the public HTTPS address.');
    if (
      !config.preview &&
      (!config.publishableKey.startsWith('pk_live_') || !config.secretKey.startsWith('sk_live_'))
    )
      throw Error('Use the production Clerk publishable and secret keys.');
    if (
      !URL.canParse(config.url) ||
      !['postgres:', 'postgresql:'].includes(new URL(config.url).protocol)
    )
      throw Error('Use a PostgreSQL connection string for DATABASE_URL.');
    const db = new URL(config.url);
    if (
      !db.hostname ||
      !db.username ||
      !db.password ||
      db.pathname.length <= 1 ||
      !['require', 'verify-ca', 'verify-full'].includes(db.searchParams.get('sslmode'))
    )
      throw Error('Use the complete Neon DATABASE_URL with SSL enabled.');
  }
  return { host, port, config };
}
