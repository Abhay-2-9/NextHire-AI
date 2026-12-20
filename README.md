# NextHire AI

NextHire AI helps job seekers track applications, review resumes, practice interviews, compare
skills and build a learning plan. The AI mentor supports follow-up questions. The email writer
creates drafts for the user to review and copy.

## Free preview on Render

Follow the [preview setup](DEPLOYMENT.md#free-preview-on-render) to run the frontend and API
as one Free web service. The included [Render Blueprint](render.yaml) reads the address assigned
by Render and asks for the service credentials during setup. Use test accounts and fictional
data. Production has separate checks and requires a domain you control.

## Hosted accounts and AI

Use Node.js 24. In PowerShell, start in the directory containing this file and `package.json`.

```powershell
npm.cmd ci
if (!(Test-Path .env.local)) { Copy-Item hosted.env.example .env.local }
```

Fill in `.env.local` locally. Keep it out of chat and version control. For a local web server using hosted services, keep `NEXTHIRE_MODE=hosted` and `FRONTEND_ORIGIN=http://127.0.0.1:5183`.

| Setting | Where to get it |
| --- | --- |
| CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY | [Clerk dashboard](https://dashboard.clerk.com/) → your application → API keys. Use keys from the same instance. Enable your preferred sign-in methods. |
| DATABASE_URL | [Neon console](https://console.neon.tech/) → a dedicated NextHire database → Connect. Use the PostgreSQL connection string with SSL. The role needs permission to create tables. |
| OPENROUTER_API_KEY | [OpenRouter keys](https://openrouter.ai/settings/keys) for email, interview questions, skills, learning plans and mentoring. |
| GEMINI_API_KEY | [Google AI Studio](https://aistudio.google.com/apikey) for resume advice and interview feedback. |

Start the web server and API with `npm.cmd run dev`. Restart after changing settings. Visit [NextHire](http://127.0.0.1:5183/). Check [the active mode](http://127.0.0.1:5183/api/config). Hosted mode returns `hosted` and the Clerk publishable key. Never prefix private keys with VITE_.

Use **Sign Up**, then open **Smart Email Writer** from the dashboard sidebar or search for email. Enter a situation, choose a tone, and select **Generate email**. Review or copy the subject and message. History keeps the original output in groups of three. Nothing is sent to a recipient.

**AI Mentor** saves each successful question and reply under your account. It reopens your most recent chat. Use **Conversation history** to continue an older chat or **New chat** for a separate topic. In hosted mode, Neon stores the conversations and OpenRouter receives up to four recent exchanges from the selected chat with your follow-up and relevant career details. Leave sensitive information out of prompts.

Clerk sessions identify each user's workspace. The server creates `nh_workspaces` and `nh_creations` at first authenticated use. Existing SQLite profiles are separate and are never automatically uploaded. Hosted requests send submitted text and relevant career context to the provider named in the app. Use fictional examples for testing. Provider limits and charges depend on your own account and chosen models.

## Run without provider credentials

With no hosted settings, the development server keeps the previous local mode for testing. Explicitly setting `NEXTHIRE_MODE=local` also selects it. This uses local passwords and SQLite in `../.nexthire-data`. AI tools need Ollama running locally with `qwen3.5:4b` or an alternate `OLLAMA_MODEL`. The interactive demo keeps edits in memory while navigating tools. Refreshing, returning home or signing in resets the demo to fictional samples. Log in before entering work you want to keep. A partial hosted configuration produces a startup error so the app cannot quietly change where accounts are stored.

## Checks and serving the build

Follow the [step-by-step testing checklist](TESTING.md) to verify the hosted app and track improvements.

- `npm.cmd test` tests local authentication, the workspace, provider response formats and per-user PostgreSQL history with PGlite. The hosted tests use simulated identity and model responses.
- `npm.cmd run test:ui` builds the app and runs Chrome against the production web server with temporary local data.
- `npm.cmd run test:ai` explicitly exercises the original local AI tools with Ollama and an in-memory account.
- `npm.cmd run build` compiles the frontend. `npm.cmd start` serves the build and API together. See the [deployment guide](DEPLOYMENT.md) for the preview and production settings.
- Only the public Clerk key is returned by the configuration endpoint. The server reads the remaining secrets. Keep the app and API on one origin.
