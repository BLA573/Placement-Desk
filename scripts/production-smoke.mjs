import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const server = spawn('npm', ['run', 'preview', '--', '--port', '4174', '--strictPort'], { stdio: 'inherit', detached: true });
let browser;
let ready = false;
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch('http://127.0.0.1:4174');
      if (response.ok) { ready = true; break; }
    } catch {}
    if (server.exitCode !== null) throw new Error('Production preview exited before starting');
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.ok(ready, 'Production preview must start');
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:4174/cases/case-1');
  await page.getByRole('heading', { name: 'Demo Hana 01' }).waitFor();
  await page.goto('http://127.0.0.1:4174/cases/new');
  await page.getByLabel('Worker name *').fill('Demo Production Check');
  await page.getByRole('button', { name: /Review/ }).click();
  await page.getByRole('button', { name: 'Create case' }).click();
  await page.getByRole('heading', { name: 'Demo Production Check' }).waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'Demo Production Check' }).waitFor();
  await page.goto('http://127.0.0.1:4174/cases/new/documents');
  await page.getByRole('button', { name: 'Try fictional photos' }).click();
  await page.getByText('2 photos reviewed').waitFor({ timeout: 60_000 });
  assert.equal(await page.getByLabel('Worker name', { exact: true }).inputValue(), 'Hana Example');
  assert.equal(await page.getByLabel('Visa expiry', { exact: true }).inputValue(), '2030-11-26');
  const screenshotResponse = await page.request.get('http://127.0.0.1:4174/Pasted%20image.png');
  assert.ok(!screenshotResponse.headers()['content-type']?.startsWith('image/'), 'Sensitive screenshot must not be served');
  assert.deepEqual(errors, [], 'Production pages must not raise runtime errors');
  console.log('Production smoke passed: direct routes, create/save/refresh, local photo recognition, runtime checks, sensitive asset exclusion.');
} finally {
  await browser?.close();
  if (server.pid) {
    try { process.kill(-server.pid, 'SIGTERM'); } catch {}
  }
}
