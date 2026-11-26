import { createReadStream, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Plugin } from 'vite';

const resolve = createRequire(import.meta.url).resolve;
const files = new Map(Object.entries({
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  'worker.min.js.LICENSE.txt': 'tesseract.js/dist/worker.min.js.LICENSE.txt',
  'tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
}));

export function localOcrAssets(): Plugin {
  return {
    name: 'local-ocr-assets',
    configureServer(server) {
      server.middlewares.use('/ocr', (request, response, next) => {
        const filename = (request.url ?? '').split('?')[0].slice(1);
        const file = files.get(filename);
        if (!file) return next();
        response.setHeader('Content-Type', filename.endsWith('.js') ? 'application/javascript' : 'application/octet-stream');
        createReadStream(resolve(file)).on('error', next).pipe(response);
      });
    },
    generateBundle() {
      for (const [name, file] of files) this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: readFileSync(resolve(file)) });
    },
  };
}
