import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-24T09:00:00Z') });
});

test('individual case works from creation through refresh and explicit departure', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'New case', exact: true }).click();
  await page.getByLabel('Worker name *').fill('Demo Presentation Worker');
  await page.getByLabel('Passport / reference').fill('DEMO-PITCH');
  await page.getByLabel('Destination', { exact: true }).selectOption('JED');
  await page.getByRole('button', { name: /Workflow/ }).click();
  await page.getByLabel('CV status').selectOption('approved');
  await page.getByLabel('Contract received / dropped').selectOption('yes');
  await page.getByLabel('LMS / LMIS status').selectOption('IMPORTED');
  await page.getByRole('button', { name: /Visa & travel/ }).click();
  await page.getByLabel('Visa expiry date').fill('2027-01-01');
  await page.getByLabel('A ticket / departure is recorded').check();
  await page.getByLabel('Departure date', { exact: true }).fill('2026-11-01');
  await page.getByLabel('Departure time', { exact: true }).fill('10:00');
  await page.getByRole('button', { name: /Review/ }).click();
  await page.getByRole('button', { name: 'Create case' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Presentation Worker' })).toBeVisible();
  await expect(page.getByText('Confirm departure outcome', { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Demo Presentation Worker' })).toBeVisible();
  await expect(page.getByText('IMPORTED', { exact: false }).first()).toBeVisible();
  page.on('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Confirm flown' }).click();
  await expect(page.getByText('Departure explicitly confirmed')).toBeVisible();
  await expect(page.getByText('Departure confirmed', { exact: true }).first()).toBeVisible();
});

test('company route, worker reuse, filters, and CSV export', async ({ page }) => {
  await page.goto('/cases/new');
  await page.getByLabel('Worker name *').fill('Demo Repeat');
  await page.getByLabel('Passport / reference').fill('DEMO-0001');
  await expect(page.getByText('Matching passport:', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Reuse existing worker' }).click();
  await page.getByLabel('Employer type *').selectOption('company');
  await page.getByRole('button', { name: /Workflow/ }).click();
  await expect(page.getByLabel('CV status')).toHaveCount(0);
  await page.getByLabel('Interview status').selectOption('passed');
  await page.getByRole('button', { name: /Review/ }).click();
  await page.getByRole('button', { name: 'Create case' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Hana 01' })).toBeVisible();
  await page.goto('/cases');
  await page.getByRole('textbox', { name: 'Search cases' }).fill('DEMO-0001');
  await expect(page.getByRole('table').getByRole('link', { name: 'Demo Hana 01', exact: false })).toHaveCount(3);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await downloading).suggestedFilename()).toContain('fictional-placement-demo');
});

test('clock advances, reminders acknowledge without resolving, and rebook preserves history', async ({ page }) => {
  await page.goto('/cases/case-11');
  await expect(page.getByText('Missed flight needs rebooking', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Change / rebook' }).click();
  await page.getByRole('button', { name: /Visa & travel/ }).click();
  await page.getByLabel('Departure date', { exact: true }).fill('2026-12-01');
  await page.getByLabel('Departure time', { exact: true }).fill('12:00');
  await page.getByRole('button', { name: /Review/ }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('superseded', { exact: true })).toBeVisible();
  await expect(page.getByText('missed', { exact: true })).toBeVisible();
  await expect(page.getByText('Missed flight needs rebooking', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '+1 day' }).click();
  await expect(page.getByText('Simulated time', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Simulated time', { exact: false })).toBeVisible();
  await page.goto('/reminders');
  const first = page.locator('.reminder-card').first();
  const title = await first.locator('h3').textContent();
  await first.getByRole('button', { name: 'Acknowledge' }).click();
  const same = page.locator('.reminder-card').filter({ has: page.getByRole('heading', { name: title!, exact: true }) }).first();
  await expect(same.getByText('Seen', { exact: true })).toBeVisible();
  await expect(same.getByRole('link', { name: 'Open case' })).toBeVisible();
});

test('invalid storage recovery and mobile navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('recruitment-tracker.demo.v1', '{broken'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Let’s recover your demo' })).toBeVisible();
  page.on('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Reset fictional data' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: /Cases/ }).click();
  await expect(page.getByRole('heading', { name: 'Cases', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/cases/does-not-exist');
  await expect(page.getByRole('heading', { name: 'This page isn’t in the workspace.' })).toBeVisible();
});
