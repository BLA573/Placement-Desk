import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-24T09:00:00Z') });
});

test('quick creation, focused updates, refresh, and explicit departure', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Work list', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Add placement', exact: true }).click();
  await page.getByLabel('Worker name').fill('Demo Presentation Worker');
  await page.getByLabel('Passport or reference (optional)').fill('DEMO-PITCH');
  await page.getByRole('radio', { name: 'Individual' }).check();
  await page.getByRole('button', { name: 'Save placement' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Presentation Worker' })).toBeVisible();

  await page.getByRole('link', { name: 'Update CV status' }).click();
  await expect(page).toHaveURL(/section=paperwork$/);
  await page.getByLabel('CV status').selectOption('approved');
  await page.getByLabel('Contract received', { exact: true }).selectOption('yes');
  await page.getByLabel('LMS status').selectOption('IMPORTED');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await page.getByRole('link', { name: 'Update visa' }).click();
  await page.getByLabel('Visa expiry date').fill('2027-01-01');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('link', { name: 'Add flight' }).click();
  await page.getByLabel('Departure date', { exact: true }).fill('2026-11-01');
  await page.getByLabel('Departure time (optional)').fill('10:00');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm departure outcome', exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Demo Presentation Worker' })).toBeVisible();
  await expect(page.getByText('IMPORTED', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Confirm flown or missed' }).click();
  await expect(page).toHaveURL(/#travel$/);
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Confirm flown' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm departure outcome', exact: true })).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Confirm flown' }).click();
  await expect(page.getByRole('region', { name: 'Travel' }).getByText('Departure confirmed', { exact: true })).toBeVisible();
  await page.getByText('More details', { exact: true }).click();
  await expect(page.getByText('Departure explicitly confirmed')).toBeVisible();
});

test('company route, worker reuse, advanced filters, and filtered CSV export', async ({ page }) => {
  await page.goto('/cases/new');
  await page.getByLabel('Worker name').fill('Demo Repeat');
  await page.getByLabel('Passport or reference (optional)').fill('DEMO-0001');
  await expect(page.getByText('Matching passport: Hana 01')).toBeVisible();
  await page.getByRole('button', { name: 'Reuse existing worker' }).click();
  await page.getByRole('radio', { name: 'Company' }).check();
  await page.getByRole('button', { name: 'Save placement' }).click();
  await expect(page.getByRole('heading', { name: 'Hana 01', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Update interview' }).click();
  await expect(page.getByLabel('CV status')).toHaveCount(0);
  await page.getByLabel('Interview status').selectOption('passed');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await page.getByRole('link', { name: 'Back to work list' }).click();
  const search = page.getByRole('textbox', { name: 'Search placements' });
  await search.fill('DEMO-0001');
  await expect(page.getByRole('list', { name: 'Placement results' }).getByRole('link', { name: /^Hana 01/ })).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'All placements', exact: true }).getByText('3', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'More options', exact: true }).click();
  await page.getByLabel('Employer filter').selectOption('company');
  await page.getByRole('button', { name: 'Detailed table' }).click();
  const table = page.getByRole('table');
  await expect(table.getByRole('link', { name: /^Hana 01/ })).toHaveCount(2);
  await table.getByRole('link', { name: /^Hana 01/ }).first().click();
  await page.getByRole('link', { name: 'Back to work list' }).click();
  await expect(search).toHaveValue('DEMO-0001');
  await expect(table.getByRole('link', { name: /^Hana 01/ })).toHaveCount(2);
  await page.getByRole('button', { name: 'More options · Filters applied', exact: true }).click();
  await expect(page.getByLabel('Employer filter')).toHaveValue('company');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toContain('fictional-placement-demo');
  const contents = await readFile(await download.path(), 'utf8');
  expect(contents.split('\r\n')).toHaveLength(3);
  expect(contents.match(/Hana 01/g)).toHaveLength(2);
});

test('keyboard search stays in context and Process opens the visa editor', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const search = page.getByRole('textbox', { name: 'Search placements' });
  await search.fill('Liya 08');
  await search.press('Tab');
  await expect(page.getByRole('button', { name: 'All placements' })).toBeFocused();
  await expect(page.getByRole('link', { name: /^Liya 08.*#008/ })).toBeVisible();
  await page.getByRole('link', { name: 'Process Liya 08: Enter expiry date' }).press('Enter');
  await expect(page).toHaveURL(/section=visa$/);
  await expect(page.getByRole('main')).toBeFocused();
  await page.getByLabel('Visa expiry date').fill('2027-01-04');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('region', { name: 'Visa', exact: true }).getByText('04 Jan 2027')).toBeVisible();
  await page.getByRole('link', { name: 'Back to work list' }).click();
  await expect(search).toHaveValue('Liya 08');
  await expect(page.getByText('Visa expiry unknown')).toHaveCount(0);
  await search.fill('No such worker');
  await expect(page.getByRole('heading', { name: 'No matching placements' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await expect(search).toHaveValue('');
  await expect(page.getByRole('list', { name: 'Placement results' }).getByRole('listitem')).toHaveCount(60);
});

test('Process takes a past flight straight to its confirmation controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Search placements' }).fill('#009');
  await page.getByRole('link', { name: 'Process Almaz 09: Confirm flown or missed' }).click();
  await expect(page).toHaveURL(/\/cases\/case-9#travel$/);
  const travel = page.getByRole('region', { name: 'Travel', exact: true });
  await expect(travel).toBeFocused();
  await expect(travel.getByRole('button', { name: 'Confirm flown' })).toBeInViewport();
});

test('View opens the full placement and Edit works when nothing is flagged', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('textbox', { name: 'Search placements' });
  await search.fill('#008');
  await page.getByRole('link', { name: /^View Liya 08/ }).click();
  await expect(page.getByRole('heading', { name: 'Liya 08', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to work list' }).click();
  await search.fill('#010');
  await expect(page.getByRole('link', { name: /^View Rahel 10/ })).toBeVisible();
  await page.getByRole('link', { name: /^Edit Rahel 10/ }).click();
  await expect(page).toHaveURL(/\/cases\/case-10\/edit$/);
  await expect(page.getByRole('heading', { name: 'Update placement' })).toBeVisible();
});

test('date-only rebooking keeps history; seen reminders still need attention', async ({ page }) => {
  await page.goto('/cases/case-11');
  await expect(page.getByRole('region', { name: 'Travel' }).getByText('Missed · rebook needed')).toBeVisible();
  await page.getByRole('link', { name: 'Change flight' }).click();
  await page.getByLabel('Departure date', { exact: true }).fill('2026-12-01');
  await page.getByLabel('Departure time (optional)').fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('region', { name: 'Travel' }).getByText('01 Dec 2026 · Time not recorded')).toBeVisible();
  await page.getByText('More details', { exact: true }).click();
  await expect(page.getByText('Superseded · Missed')).toBeVisible();
  await expect(page.getByText('Missed flight needs rebooking', { exact: true })).toHaveCount(0);

  await expect(page.getByRole('button', { name: '+1 day' })).toBeHidden();
  await page.getByText('Demo tools', { exact: true }).click();
  await page.getByRole('button', { name: '+1 day' }).click();
  await expect(page.getByText(/Simulated time/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Simulated time/)).toBeVisible();
  await expect(page.getByRole('button', { name: '+1 day' })).toBeHidden();
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  await navigation.getByRole('link', { name: 'Reminders' }).click();
  const first = page.locator('.reminder-card').first();
  const path = await first.getByRole('link', { name: 'Open placement' }).getAttribute('href');
  await first.getByRole('button', { name: 'Mark as seen' }).click();
  await expect(first.getByText('Seen', { exact: true })).toBeVisible();
  await navigation.getByRole('link', { name: 'Work list' }).click();
  await page.getByRole('button', { name: 'Needs attention' }).click();
  await expect(page.getByRole('list', { name: 'Placement results' }).locator(`a.work-worker[href="${path}"]`)).toBeVisible();
});

test('invalid storage recovery, mobile navigation, and legacy edit links', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Work list', exact: true })).toBeVisible();
  await page.evaluate(() => localStorage.setItem('recruitment-tracker.demo.v1', '{broken'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Let’s recover your demo' })).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Reset fictional data' }).click();
  await expect(page.getByRole('heading', { name: 'Work list', exact: true })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Reminders' }).click();
  await expect(page.getByRole('heading', { name: 'Reminders', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/cases/case-1/edit');
  await expect(page.getByRole('heading', { name: 'Update placement' })).toBeVisible();
  await page.getByRole('link', { name: /Placement details/ }).click();
  await page.getByLabel('Destination').selectOption('MED');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Individual employer · MED')).toBeVisible();
  await page.goto('/cases/does-not-exist');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});
