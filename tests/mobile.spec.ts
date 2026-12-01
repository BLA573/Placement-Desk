import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

async function expectPageFits(page: Page) {
  const viewport = page.viewportSize()!;
  const widths = await page.evaluate(() => ({ layout: window.innerWidth, content: document.documentElement.scrollWidth }));
  expect(widths.layout).toBe(viewport.width);
  expect(widths.content).toBeLessThanOrEqual(viewport.width);
}

test('a phone can schedule Mahi’s flight and see the warning increase', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-24T09:00:00Z') });
  await page.goto('/');
  const search = page.getByRole('textbox', { name: 'Search placements' });
  await search.fill('#017');
  const row = page.getByRole('list', { name: 'Placement results' }).getByRole('listitem');
  const process = row.getByRole('link', { name: 'Process Mahi 17: Add flight date' });
  const view = row.getByRole('link', { name: "View Mahi 17's placement" });
  for (const action of [process, view]) {
    const size = (await action.boundingBox())!;
    expect(size.width).toBeGreaterThanOrEqual(44);
    expect(size.height).toBeGreaterThanOrEqual(44);
  }
  await expectPageFits(page);
  await process.tap();
  const departure = page.getByLabel('Departure date', { exact: true });
  await departure.fill('2026-11-29');
  await expectPageFits(page);
  await page.getByRole('button', { name: 'Save changes' }).tap();

  const travel = page.getByRole('region', { name: 'Travel', exact: true });
  await expect(travel.getByText('5 days left · time not recorded')).toBeVisible();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Work list', exact: true }).tap();
  await expect(search).toHaveValue('#017');
  await expect(row.getByText('Info', { exact: true })).toBeVisible();
  await page.getByText('Demo tools', { exact: true }).tap();
  await page.getByRole('button', { name: '+1 day', exact: true }).tap();
  await expectPageFits(page);
  await page.getByText('Demo tools', { exact: true }).tap();
  await expect(row.getByText('Warning', { exact: true })).toBeVisible();
  await expect(row.locator('.work-flight')).toContainText('4 days left');
});

test('paperwork and advanced search fit in portrait and landscape', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-24T09:00:00Z') });
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/cases/case-7/edit?section=paperwork');
    await expect(page.getByLabel('CV file', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Contract signing date', { exact: true })).toBeVisible();
    await expectPageFits(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'More options', exact: true }).tap();
    await expect(page.getByLabel('Urgency filter')).toBeVisible();
    await page.getByRole('button', { name: 'Detailed table' }).tap();
    await expect(page.getByRole('table')).toBeVisible();
    expect(await page.locator('.table-scroll').evaluate(table => table.scrollWidth > table.clientWidth)).toBe(true);
    await expectPageFits(page);
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Reminders', exact: true }).tap();
    await expect(page.getByRole('heading', { name: 'Reminders', exact: true })).toBeVisible();
    await expectPageFits(page);
  }
});
