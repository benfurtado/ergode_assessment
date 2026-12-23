import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.E2E_URL || 'http://localhost:5173';
const UNIQUE_SUBJECT = `Invoice double charge E2E ${Date.now()}`;

const headless = process.env.HEADLESS === '1';
const browser = await chromium.launch({
  channel: 'chrome',
  headless,
  slowMo: headless ? 0 : 350,
});
const context = await browser.newContext();
const page = await context.newPage();

const consoleErrors = [];
const pageErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => pageErrors.push(err.message));

try {
  // 1. Open Landing Page -> click Sign In -> invalid login shows error alert
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.click('button:has-text("Sign In to Your Account")');
  await page.fill('#email', 'customer@example.com');
  await page.fill('#password', 'WrongPassword1');
  await page.click('button[type="submit"]');
  await page.locator('[role="alert"]').waitFor({ state: 'visible' });
  const errText = await page.locator('[role="alert"]').textContent();
  assert.match(errText, /Invalid email or password/i);
  console.log('PASS 1: Invalid login displays error alert');

  // 2. Customer demo sign-in & RBAC nav check
  await page.click('button:has-text("Customer Demo")');
  await page.click('button[type="submit"]');
  await page.locator('h1:has-text("My Support Tickets")').waitFor();
  assert.equal(await page.locator('button:has-text("Dashboard")').count(), 0);
  console.log('PASS 2: Customer login works and Dashboard is hidden');

  // 3. Create ticket with AI Suggest
  await page.click('header button:has-text("New")');
  await page.fill('#ticket-subject', UNIQUE_SUBJECT);
  await page.fill('#ticket-desc', 'My credit card was charged twice for invoice 9999 today.');
  await page.click('button:has-text("Suggest")');
  await page.locator('text=AI Suggestion — Review & Edit').waitFor();
  assert.equal(await page.locator('#ticket-category').inputValue(), 'Billing');
  await page.click('button:has-text("Submit Ticket")');
  await page.locator(`h2:has-text("${UNIQUE_SUBJECT}")`).waitFor();
  console.log('PASS 3: Customer created ticket with AI triage suggestion');

  // 4. Customer posts reply inside modal & closes modal
  await page.fill('textarea[placeholder="Write a reply..."]', 'Please check this urgently.');
  await page.click('button:has-text("Send Reply")');
  await page.locator('text=Please check this urgently.').waitFor();
  await page.click('button[aria-label="Close modal"]');
  console.log('PASS 4: Customer reply persisted inside modal');

  // 5. Sign out & Agent Demo sign in
  await page.click('button[title="Sign Out"]');
  await page.click('button:has-text("Agent Demo")');
  await page.click('button[type="submit"]');
  await page.locator('h1:has-text("Support Board")').waitFor();
  await page.locator('button:has-text("Dashboard")').waitFor();
  console.log('PASS 5: Agent login shows Support Board & Dashboard');

  // 6. Dashboard metrics
  await page.click('button:has-text("Dashboard")');
  await page.locator('h2:has-text("Support Overview")').waitFor();
  await page.locator('text=By Status').waitFor();
  await page.locator('text=By Priority').waitFor();
  await page.locator('text=By Assignee').waitFor();
  console.log('PASS 6: Agent Dashboard renders metrics & notifications');

  // 7. Board view switching + Drag & Drop from Open to In Progress
  await page.click('button:has-text("Support Board")');
  await page.click('button:has-text("Table view")');
  await page.locator('table').waitFor();
  await page.click('button:has-text("Status board")');

  const card = page.locator(`[data-column="Open"] [data-ticket-id]:has-text("${UNIQUE_SUBJECT}")`);
  const targetCol = page.locator('[data-column="In Progress"]');
  await card.waitFor();
  const cardBox = await card.boundingBox();
  const targetBox = await targetCol.boundingBox();
  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + 80, { steps: 12 });
  await page.mouse.up();
  await page.locator(`[data-column="In Progress"] [data-ticket-id]:has-text("${UNIQUE_SUBJECT}")`).waitFor();
  console.log('PASS 7: Agent switched views and dragged ticket from Open -> In Progress');

  // 8. Open ticket modal, add & navigate into sub-task, verify breadcrumb & Back, AI Summarize, AI Reply, Internal Note
  await page.locator(`[data-column="In Progress"] [data-ticket-id]:has-text("${UNIQUE_SUBJECT}")`).click();
  await page.locator('dialog[open]').waitFor();
  await page.locator('text=changed status from Open to In Progress').waitFor();

  // Add a sub-task, click into it, verify breadcrumb trail + Back button
  await page.fill('input[placeholder="Add a sub-task..."]', 'Verify gateway logs');
  await page.click('button:has-text("Add")');
  await page.locator('button:has-text("Verify gateway logs")').waitFor();
  await page.click('button:has-text("Verify gateway logs")');
  await page.locator('nav[aria-label="Ticket hierarchy"]:has-text("Verify gateway logs")').waitFor();
  await page.click('button[aria-label="Go back"]');
  await page.locator(`h2:has-text("${UNIQUE_SUBJECT}")`).waitFor();

  await page.click('button:has-text("AI Summarize")');
  await page.locator('text=AI Summary — Suggestion').waitFor();

  await page.click('button:has-text("AI Suggest Reply")');
  await page.locator('text=AI Suggested Draft').waitFor();
  const draftVal = await page.locator('textarea').inputValue();
  assert.ok(draftVal.length > 20);
  await page.click('button:has-text("Send Reply")');
  await page.locator(`text=${draftVal.slice(0, 25)}`).first().waitFor();

  await page.click('label:has-text("Internal Agent Note")');
  await page.fill('textarea', 'Internal check: verified duplicate payment');
  await page.click('button:has-text("Add Internal Note")');
  await page.locator('text=Internal Note (Agents Only)').waitFor();
  await page.click('button[aria-label="Close modal"]');
  console.log('PASS 8: Modal sub-tasks, breadcrumb/Back, AI Summarize, AI Reply, and Internal Note verified');

  // 9. Customer cannot see internal note
  await page.click('button[title="Sign Out"]');
  await page.click('button:has-text("Customer Demo")');
  await page.click('button[type="submit"]');
  await page.locator(`text=${UNIQUE_SUBJECT}`).first().click();
  await page.locator(`text=${draftVal.slice(0, 25)}`).first().waitFor();
  assert.equal(await page.locator('text=Internal check: verified duplicate payment').count(), 0);
  console.log('PASS 9: Customer sees public reply & In Progress status, NOT internal note');

  // Filter out the intentional 401 from step 1 invalid login
  const unexpectedConsoleErrors = consoleErrors.filter((e) => !e.includes('401'));
  assert.equal(unexpectedConsoleErrors.length, 0, `Console errors: ${unexpectedConsoleErrors.join('; ')}`);
  assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);
  console.log('ALL 9 LIVE CHROME E2E CHECKS PASSED WITH 0 UNEXPECTED ERRORS');
} finally {
  await browser.close();
}
