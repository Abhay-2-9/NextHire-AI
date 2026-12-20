# Deploy NextHire AI

NextHire runs as one Node.js web service. Express serves the React build and the API under one HTTPS domain. Use a host that supports a long-running Node process and requests lasting at least 150 seconds for AI responses.

## Free preview on Render

This repository includes a [Render Blueprint](render.yaml) for a single Free web service.
It uses the assigned HTTPS address and the [Clerk development instance for previews](https://clerk.com/docs/guides/development/managing-environments).
The URL is public even when the GitHub repository is private. Share it only for testing.
Use fictional resumes and sample applications. Keep confidential or personal information out of AI requests.

1. In the [Render Dashboard](https://dashboard.render.com/), choose **New → Blueprint**.
   Connect only the standalone NextHire GitHub repository and select its `main` branch.
2. Use the root `render.yaml`. Confirm the proposed resource is one **Free** web service
   with no paid databases or disks. To avoid paid overages, use a Free workspace without
   a payment method and leave AI billing disabled.
3. Supply the five settings below in Render's secret prompts. Keep them out of GitHub, chat and screenshots.

| Name | Preview value |
| --- | --- |
| `CLERK_PUBLISHABLE_KEY` | Development key beginning with `pk_test_` |
| `CLERK_SECRET_KEY` | Matching key beginning with `sk_test_` from the same Clerk instance |
| `DATABASE_URL` | An empty, separate Neon Free database connection string with `sslmode=require` |
| `OPENROUTER_API_KEY` | A key for the [free model router](https://openrouter.ai/openrouter/free) |
| `GEMINI_API_KEY` | A [Gemini Free Tier](https://ai.google.dev/gemini-api/docs/billing) project key with billing disabled |

4. Leave `FRONTEND_ORIGIN` and `PORT` unset. Render provides `RENDER_EXTERNAL_URL` and `PORT`.
   The Blueprint explicitly enables `NEXTHIRE_PREVIEW=render` and `NEXTHIRE_MODE=hosted`.
   The app checks the assigned HTTPS origin, Clerk test key prefixes, SSL and the free OpenRouter model.
   Provider account plans and remaining quotas must be checked in the relevant dashboards.
5. Apply the Blueprint and wait for **Live**. Visit `/healthz` and `/api/config` on the
   assigned URL. Expect `{"ok":true}` and a configuration with `mode` set to `hosted` and
   `preview` set to `true`. Check the test notice, log in, save a fictional job and reload.
   Test an email and a resume review. Check that logging out returns to the landing page.

[Free services can sleep](https://render.com/docs/free) after inactivity. Quota limits can
interrupt AI or hosting. These are separate from the app's own per-account request limits.
The preview is for testing only. To launch for real users, use separate production settings
without `NEXTHIRE_PREVIEW` and follow the steps below.

## Production with a custom domain

### 1. Choose the files

Start from the extracted release ZIP. Its root contains `package.json`, `src` and `api`. If deploying directly from the combined project instead, select `nexthire` as the service root. The parent repository has a separate QuickAI workflow that runs on pushes to main. Keep the release in its own repository to avoid triggering that workflow.

To create a fresh archive from the original project on Windows, open PowerShell inside `nexthire` and run `./scripts/package-release.ps1`. Rebuild the archive after any code changes. The archive contains source and the dependency lockfile. The build happens on the host.

### 2. Prepare production accounts

1. Choose your public domain and attach it to the host. Enable HTTPS. Forward the original Host header to Express. Serve the app at the domain root.
2. In Clerk, create a production instance and complete its domain and DNS setup. Configure the sign-in methods you need, including production OAuth credentials if using Google. Use the matching production keys. See [Clerk's production guide](https://clerk.com/docs/guides/development/deployment/production).
3. Choose a dedicated Neon production database. Use a role that can create tables and indexes in the target schema. Verify your backup and restore process. Development Clerk users and test data stay separate. The first authenticated visit initializes the tables.
4. Set budgets and alerts for OpenRouter and Gemini. Confirm the selected models are available. Use fictional inputs during launch checks.

### 3. Configure the host

Use Node.js 24 LTS. Start with one instance because request counters and in-progress AI locks live in memory. Before scaling to multiple instances, use shared limits and locking.

| Setting | Value |
| --- | --- |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm run check:deploy && npm start` |
| Health check | `/healthz` |
| NODE_ENV | `production` |
| NEXTHIRE_MODE | `hosted` |
| HOST | `0.0.0.0` on hosts that require a public bind, or loopback behind a local proxy |
| PORT | Use the value the host supplies. The default is 5183. |
| FRONTEND_ORIGIN | Your exact HTTPS origin, for example `https://jobs.example.com` |
| CLERK_PUBLISHABLE_KEY | Production key beginning with `pk_live_` |
| CLERK_SECRET_KEY | Corresponding secret beginning with `sk_live_` |
| DATABASE_URL | Complete Neon connection string with `sslmode=require` or stronger |
| OPENROUTER_API_KEY | Your production OpenRouter key |
| GEMINI_API_KEY | Your production Gemini key |
| OPENROUTER_MODEL and GEMINI_MODEL | Optional overrides. Defaults are `openrouter/free` and `gemini-flash-latest`. |

Put credentials in the host's secret settings. Keep `.env.local` on your computer. Do not use `VITE_` prefixes for secrets. Keep provider keys out of build logs. Check that any CDN respects `no-store` for the API and revalidates HTML. Only fingerprinted files under `/assets` use long-term caching.

### 4. Verify before inviting users

- Run `npm test` and, on a machine with Chrome installed, `npm run test:ui`. These use disposable accounts and simulated AI. The configuration check validates settings locally. It cannot verify ownership, DNS, credits or database connectivity.
- Visit `/healthz` and confirm `{"ok":true}`. This checks the process only. Visit `/api/config` on the public domain and confirm hosted mode and the production publishable key.
- In a fresh browser, sign up with a test identity. Save a fictional job, reload and confirm it remains. Confirm a second account cannot see it. Check login, logout, password recovery and Google sign-in if enabled.
- Generate a test email and a resume review to exercise both providers. Reload and check both results. Confirm that the provider notices, privacy disclosures and data retention arrangements match your launch plans.
- Check logs for errors without collecting personal prompts, credentials or cookies. If sign-in or saving fails, stop rollout and restore the previous working build and its configuration. Keep the database intact and investigate before retrying.
