import { defineConfig } from 'vite';
import { runtimeApi } from './api/app.js';

// Serve UI and API from the same origin so session cookies work without CORS.
function attach(server) {
  const api = runtimeApi();
  server.middlewares.use('/api', api);
  server.httpServer?.once('close', api.locals.close);
}
export default defineConfig({
  server: {
    cors: false,
    host: '127.0.0.1',
    port: 5183,
    strictPort: true,
    // PowerShell locks a ZIP while writing it on Windows.
    watch: { ignored: ['**/release/**'] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/release/**'] },
  },
  plugins: [{ name: 'nexthire-api', configureServer: attach, configurePreviewServer: attach }],
});
