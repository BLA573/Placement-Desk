import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const hosted = process.env.SMOKE_URL;
const baseUrl = new URL(hosted || 'http://127.0.0.1:4174/');
assert.ok(['http:', 'https:'].includes(baseUrl.protocol), 'SMOKE_URL must be an HTTP or HTTPS origin');
let server;
let browser;
try {
  if (!hosted) {
    server = spawn('npm', ['run', 'preview', '--', '--port', '4174', '--strictPort'], { stdio: 'inherit', detached: true });
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        const response = await fetch(baseUrl);
        if (response.ok) { ready = true; break; }
      } catch {}
      if (server.exitCode !== null) throw new Error('Production preview exited before starting');
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.ok(ready, 'Production preview must start');
  }
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const page = await browser.newPage();
  const open = async path => {
    const response = await page.goto(new URL(path, baseUrl).href);
    assert.ok(response?.ok(), `The direct URL ${path} must load successfully`);
  };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await open('/');
  await page.getByRole('heading', { name: 'Work list' }).waitFor();
  await page.getByText('Fictional data only', { exact: true }).waitFor();
  await open('/cases/case-1');
  await page.getByRole('heading', { name: 'Hana 01', exact: true }).waitFor();
  await open('/cases/case-1/edit?section=visa');
  await page.getByLabel('Visa expiry date', { exact: true }).waitFor();
  await page.getByLabel('Visa stamped and approved date', { exact: true }).waitFor();
  await open('/cases/case-7');
  await page.getByRole('region', { name: 'Travel', exact: true }).getByText(/days left/).waitFor();
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CV: fictional-cv.txt', exact: true }).click();
  assert.equal((await file).suggestedFilename(), 'fictional-cv.txt');
  await open('/cases/new');
  await page.getByLabel('Worker name').fill('Demo Production Check');
  await page.getByRole('radio', { name: 'Individual' }).check();
  await page.getByRole('button', { name: 'Save placement' }).click();
  await page.getByRole('heading', { name: 'Demo Production Check' }).waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'Demo Production Check' }).waitFor();
  await open('/cases/new/documents');
  await page.getByRole('button', { name: 'Try fictional photos' }).click();
  await page.getByText('2 photos reviewed').waitFor({ timeout: 60_000 });
  assert.equal(await page.getByLabel('Worker name', { exact: true }).inputValue(), 'Hana Example');
  assert.equal(await page.getByLabel('Visa expiry', { exact: true }).inputValue(), '2030-11-26');
  for (const source of ['/Pasted%20image.png', '/new%20project.zip', '/implementation-plan.md', '/.env.local']) {
    const response = await page.request.get(new URL(source, baseUrl).href);
    const isAppShell = response.ok() && response.headers()['content-type']?.startsWith('text/html') && (await response.text()).includes('<div id="root"></div>');
    assert.ok([403, 404].includes(response.status()) || isAppShell, `Private source ${source} must not be served`);
  }
  assert.deepEqual(errors, [], 'Production pages must not raise runtime errors');
  console.log('Production smoke passed: direct routes, create/save/refresh, countdown and fictional CV, local photo recognition, runtime checks, sensitive asset exclusion.');
} finally {
  await browser?.close();
  if (server?.pid) {
    try { process.kill(-server.pid, 'SIGTERM'); } catch {}
  }
}
