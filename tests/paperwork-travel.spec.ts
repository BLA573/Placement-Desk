import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-24T09:00:00Z') });
});

test('fictional files and paperwork stay with the placement after a save and reload', async ({ page }) => {
  await page.goto('/cases/case-7');
  const sampleDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download video: fictional-video.webm' }).click();
  const video = await readFile(await (await sampleDownload).path());
  expect(video.subarray(0, 4)).toEqual(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));

  await page.goto('/cases/case-5/edit?section=paperwork');
  const cv = Buffer.from('Fictional CV for placement #005');
  await page.getByLabel('CV file', { exact: true }).setInputFiles({ buffer: cv, name: 'placement-005.txt', mimeType: 'text/plain' });
  await page.getByLabel('Video file', { exact: true }).setInputFiles({ buffer: video, name: 'placement-005.webm', mimeType: 'video/webm' });
  await page.getByLabel('Video sent to').fill('Fictional Office Liaison');
  await page.getByLabel('Video sent date').fill('2026-11-20');
  await page.getByLabel('Contract signing date').fill('2026-11-19');
  await expect(page.getByLabel('Contract received', { exact: true })).toHaveValue('no');
  await page.getByLabel('Contract receipt date').fill('2026-11-21');
  await page.getByLabel('LMS ID').fill('DEMO-L-TRACK');
  await page.getByLabel('LMS status').selectOption('ISSUED');

  await page.evaluate(() => {
    const savedSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'recruitment-tracker.demo.v1') {
        Storage.prototype.setItem = savedSetItem;
        throw new DOMException('Test quota error', 'QuotaExceededError');
      }
      savedSetItem.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not save');
  await expect(page.getByText('Selected: placement-005.webm')).toBeVisible();
  await expect(page.getByLabel('Contract signing date')).toHaveValue('2026-11-19');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(/\/cases\/case-5$/);
  await page.reload();

  const paperwork = page.getByRole('region', { name: 'Approvals and paperwork' });
  for (const value of ['Fictional Office Liaison', '20 Nov 2026', '19 Nov 2026', 'Received · 21 Nov 2026', 'DEMO-L-TRACK', 'ISSUED']) {
    await expect(paperwork.getByText(value, { exact: true })).toBeVisible();
  }
  for (const [name, expected] of [['Download CV: placement-005.txt', cv], ['Download video: placement-005.webm', video]] as const) {
    const downloading = page.waitForEvent('download');
    await paperwork.getByRole('button', { name }).click();
    expect(await readFile(await (await downloading).path())).toEqual(expected);
  }

  await page.getByRole('link', { name: 'Update paperwork' }).click();
  await page.getByRole('button', { name: 'Remove Video file' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(paperwork.getByRole('button', { name: 'Download video: placement-005.webm' })).toHaveCount(0);
  await expect(paperwork.getByRole('button', { name: 'Download CV: placement-005.txt' })).toBeVisible();
  await page.goto('/cases/case-7');
  await expect(paperwork.getByRole('button', { name: 'Download video: fictional-video.webm' })).toBeVisible();
  await page.getByText('Demo tools', { exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Reset fictional data' }).click();
  await expect(page.getByText('Fictional demo data restored.')).toBeVisible();
  expect(await page.evaluate(async () => (await indexedDB.databases()).map(database => database.name))).not.toContain('placement-desk-attachments');
});

test('the five-day example escalates on the compact list until staff confirm the outcome', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Search placements' }).fill('#007');
  const row = page.getByRole('list', { name: 'Placement results' }).getByRole('listitem');
  await expect(row.locator('.work-flight')).toContainText('5 days left');
  await expect(row.getByText('Info', { exact: true })).toBeVisible();
  await page.getByText('Demo tools', { exact: true }).click();
  for (const [countdown, priority] of [['4 days left', 'Warning'], ['3 days left', 'Warning'], ['2 days left', 'Warning'], ['1 day left', 'Critical'], ['Today', 'Critical'], ['Outcome needed', 'Critical']]) {
    await page.getByRole('button', { name: '+1 day' }).click();
    await expect(row.locator('.work-flight')).toContainText(countdown);
    await expect(row.getByText(priority, { exact: true })).toBeVisible();
  }
  await row.getByRole('link', { name: /Confirm flown or missed/ }).click();
  await expect(page.getByRole('region', { name: 'Travel', exact: true }).getByText('Confirm departure outcome')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm flown' })).toBeVisible();
});

test('an older browser demo restores the priority mix without losing edited records', async ({ page }) => {
  await page.goto('/cases/case-10/edit?section=details');
  await page.getByLabel('Notes').fill('Keep this browser edit.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('link', { name: 'Back to work list' }).click();

  await page.clock.fastForward(7 * 24 * 60 * 60 * 1000);
  const list = page.getByRole('list', { name: 'Placement results' });
  await expect(list.getByText('Critical', { exact: true })).toHaveCount(5);
  await expect(list.getByText('Warning', { exact: true })).toHaveCount(6);
  await expect(list.getByText('Info', { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(list.getByText('Critical', { exact: true })).toHaveCount(5);
  await page.getByRole('textbox', { name: 'Search placements' }).fill('#010');
  await page.getByRole('link', { name: "View Rahel 10's placement" }).click();
  await page.getByText('More details', { exact: true }).click();
  await expect(page.getByText('Keep this browser edit.', { exact: true })).toBeVisible();
});

test('the countdown needs a planned departure and confirmed visa stamp', async ({ page }) => {
  await page.goto('/cases/case-17');
  await expect(page.getByRole('region', { name: 'Visa' }).getByText('Stamped and approved')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Visa ready for travel planning' })).toBeVisible();
  await page.getByRole('link', { name: 'Add flight date', exact: true }).click();
  await page.getByLabel('Departure date', { exact: true }).fill('2026-11-29');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('region', { name: 'Travel', exact: true }).getByText('5 days left · time not recorded')).toBeVisible();

  await page.goto('/cases/case-18');
  const travel = page.getByRole('region', { name: 'Travel', exact: true });
  await expect(travel.getByText('Awaiting visa stamp and approval')).toBeVisible();
  await page.getByRole('link', { name: 'Record visa stamp and approval' }).click();
  await page.getByLabel('Visa stamped and approved date').fill('2026-11-24');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(travel.getByText(/7 days left/)).toBeVisible();
  await page.reload();
  await expect(travel.getByText(/7 days left/)).toBeVisible();
});
