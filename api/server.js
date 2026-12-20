import express from 'express';
import compression from 'compression';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function webServer(api, dist = fileURLToPath(new URL('../dist/', import.meta.url))) {
  if (!existsSync(join(dist, 'index.html')))
    throw Error('Run npm run build before starting NextHire.');
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    });
    next();
  });
  // A platform health probe may use an internal Host header. No account or provider calls.
  app.get('/healthz', (req, res) => res.set('Cache-Control', 'no-store').json({ ok: true }));
  app.use('/api', api);
  app.use(compression());
  app.use(
    '/assets',
    express.static(join(dist, 'assets'), { immutable: true, maxAge: '1y', dotfiles: 'deny' }),
  );
  app.use(
    express.static(dist, {
      dotfiles: 'deny',
      setHeaders: (res) => res.set('Cache-Control', 'no-cache'),
    }),
  );
  return app;
}
