# NextHire AI

[**Open NextHire AI ↗**](https://nexthire-ai-preview.onrender.com/)

Track applications and prepare for interviews in one place. See which skills a role requires, practice answering questions, and turn gaps in your experience into a learning plan.

[![NextHire AI homepage with links to Job Tracker, Resume Lab, Mock Interview, Learning Roadmap, and AI Mentor](docs/images/nexthire-home.png)](https://nexthire-ai-preview.onrender.com/)

<sub>Test preview · Use fictional details and keep personal information out of AI requests.</sub>

## What you can do

| Tool | How it helps |
| --- | --- |
| **Job Tracker** | Save roles, track each application stage, and set interview reminders. |
| **Resume Lab** | Spot missing sections, check for measurable results, and get AI feedback on your resume. |
| **Mock Interview** | Practice questions for a specific role, review your answers, and get feedback. |
| **Skill Gaps** | Compare your skills with a job’s requirements and identify what to practice next. |
| **Learning Roadmap** | Turn missing skills into practice tasks and check them off as you go. |
| **AI Mentor** | Ask career questions and pick up a previous conversation with a follow-up. |
| **Smart Email Writer** | Choose a tone and draft an application or follow-up email to review and copy. |
| **Career Readiness** | See how your resume checklist, interview completion, and skill coverage contribute to your score. |

## How it works

Suppose a frontend role calls for TypeScript. If it’s missing from your skills list, you can add it to your roadmap, ask AI Mentor for a practice project, then rehearse explaining it in a mock interview.

## App structure

- **Frontend** — React and Vite power the dashboard and practice tools.
- **Backend** — Render hosts the app and its Node.js/Express API. Clerk handles sign-in, and Neon PostgreSQL stores each account’s workspace and history.
- **AI** — Gemini reviews resumes and interview answers. OpenRouter provides interview questions, skill advice, practice plans, mentoring, and email drafts.
