import { expect, test, type Page } from '@playwright/test';
import type { DemoDataset } from '../src/domain/model';

const storageKey = 'recruitment-tracker.demo.v1';
const stored = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as DemoDataset, storageKey);
async function fixture(page: Page, lines: string[]) {
  const image = await page.evaluate(text => {
    const canvas = document.createElement('canvas'); canvas.width = 1120; canvas.height = 620;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'white'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = 'black'; context.font = '38px Arial';
    text.forEach((line, index) => context.fillText(line, 50, 75 * (index + 1)));
    return canvas.toDataURL('image/png').split(',')[1];
  }, lines);
  return { name: 'same-file-name.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') };
}

async function confirmChecks(page: Page) {
  for (const checkbox of await page.getByRole('checkbox', { name: /^I checked / }).all()) await checkbox.check();
}

test('real on-device OCR creates a reviewed case without uploading or storing source material', async ({ page, context, baseURL }) => {
  test.setTimeout(90_000);
  const unexpected: string[] = [];
  const requests: string[] = [];
  context.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    requests.push(request.url());
    if (new URL(request.url()).origin !== new URL(baseURL!).origin || !['GET', 'HEAD'].includes(request.method())) unexpected.push(`${request.method()} ${request.url()}`);
  });
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/cases/new');
  await page.getByRole('link', { name: 'Fill from a photo' }).click();
  const initial = await stored(page);
  await page.getByRole('button', { name: 'Try fictional photos' }).click();
  await expect(page.getByText('2 photos reviewed')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByLabel('Worker name', { exact: true })).toHaveValue('Hana Example');
  await expect(page.getByLabel('Passport number', { exact: true })).toHaveValue('DEMO-7842');
  await expect(page.getByLabel('Visa expiry', { exact: true })).toHaveValue('2030-11-26');
  await expect(page.getByLabel('Employer type')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Save placement' })).toBeDisabled();
  await page.getByRole('button', { name: 'Photo 1', exact: true }).first().click();
  await expect(page.getByAltText('Photo 1 submitted for comparison')).toBeVisible();
  expect(await stored(page)).toEqual(initial);
  await page.getByLabel('Employer type').selectOption('company');
  await expect(page.getByRole('checkbox', { name: /^I checked / })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save placement' }).click();
  await expect(page.getByRole('heading', { name: 'Hana Example' })).toBeVisible();
  const final = await stored(page);
  expect(final.cases.at(-1)).toMatchObject({ visaExpiry: '2030-11-26', visaDate: null, employerType: 'company', interviewStatus: 'not_scheduled' });
  expect(final.workers).toHaveLength(initial.workers.length + 1);
  expect(JSON.stringify(final)).not.toMatch(/Full name:|Valid until:|data:image|blob:|fictional-page-|Training copy/);
  expect(await page.evaluate(async () => [sessionStorage.length, (await indexedDB.databases()).length])).toEqual([0, 0]);
  expect(requests.some(url => url.endsWith('/ocr/worker.min.js'))).toBe(true);
  expect(requests.join('\n')).not.toMatch(/DEMO-7842|Hana(?:%20|\+)Example|fictional-page-|2030-11-26/);
  expect(unexpected).toEqual([]); expect(errors).toEqual([]);
});

test('a passport can start a case; a later matching visa updates only that case', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/cases/new/documents');
  const picker = page.getByLabel('Choose document photos');
  const printed = ['Full name: Mina Example', 'Passport number: DEMO-9154'];
  await picker.setInputFiles(await fixture(page, ['PASSPORT', ...printed, 'Date of expiry: 2036-01-10']));
  await expect(page.getByText('1 photo reviewed')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByLabel('Worker name', { exact: true })).toHaveValue('Mina Example');
  await expect(page.getByLabel('Visa expiry', { exact: true })).toHaveValue('');
  await page.getByLabel('Employer type').selectOption('individual'); await confirmChecks(page);
  await page.getByRole('button', { name: 'Save placement' }).click();
  await page.getByRole('link', { name: 'Add documents' }).click();
  const first = await stored(page);
  await picker.setInputFiles(await fixture(page, ['VISA', printed[0], 'Passport number: DEMO-1111', 'Valid until: 2031-08-17']));
  await expect(page.getByText(/holder details conflict/)).toBeVisible({ timeout: 45_000 });
  await expect(page.getByLabel('Visa expiry', { exact: true })).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Apply changes' })).toBeDisabled();
  await page.getByRole('link', { name: 'Back to placement' }).click();
  expect(await stored(page)).toEqual(first);
  await page.getByRole('link', { name: 'Add documents' }).click();
  await picker.setInputFiles(await fixture(page, ['VISA', ...printed, 'Valid until: 2031-08-17']));
  await expect(page.getByLabel('Visa expiry', { exact: true })).toHaveValue('2031-08-17', { timeout: 45_000 });
  await confirmChecks(page); await page.getByRole('button', { name: 'Apply changes' }).click();
  await expect(page.getByRole('heading', { name: 'Mina Example' })).toBeVisible();
  const next = await stored(page);
  expect(next.workers).toEqual(first.workers);
  expect(next.cases).toHaveLength(first.cases.length);
  expect(next.cases.at(-1)).toMatchObject({ id: first.cases.at(-1)!.id, visaExpiry: '2031-08-17', visaDate: null });
});

test('an unsupported file can be skipped without affecting the case or the other photo', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/cases/new/documents');
  await page.getByRole('button', { name: 'Choose photos' }).waitFor();
  const before = await stored(page);
  const good = await fixture(page, ['PASSPORT', 'Full name: Mina Example', 'Passport number: DEMO-9154']);
  await page.getByLabel('Choose document photos').setInputFiles([good, { name: 'not-a-photo.png', mimeType: 'image/png', buffer: Buffer.from('%PDF-1.4') }]);
  await expect(page.getByText('2 photos reviewed')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText(/PDF and other file types/)).toBeVisible();
  await page.getByRole('button', { name: 'Skip Photo 2' }).click();
  await expect(page.getByLabel('Worker name', { exact: true })).toHaveValue('Mina Example');
  await page.getByRole('link', { name: 'Enter manually instead' }).click();
  await expect(page.getByLabel('Worker name', { exact: true })).toBeVisible();
  expect(await stored(page)).toEqual(before);
});

test('reads passport and visa layouts without an isolated English document title', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/cases/new/documents');
  const passport = await fixture(page, ['SPECIMEN REPUBLIC — PASSPORT / PASSEPORT', 'Surname / Nom: Example', 'Given names / Prénoms: Mina', 'Passport No.: DEMO-9154', 'Nationality: Example']);
  const visa = await fixture(page, ['SPECIMEN REPUBLIC — ELECTRONIC ENTRY VISA', 'Type of visa: Employment', 'Holder name: Mina Example', 'Passport No.: DEMO-9154', 'Visa valid until: 2031-08-17']);
  await page.getByLabel('Choose document photos').setInputFiles([passport, visa]);
  await expect(page.getByText('2 photos reviewed')).toBeVisible({ timeout: 70_000 });
  await expect(page.getByRole('heading', { name: 'Photo 1 · Passport' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Photo 2 · Visa' })).toBeVisible();
  await expect(page.getByLabel('Worker name', { exact: true })).toHaveValue('Mina Example');
  await expect(page.getByLabel('Visa expiry', { exact: true })).toHaveValue('2031-08-17');
});

test('a readable but unclassified photo can be reviewed explicitly; a blank photo cannot', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/cases/new/documents');
  const textOnly = await fixture(page, ['Full name: Mina Example', 'Passport number: DEMO-9154', 'Valid until: 2031-08-17']);
  const blank = await fixture(page, []);
  await page.getByLabel('Choose document photos').setInputFiles([textOnly, blank]);
  await expect(page.getByText('2 photos reviewed')).toBeVisible({ timeout: 70_000 });
  await expect(page.getByRole('heading', { name: 'Photo 1 · Document type unclear' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Photo 2 · No readable text' })).toBeVisible();
  await expect(page.getByLabel('Worker name', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Review as passport' }).click();
  await expect(page.getByLabel('Worker name', { exact: true })).toHaveValue('Mina Example');
  await expect(page.getByRole('checkbox', { name: 'I checked worker name against the photo.' })).not.toBeChecked();
  await expect(page.getByLabel('Visa expiry', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Undo document type' }).click();
  await expect(page.getByLabel('Worker name', { exact: true })).toHaveValue('');
});

test('a browser without a working OCR engine reports the reader error, not an unknown document', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'Worker', { value: class { constructor() { throw new Error('Worker not available in test'); } } }); });
  await page.goto('/cases/new/documents');
  await page.getByLabel('Choose document photos').setInputFiles(await fixture(page, ['PASSPORT', 'Full name: Mina Example']));
  await expect(page.getByRole('heading', { name: 'Photo 1 · Reader unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review as passport' })).toHaveCount(0);
});
