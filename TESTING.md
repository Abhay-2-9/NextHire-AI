# NextHire AI final testing checklist

Start at the [dashboard](http://127.0.0.1:5183/#dashboard). If the server has stopped, open PowerShell in the repository root, run `Set-Location nexthire`, then `npm.cmd run dev`. Leave the terminal open. Use the same browser and address throughout each test.

Work through one section at a time. Check a box only after you see the expected result. Wait for **Saving…** to disappear before leaving a screen. If you see a save error, keep the tab open and record the message.

## 1. Sign-in and saved work

- [ ] On your normal account, note the application count, readiness score and completed task count. Check the latest Mentor conversation and email history.
- [ ] Click your initial at the top right and choose **Log out**. Open **AI Mentor** again. Your personal questions and answers should be gone. You may see sample data in Demo mode.
- [ ] Log in with the same account and open **Overview**. Confirm the counts match. Reopen **AI Mentor** and check the original question and follow-up are together. Refresh once and check again.

## 2. Multiple accounts and data privacy

Keep your original account (A) open. Use a separate Clerk development account (B) in a private browser window. Use fictional data. If you see another account’s records, stop before making edits. Record the page name and which account you were using. Keep any screenshot free of personal information.

- [ ] Note A’s application count, readiness, roadmap count and latest Mentor conversation. Open a private Chrome or Edge window with **Ctrl + Shift + N**. Paste `http://127.0.0.1:5183/` into that window.
- [ ] Click **Sign Up** with a different email you control. Verify B’s identity from the profile menu. If you see Demo mode or sample scores, finish signing in first.
- [ ] Check B’s dashboard for zero applications and an unassessed readiness score. Check **Applications**, **Practice history**, **Learning Roadmap**, **AI Mentor → Conversation history**, and **Smart Email Writer → Email history**. Each should be empty. Resume Lab and Skill Gaps should have no saved assessment.
- [ ] On B only, add a **Saved** job for **Privacy Test B**, role **QA Intern**. Add a roadmap task named **Account B only** and mark it complete. Wait for saving to finish, then refresh. Both records should remain.
- [ ] In A, refresh and check Applications and Learning Roadmap. Neither B record should appear. A’s counts, score, drafts and conversations should be unchanged.
- [ ] In the private window, log out of B. Press Back and refresh. B’s saved work must stay hidden. A should still be signed in in the original window. Sign back into B and confirm only B’s records return.

- [ ] Sign out and confirm the landing page opens. Explore the demo. Check for **Welcome!**, the **Demo Mode** badge and 18 sample applications. Add a fictional job, visit another tool and return to confirm the edit stays while exploring. Open a new tab at the dashboard address and confirm it starts with 18 samples. Refresh the first tab and confirm the extra job disappears.
- [ ] Make another demo edit, then go home and reopen the demo. Check for a fresh workspace. Log back in to B. Confirm that only B’s original work appears and there is no demo import prompt.

## 3. Complete user journey

Use account B in the private window. Each new assessment replaces that account’s previous score. Leave the hosted AI buttons for Phase 4. Wait for **Saving…** to disappear before each refresh.

- [ ] Confirm you see **Privacy Test B** as your only application and **Account B only** as your only roadmap task, already complete. If you see **Guest** or **Demo Mode**, log in to B first.

- [ ] Click **Add job**. Enter **Sample Studio**, **Web Developer**, status **Interview**, an event **Panel interview** and a future date and time. Save it.
- [ ] On **Overview**, expect **2 applications** and **1 interview**. Click the bell and look for the panel interview in **Upcoming reminders**.
- [ ] In **Applications**, edit Sample Studio to **Applied**, keeping the event and date. Save and refresh. Expect **2 applications** and **0 interviews**. The reminder stays because it uses the scheduled date. Keep the job for the final check.

- [ ] In **Resume Lab**, paste `Projects: Built a site for 20 users. Skills: HTML, CSS. Education: Training course.` Run the checklist. Expect **80%**, with the contact email missing.
- [ ] In **Mock Interview**, enter **Web Developer**, leave the focus skill blank and choose **Use standard questions**. Answer the first question and click **Next question**. Repeat for the second. Answer the third and click **Finish interview**. Open **Practice history** and check the three answers in order.
  - For the first answer, describe the site you built for 20 users.
  - For the second, explain how you handled two teams with different deadlines.
  - For the third, explain what you would learn or fix in your first month.
- [ ] In **Skill Gaps**, enter `HTML, CSS, JavaScript, React, Git` under your skills. Under required skills, enter `HTML, CSS, JavaScript, React, Git, TypeScript, REST APIs, Jest`. Click **Compare skills**. Check that OpenRouter explains each requirement. Verify the percentage by counting one point per match and half per partial match, then dividing by the number of requirements. The example scores below assume five matches and three unconfirmed skills (63%).
- [ ] Click **Add skill gaps to roadmap**. In **Learning Roadmap**, expect **1 of 4** tasks complete. Check **Practice Jest**. Try adding `PRACTICE JEST` manually. Expect “Already on your roadmap.” Refresh and confirm **2 of 4** tasks are complete with just one Jest task.
- [ ] Open **Career readiness**. The three rows should show **80%, 100%, 63%** and the average should be **81%**. Interview completion measures the number of answers. It does not grade their quality.
- [ ] Return to **Skill Gaps**. Append `, Jest` to **Your skills** only and click **Compare skills**. With six matches and two unconfirmed skills, expect **75%** coverage and **85%** readiness. Confirm that both **Career readiness** and **Overview** show **85%** after a refresh.
- [ ] Log out of B and sign back in. Check for **2 applications**, **1 interview in Practice history**, **2 of 4 tasks complete** and **85% readiness**. Refresh A in the original window and compare with the counts you recorded in Phase 2. Neither test job should appear in A.

## 4. Hosted AI

These requests use provider quota. Use fictional inputs and leave out personal contact information.

- [ ] In **Smart Email Writer**, request a professional thank-you email after a web developer interview. Check subject, message and copy controls. Refresh and find the original draft in **Email history**. NextHire does not send it.
- [ ] Request AI review of the sample resume. Request interview feedback from **Practice history**. Reopen both tools and check the saved feedback. All three answered questions should have suggestions.
- [ ] In **Skill Gaps**, compare skills and select **Ask AI about transferable skills**. Check that each row pairs an existing skill with its use on the job. Reload and confirm the two-column table, **Try this** exercise and original coverage score are still there.
- [ ] In **Learning Roadmap**, request a practice plan. Choose one new suggestion and check that only that task is added.
- [ ] In **AI Mentor**, ask for a seven-day practice plan, then ask “What should I do on Day 1?” Check for two replies together. Start **New chat**, ask a different question and reopen the first conversation from history.

## 5. Usability and recovery

Run `npm run test:ui` from `nexthire` with Google Chrome installed. This builds the client and
starts a temporary local server with in-memory storage and simulated AI responses. It checks
all 12 routes from 320 to 1920 pixels wide, enlarged text, keyboard and touch controls, motion
preferences, validation, cancellation and retries. It leaves Clerk, Neon and hosted AI quotas
untouched. The steps below also work for a manual check on a physical device.

- [ ] Try the main tools on a phone and desktop. Check long replies, search, menus and forms. Make sure controls remain reachable with larger text.
- [ ] Use Tab and Enter to navigate, Escape to close a dialog and the motion preference in Settings to reduce animation. Verify that keyboard focus stays visible.
- [ ] On the test account, try an empty question or an empty required field. Check that the form prevents submission. Cancel a pending AI request and verify you can try again.

## 6. Fix and retest

For each issue, record the screen, steps, expected result, actual result and browser. Share screenshots only after hiding personal details and keys.

1. Fix lost work, account mix-ups and sign-in problems first. Then fix incorrect results, unusable controls and visual issues.
2. Add a test that reproduces the issue. Apply the smallest fix and repeat the original steps.
3. From `nexthire`, run `npm.cmd test` and `npm.cmd run build`. Check both finish successfully. Repeat the affected workflow in the browser.
4. Before a public release, verify the deployed HTTPS origin, production Clerk configuration, database backups and provider usage limits separately. A local build alone does not verify deployment.
