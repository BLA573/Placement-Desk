import { expect, test } from '@playwright/test';

test('desktop/mobile presentation, runtime errors, and sensitive asset exclusion', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install({ time: new Date('2026-11-24T09:00:00Z') });
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await expect(page.locator('.sidebar')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.getByRole('link', { name: 'New case', exact: true })).toHaveCSS('background-color', 'rgb(49, 89, 223)');
  await expect(page.locator('.metric-card')).toHaveCount(4);
  await expect(page.locator('.metric-card svg')).toHaveCount(0);
  for (const figure of await page.locator('.metric-card>strong').allTextContents()) {
    expect(figure).toMatch(/^(0|[1-9]\d*)$/);
  }
  await expect(page.locator('.eyebrow')).toHaveCSS('letter-spacing', 'normal');
  await expect(page.locator('.mobile-nav')).not.toBeVisible();
  await page.screenshot({ path: '/tmp/placement-desk-dashboard.png', fullPage: true });
  await page.goto('/cases');
  await expect(page.getByRole('heading', { name: 'Cases', exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('textbox', { name: 'Search cases' }).focus();
  await expect(page.locator('.search-field')).toHaveCSS('outline-style', 'solid');
  await page.getByRole('textbox', { name: 'Search cases' }).blur();
  await page.screenshot({ path: '/tmp/placement-desk-cases.png', fullPage: true });
  await page.goto('/cases/new');
  await expect(page.getByRole('heading', { name: 'New case', exact: true })).toBeVisible();
  await expect(page.getByLabel('Worker name *')).toBeVisible();
  await page.getByLabel('Worker name *').focus();
  await page.keyboard.type('Demo Keyboard Worker');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Passport / reference')).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await expect(page.locator('.sidebar')).not.toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCSS('position', 'fixed');
  await page.screenshot({ path: '/tmp/placement-desk-mobile.png', fullPage: true });
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Reminders', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Reminders', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  const sourceImage = await request.get('/Pasted%20image.png');
  expect(sourceImage.status()).toBe(403);
});

test('all redesigned screens fit mobile widths with reachable bottom navigation', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-24T09:00:00Z') });
  for (const width of [320, 390, 700]) {
    await page.setViewportSize({ width, height: 844 });
    for (const route of ['/cases', '/cases/new', '/cases/new/documents', '/cases/case-1', '/reminders']) {
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${route} should fit ${width}px`).toBe(true);
      const navigation = page.getByRole('navigation', { name: 'Main navigation' });
      await expect(navigation).toBeVisible();
      await expect(navigation.getByRole('link', { name: 'Today', exact: true })).toBeInViewport();
      if (width === 390) await page.screenshot({ path: `/tmp/placement-desk-${route.replaceAll('/', '-')}-mobile.png`, fullPage: true });
    }
  }
});
