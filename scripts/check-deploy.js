import { serverSettings } from '../api/settings.js';

try {
  const { config } = serverSettings(process.env, true);
  console.log(
    config.preview
      ? 'Render preview configuration passed. Use test accounts and fictional data.'
      : 'Production configuration format passed. Verify services after deploying.',
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
