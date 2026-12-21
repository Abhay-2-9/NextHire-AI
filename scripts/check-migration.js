// Read-only check for the new host. No accounts, prompts or database rows are logged.
import { createClerkClient } from '@clerk/express';
import { neon } from '@neondatabase/serverless';
import { serverSettings } from '../api/settings.js';

const { config } = serverSettings(process.env, true);
const clerk = createClerkClient({
  publishableKey: config.publishableKey,
  secretKey: config.secretKey,
});
const sql = neon(config.url);
try {
  const count = await clerk.users.getCount();
  if (!count) throw Error();
  console.log('Existing Clerk accounts confirmed.');
} catch {
  throw Error('Could not verify Clerk access on the new host.');
}
try {
  const [result] = await sql.query(
    'SELECT EXISTS (SELECT 1 FROM nh_workspaces) AS ready, EXISTS (SELECT 1 FROM nh_creations) AS history',
  );
  if (!result.ready) throw Error();
  console.log('Existing Neon workspace and history tables accessible.');
} catch {
  throw Error('Could not verify Neon access on the new host.');
}
