import { createApi } from './app.js';
import { serverSettings } from './settings.js';
import { webServer } from './server.js';

process.env.NODE_ENV ??= 'production';
const { host, port, config } = serverSettings();
const api = createApi({ config, file: process.env.NEXTHIRE_DB || undefined });
const app = webServer(api);
const server = app.listen(port, host, () => console.log('NextHire listening on port ' + port));
server.once('close', api.locals.close);
function shutdown() {
  server.close();
  setTimeout(() => server.closeAllConnections(), 25000).unref();
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
