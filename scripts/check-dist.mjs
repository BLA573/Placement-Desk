import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';

const output = new URL('../dist/', import.meta.url);
const entries = await readdir(output, { withFileTypes: true });
assert.deepEqual(entries.map(entry => entry.name).sort(), ['assets', 'index.html', 'ocr'], 'The release must contain only the app shell, bundles, and OCR assets');
for (const entry of entries) {
  assert.ok(entry.name === 'index.html' ? entry.isFile() : entry.isDirectory(), `Unexpected output type for ${entry.name}`);
}

const bundles = await readdir(new URL('assets/', output), { withFileTypes: true });
assert.ok(bundles.some(bundle => bundle.name.endsWith('.js')) && bundles.some(bundle => bundle.name.endsWith('.css')), 'The release needs both JavaScript and CSS bundles');
for (const bundle of bundles) {
  assert.ok(bundle.isFile() && /^[\w-]+-[\w-]+\.(js|css)$/.test(bundle.name), `Unexpected release asset: ${bundle.name}`);
}

const ocr = await readdir(new URL('ocr/', output), { withFileTypes: true });
assert.deepEqual(ocr.map(file => file.name).sort(), ['eng.traineddata.gz', 'tesseract-core-lstm.wasm.js', 'worker.min.js', 'worker.min.js.LICENSE.txt'], 'The release must contain the bundled OCR runtime and its license');
assert.ok(ocr.every(file => file.isFile()), 'OCR assets must be regular files');
console.log('Release files verified: app shell, generated bundles, and local OCR assets.');
