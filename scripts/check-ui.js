import assert from 'node:assert/strict';
import { once } from 'node:events';
import { webServer } from '../api/server.js';
import { chromium } from 'playwright-core';
import { createApi } from '../api/app.js';
import { pages, today } from '../src/model.js';

// Run the built client against a disposable workspace. No hosted account or provider calls.
const api = createApi({
  file: ':memory:',
  ai: async ({ task }) => {
    if (task === 'skills')
      return {
        rows: [
          {
            skill: 'JavaScript functions',
            application: 'Add parameter types to a familiar function in TypeScript.',
          },
          {
            skill: 'Error handling',
            application: 'Use Jest to check how a function handles invalid input.',
          },
        ],
        text: 'Write a typed function and test two edge cases.',
      };
    if (task === 'compare')
      return {
        score: 50,
        gaps: ['TypeScript', 'Jest'],
        assessment: [
          { status: 'match', reason: 'JS is short for JavaScript.' },
          { status: 'partial', reason: 'JavaScript experience helps with TypeScript.' },
          { status: 'missing', reason: 'Jest testing is unconfirmed.' },
        ],
      };
    if (task === 'email')
      return { subject: 'Interview follow-up', body: 'Thank you for meeting with me.' };
    if (task === 'roadmap') return { items: ['Build an API', 'Add tests', 'Review types'] };
    if (task === 'questions')
      return { items: ['Describe a project.', 'What went well?', 'What would you change?'] };
    return {
      text: '**Next step**\n\n' + 'Practice '.repeat(180) + '\n\n' + 'LongExample'.repeat(35),
    };
  },
});
const server = webServer(api).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({ hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const field = (name) => page.getByRole('textbox', { name, exact: true });
  const dialog = page.locator('dialog[open]');
  const size = (width, height = 740) => page.setViewportSize({ width, height });
  const go = async (key) => {
    await page.goto(url + '/#' + key);
    await page.waitForFunction(
      (title) => document.title.startsWith(title),
      pages[key] || 'Prepare',
    );
    await page.locator('main').waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  const save = async (action) => {
    const [response] = await Promise.all([page.waitForResponse(url + '/api/workspace'), action()]);
    assert.equal(response.status(), 200);
    await page.locator('.sync').waitFor({ state: 'hidden' });
  };
  const unavailable = (route) =>
    route.fulfill({ status: 503, json: { error: 'Temporary outage.' } });
  const onceOnly = { times: 1 };
  const noOverflow = async (label) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, label + ' overflowed by ' + overflow + 'px');
  };
  await size(320);
  await page.route('**/api/config', unavailable, onceOnly);
  await page.goto(url);
  await button('Retry').click();
  await page.locator('.backdrop').evaluate((img) => img.decode());
  assert.equal(
    await page.evaluate(() =>
      performance.getEntriesByType('resource').some((r) => r.name.includes('/assets/Tools-')),
    ),
    false,
  );
  for (const [width, height] of [
    [1536, 735],
    [1920, 919],
    [1366, 620],
    [1024, 1366],
    [390, 844],
    [390, 674],
    [700, 420],
  ]) {
    await size(width, height);
    const [header, title, frame, explore, art] = await Promise.all(
      ['.bar', '.hero h1', '.frame', '.explore', '.backdrop'].map((selector) =>
        page.locator(selector).boundingBox(),
      ),
    );
    assert.ok(art.y <= header.y && art.y + art.height >= height, 'Backdrop misses viewport edges');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const scrolled = await page.locator('.backdrop').boundingBox();
    assert.deepEqual(scrolled, art, 'Landing artwork must stay in view behind the second section');
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.equal(
      await page.locator('.bar').evaluate((bar) => getComputedStyle(bar).backgroundColor),
      'rgba(0, 0, 0, 0)',
    );
    assert.ok(title.y >= header.y + header.height + 32, 'Headline needs space below the header');
    assert.ok(frame.y >= title.y + title.height + 12, 'Caption overlaps the headline');
    assert.ok(explore.y >= frame.y + frame.height - 1, 'Next section overlaps the caption');
    if (height >= 600) assert.ok(frame.y + frame.height <= height - 12, 'Caption below the fold');
  }
  console.log('PASS continuous landing artwork, headline spacing and full caption visibility');
  await size(320);
  await page.locator('.explore .rainbow').tap();
  await page.locator('.welcome img').evaluate((img) => img.decode());
  await page.locator('.demo-notice').waitFor();
  await button('Open navigation').tap();
  await dialog.getByText('Job Tracker').tap();
  await page.locator('.filters button').tap();
  await button('Save in demo').tap();
  assert.ok((await dialog.locator('input:invalid').count()) >= 2);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await page.locator('.search input').tap();
  await page.getByRole('searchbox', { name: 'Search tools and jobs' }).fill('Resume Lab');
  await page.keyboard.press('Tab');
  assert.ok(
    await page
      .locator('.results button')
      .first()
      .evaluate((e) => e.matches(':focus-visible')),
  );
  await page.keyboard.press('Enter');
  await page.locator('main h1').filter({ hasText: 'Resume Lab' }).waitFor();
  await button('Open navigation').tap();
  await size(1024);
  await dialog.waitFor({ state: 'hidden' });
  await page.locator('.search-icon').click();
  await page.locator('.results').waitFor();
  await page.keyboard.press('Escape');
  await page.keyboard.press('/');
  const search = page.getByRole('searchbox', { name: 'Search tools and jobs' });
  assert.ok(await search.evaluate((e) => document.activeElement === e));
  await search.fill('No matches for this');
  await page.getByText('No matching tools or jobs.').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await search.inputValue(), '');
  await search.fill('settings');
  await search.press('Enter');
  const motion = page.getByRole('switch');
  await motion.waitFor();
  assert.ok(await motion.isDisabled());
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await motion.click();
  await go('home');
  await page.reload();
  await page.locator('.app.reduced .hero').waitFor();
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  await go('settings');
  await motion.click();
  await go('home');
  await page.waitForFunction(() =>
    ['drift', 'tumble'].every((name) =>
      document.getAnimations().some((a) => a.animationName === name),
    ),
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.getAnimations().length === 0);
  console.log(
    'PASS startup recovery, demo navigation, keyboard search, dialogs and motion preferences',
  );

  await button('Sign Up').click();
  await field('Your name').fill('Example'.repeat(5));
  await field('Email').fill('phase5@example.test');
  await dialog.locator('[name=password]').fill(crypto.randomUUID());
  await button('Show password').click();
  await button('Hide password').click();
  await button('Create account').click();
  await page.locator('.stats').waitFor();
  await button('Add job').click();
  await field('Company').fill('ExampleTech'.repeat(7));
  await field('Role').fill('Web Developer');
  await dialog.locator('select').selectOption('Interview');
  await dialog.locator('[type=date]').fill(today(2));
  await save(() => button('Save job').click());
  await button('Upcoming reminders').click();
  await dialog.locator('.event').click();
  await button('Close').click();
  await page.locator('.stat').nth(1).click();
  assert.equal(await page.getByLabel('Filter status').inputValue(), 'Interview');
  await page.getByLabel('Filter applications').fill('  web developer  ');
  assert.equal(await page.locator('button.row').count(), 1);
  await go('settings');
  await field('Name').fill('  ');
  await button('Save settings').click();
  assert.ok(await field('Name').evaluate((e) => !e.validity.valid));
  await go('plan');
  const task = field('New task');
  await task.fill('  ');
  await button('Add task').click();
  assert.ok(await task.evaluate((e) => !e.validity.valid));
  await page.route('**/api/workspace', unavailable, onceOnly);
  await task.fill('Practice');
  await button('Add task').click();
  await page.getByRole('alert').waitFor();
  await save(() => button('Retry').click());
  await page.reload();
  await page.getByLabel('Practice', { exact: true }).waitFor();
  console.log(
    'PASS registration, password visibility, job tracking, required fields and failed save retry',
  );

  await size(375);
  await go('resume');
  const review = button('Review with AI');
  assert.ok(await review.isDisabled());
  await field('Resume text').fill('Sample project');
  await page.route('**/api/ai', unavailable, onceOnly);
  await review.click();
  await page.getByRole('alert').waitFor();
  await field('Resume text').fill('Skills and experience');
  await page.getByRole('alert').waitFor({ state: 'hidden' });
  await page.route(
    '**/api/ai',
    async (route) => {
      await button('Cancel').click();
      await route.abort();
    },
    onceOnly,
  );
  await review.click();
  await review.waitFor();
  await save(() => review.click());
  await page.locator('.ai-text strong').waitFor();
  await save(() => button('Run checklist').click());
  await page.reload();
  await page.locator('.ai-text strong').waitFor();
  await field('Resume text').fill('Different resume');
  await save(() => button('Run checklist').click());
  assert.equal(await page.locator('.ai-text').count(), 0);
  await go('practice');
  await save(() => button('Start AI interview').click());
  for (const answer of ['Project', 'Outcome', 'Future']) {
    await field('Your answer').fill(answer);
    if (answer === 'Future') await save(() => button('Finish interview').click());
    else await button('Next question').click();
  }
  await save(() => button('Get AI feedback').click());
  await go('history');
  assert.equal(await page.locator('.answer').count(), 0);
  await page.locator('summary').tap();
  await page.locator('.answer').first().waitFor();
  assert.deepEqual(await page.locator('.answer').allTextContents(), [
    'Project',
    'Outcome',
    'Future',
  ]);
  await go('gaps');
  const compare = button('Compare skills');
  const ratings = page.getByRole('table', { name: 'Skill comparison' });
  assert.ok(await compare.isDisabled());
  await field('Your skills').fill('JS');
  await field('Skills in the job description').fill('JavaScript, TypeScript, Jest');
  await page.route('**/api/ai', unavailable, onceOnly);
  await compare.click();
  await page.getByRole('alert').waitFor();
  assert.equal(await ratings.count(), 0);
  await save(() => compare.click());
  await page.getByText('Coverage · 50%').waitFor();
  assert.deepEqual(await ratings.getByRole('columnheader').allTextContents(), [
    'Skill',
    'Match status',
    'Explanation',
  ]);
  const expectedRatings = [
    ['JavaScript', 'Match', 'JS is short for JavaScript.'],
    ['TypeScript', 'Partial match', 'JavaScript experience helps with TypeScript.'],
    ['Jest', 'No evidence', 'Jest testing is unconfirmed.'],
  ];
  const readRatings = () =>
    ratings.evaluate((table) =>
      Array.from(table.tBodies[0].rows, (row) => Array.from(row.cells, (cell) => cell.textContent)),
    );
  assert.deepEqual(await readRatings(), expectedRatings);
  await field('Your skills').fill('Python');
  assert.equal(await ratings.count(), 0);
  await page.reload();
  await ratings.waitFor();
  assert.deepEqual(await readRatings(), expectedRatings);
  console.log('PASS three-column skill comparison with all match statuses after reload');
  await go('readiness');
  assert.equal(await page.locator('a.task strong').nth(2).textContent(), '50%');
  await go('gaps');
  await save(() => button('Ask AI about transferable skills').click());
  const transfers = page.getByRole('table', { name: 'Transferable skills' });
  await transfers.waitFor();
  assert.equal(await transfers.getByRole('columnheader').count(), 2);
  assert.equal(await transfers.getByRole('rowheader').count(), 2);
  await page.reload();
  await transfers.getByText('Error handling').waitFor();
  await page
    .getByText('Write a typed function and test two edge cases.', { exact: false })
    .waitFor();
  await page.getByText('Coverage · 50%').waitFor();
  console.log('PASS two-column skill advice, practice exercise and unchanged score after reload');
  await save(() => button('Add skill gaps to roadmap').click());
  await page.getByText('Practice TypeScript').waitFor();
  await page.getByText('Practice Jest').waitFor();
  await button('Suggest a practice plan').click();
  await save(() => button('Add selected tasks').click());
  assert.equal(await page.locator('.task').count(), 6);
  await go('email');
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async () => {
          throw new Error('Clipboard unavailable');
        },
      },
    }),
  );
  await field('What is the email about?').fill('Follow up after an interview');
  await page.getByRole('radio').nth(1).check();
  await button('Generate email').click();
  await page.locator('.email-history summary').waitFor();
  await button('Copy email').click();
  await page.getByText('Select the text to copy it manually.').waitFor();
  await page.locator('.email-history summary').click();
  await page.locator('.email-history input').waitFor();
  await go('mentor');
  await button('New chat').click();
  assert.ok(await button('Ask AI Mentor').isDisabled());
  await button('What should I practice today?').click();
  await button('Ask AI Mentor').click();
  await field('Follow-up question').fill('What about tomorrow?');
  await button('Ask AI Mentor').click();
  await page.locator('article').nth(1).waitFor();
  await button('Conversation history').click();
  await page.locator('.mentor-list button').first().click();
  await page.locator('article').nth(1).waitFor();
  console.log(
    'PASS simulated AI failure, cancellation, retry, formatted replies, drafts, follow-ups and interview history',
  );

  await size(320);
  await go('readiness');
  await page.reload();
  await page.waitForFunction(
    () =>
      document.querySelector('.tabs [aria-current]')?.getBoundingClientRect().right <=
      innerWidth + 1,
  );
  const score = page.locator('a.task strong').nth(1);
  assert.equal(await score.textContent(), '100%');
  assert.ok(
    await score.evaluate((e) => e.clientHeight < parseFloat(getComputedStyle(e).lineHeight) * 1.5),
  );
  for (const key of ['home', ...Object.keys(pages)]) {
    await go(key);
    for (const width of [320, 375, 540, 600, 768, 980, 1024, 1366, 1920]) {
      await size(width);
      await noOverflow(key + ' at ' + width);
    }
    const large = await page.addStyleTag({ content: 'html{font-size:32px!important}' });
    for (const width of [320, 768, 1024, 1366]) {
      await size(width);
      await noOverflow(key + ' with enlarged text at ' + width);
      const searchLabel = page.locator('.search-label');
      if (await searchLabel.isVisible()) {
        assert.ok(
          await searchLabel.evaluate(
            (e) => e.getBoundingClientRect().right <= e.parentElement.getBoundingClientRect().right,
          ),
        );
      }
    }
    await large.evaluate((e) => e.remove());
  }
  await page.route('**/api/logout', unavailable, onceOnly);
  await button('Your workspace').click();
  await button('Log out').click();
  await dialog.getByRole('alert').waitFor();
  await button('Log out').click();
  await button('Log In').waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'PASS 12 pages at 9 widths, enlarged text at 4 widths, active tab and readiness scores',
  );
} finally {
  await browser?.close();
  server.close();
  api.locals.close();
}
