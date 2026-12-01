import { expect, test } from '@playwright/test';

test('desktop/mobile presentation, runtime errors, and sensitive asset exclusion', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install({ time: new Date('2026-11-24T09:00:00Z') });
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Work list', exact: true })).toBeVisible();
  await expect(page.locator('.sidebar')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.getByRole('link', { name: 'Add placement', exact: true })).toHaveCSS('background-color', 'rgb(49, 89, 223)');
  await expect(page.getByRole('list', { name: 'Placement results' })).toBeVisible();
  await expect(page.getByRole('table')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeHidden();
  await expect(page.getByRole('button', { name: '+1 day' })).toBeHidden();
  await expect(page.locator('.mobile-nav')).not.toBeVisible();
  await page.screenshot({ path: '/tmp/placement-desk-work-list.png', fullPage: true });
  await page.goto('/cases');
  await expect(page.getByRole('heading', { name: 'Work list', exact: true })).toBeVisible();
  await page.getByText('More options', { exact: true }).click();
  await page.getByRole('button', { name: 'Detailed table' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('textbox', { name: 'Search placements' }).focus();
  await expect(page.locator('.search-field')).toHaveCSS('outline-style', 'solid');
  await page.getByRole('textbox', { name: 'Search placements' }).blur();
  await page.screenshot({ path: '/tmp/placement-desk-cases.png', fullPage: true });
  await page.goto('/cases/new');
  await expect(page.getByRole('heading', { name: 'Add placement', exact: true })).toBeVisible();
  await expect(page.getByLabel('Worker name')).toBeVisible();
  await page.getByLabel('Worker name').focus();
  await page.keyboard.type('Demo Keyboard Worker');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Individual' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('radio', { name: 'Individual' })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Passport or reference (optional)')).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Work list', exact: true })).toBeVisible();
  await expect(page.locator('.sidebar')).not.toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCSS('position', 'fixed');
  await page.screenshot({ path: '/tmp/placement-desk-mobile.png', fullPage: true });
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Reminders', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Reminders', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  const sourceImage = await request.get('/Pasted%20image.png', { headers: { Accept: 'image/png' } });
  expect([403, 404]).toContain(sourceImage.status());
});

test('all redesigned screens fit mobile widths with reachable bottom navigation', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-24T09:00:00Z') });
  for (const width of [320, 390, 700]) {
    await page.setViewportSize({ width, height: 844 });
    for (const route of ['/cases', '/cases/new', '/cases/new/documents', '/cases/case-1', '/cases/case-1/edit?section=travel', '/reminders']) {
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${route} should fit ${width}px`).toBe(true);
      const navigation = page.getByRole('navigation', { name: 'Main navigation' });
      await expect(navigation).toBeVisible();
      await expect(navigation.getByRole('link', { name: 'Work list', exact: true })).toBeInViewport();
      if (width === 390) await page.screenshot({ path: `/tmp/placement-desk-${route.replace(/[^a-z0-9-]/g, '-')}-mobile.png`, fullPage: true });
    }
  }
});
