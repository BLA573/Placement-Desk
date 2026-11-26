import type { Worker as OcrWorker } from 'tesseract.js';
import { readDocument, type ReadingIssue } from '../domain/document-reading';

export const maxPhotoBytes = 12 * 1024 * 1024;
export class PhotoReadError extends Error {
  constructor(readonly issue: ReadingIssue, message: string) { super(message); }
}

export async function validatePhoto(file: File) {
  if (file.size > maxPhotoBytes) throw new PhotoReadError('file', 'This photo is over 12 MB. Choose a smaller copy.');
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => header[index] === value);
  if (!jpeg && !png) throw new PhotoReadError('file', 'Choose a JPG or PNG photo. PDF and other file types are not supported yet.');
}

async function photoCanvas(url: string, signal: AbortSignal) {
  const image = new Image();
  image.src = url;
  try { await image.decode(); } catch { throw new PhotoReadError('image', 'This image could not be opened. Retake it or choose another photo.'); }
  signal.throwIfAborted();
  if (image.naturalWidth * image.naturalHeight > 52_000_000) throw new PhotoReadError('image', 'This image is too large to read on-device. Crop it to the document page.');
  const longest = Math.max(image.naturalWidth, image.naturalHeight);
  const scale = Math.min(longest < 1000 ? 2 : 1, 2400 / longest);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new PhotoReadError('reader', 'This browser cannot read photos. Use a current browser or enter the details manually.');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function readPhoto(url: string, signal: AbortSignal, progress: (percent: number, checkingLayout: boolean) => void) {
  const canvas = await photoCanvas(url, signal);
  const { createWorker, OEM, PSM } = await import('tesseract.js');
  signal.throwIfAborted();
  const root = `${import.meta.env.BASE_URL}ocr`;
  let worker: OcrWorker | undefined;
  let finished = false;
  let checkingLayout = false;
  let interrupt!: (error: Error) => void;
  const stopped = new Promise<never>((_, reject) => { interrupt = reject; });
  const cancel = () => interrupt(new DOMException('Reading cancelled', 'AbortError'));
  const timeout = window.setTimeout(() => interrupt(new PhotoReadError('timeout', 'The on-device reader took too long. Crop to one page and retry.')), 90_000);
  signal.addEventListener('abort', cancel, { once: true });
  const run = async () => {
    worker = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: `${root}/worker.min.js`, corePath: `${root}/tesseract-core-lstm.wasm.js`, langPath: root,
      workerBlobURL: false, cacheMethod: 'none',
      logger: message => { if (!finished && message.status === 'recognizing text') progress(Math.round(message.progress * 100), checkingLayout); },
      errorHandler: () => interrupt(new PhotoReadError('reader', 'The local OCR engine could not finish. Refresh the app and try the fictional photos to check the reader.')),
    });
    if (finished) { await worker.terminate(); throw new Error('Reading stopped'); }
    const engine = worker;
    const scan = async (mode: typeof PSM.AUTO | typeof PSM.SPARSE_TEXT) => {
      await engine.setParameters({ tessedit_pageseg_mode: mode, user_defined_dpi: '300' });
      const { data } = await engine.recognize(canvas, { rotateAuto: true }, { text: true, blocks: true });
      const lines = data.blocks?.flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines.map(line => ({
        text: line.text, confidence: Math.min(line.confidence, ...line.words.filter(word => /[a-z0-9]/i.test(word.text)).map(word => word.confidence)),
      }))));
      return lines?.length ? lines : data.text.split('\n').map(text => ({ text, confidence: 0 }));
    };
    const first = await scan(PSM.AUTO);
    const reading = readDocument(first);
    if (reading.issue !== 'no-text' && reading.issue !== 'unclear-type' && !(reading.kind !== 'unknown' && !reading.name && !reading.passport && !reading.expiry)) return reading;
    signal.throwIfAborted();
    checkingLayout = true; progress(0, true);
    const second = await scan(PSM.SPARSE_TEXT);
    return readDocument([...first, { text: '—', confidence: 0 }, ...second]);
  };
  try { return await Promise.race([run(), stopped]); }
  finally {
    finished = true;
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
    if (worker) await worker.terminate();
    canvas.width = canvas.height = 0;
  }
}
