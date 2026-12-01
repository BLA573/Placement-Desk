import type { PlacementAttachment } from './model';
import { isSampleAttachment, readSampleAttachment } from './sample-attachments';

export const attachmentFields = ['cvAttachment', 'videoAttachment'] as const;
export type AttachmentField = typeof attachmentFields[number];

export const attachmentOptions = {
  cvAttachment: { label: 'CV', extensions: ['.pdf', '.doc', '.docx', '.txt'], maxMiB: 10 },
  videoAttachment: { label: 'Video', extensions: ['.mp4', '.webm', '.mov'], maxMiB: 100 },
} as const;

const databaseName = 'placement-desk-attachments';
const storeName = 'files';

export function validateAttachment(field: AttachmentField, file: File) {
  const { label, extensions, maxMiB } = attachmentOptions[field];
  if (!extensions.some(extension => file.name.toLowerCase().endsWith(extension))) throw new Error(`${label} file must be ${extensions.join(', ')}.`);
  if (!file.size || file.size > maxMiB * 1024 * 1024) throw new Error(`${label} file must be nonempty and no larger than ${maxMiB} MiB.`);
}

async function withFiles<Result>(mode: IDBTransactionMode, operation: (files: IDBObjectStore) => Result) {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<Result>((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      transaction.onabort = () => reject(transaction.error);
      try {
        const result = operation(transaction.objectStore(storeName));
        transaction.oncomplete = () => resolve(result);
      } catch (failure) {
        transaction.abort();
        reject(failure);
      }
    });
  } finally {
    database.close();
  }
}

export async function writeAttachmentFiles(uploads: { id: string; file: File }[]) {
  try {
    await withFiles('readwrite', files => {
      for (const { id, file } of uploads) files.add(file, id);
    });
  } catch {
    throw new Error('Could not save the files. Browser file storage may be unavailable or full. Your form inputs are still here.');
  }
}

export async function deleteAttachmentFiles(ids: string[]) {
  const localIds = ids.filter(id => !isSampleAttachment(id));
  if (!localIds.length) return;
  await withFiles('readwrite', files => {
    for (const id of localIds) files.delete(id);
  });
}

export function clearAttachmentFiles() {
  return new Promise<void>((resolve, reject) => {
    if (!globalThis.indexedDB) { resolve(); return; }
    const request = indexedDB.deleteDatabase(databaseName);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Another tab is using browser file storage.'));
    request.onsuccess = () => resolve();
  });
}

export async function downloadAttachment(attachment: PlacementAttachment) {
  let file = readSampleAttachment(attachment.id);
  if (!file) {
    try {
      const request = await withFiles('readonly', files => files.get(attachment.id));
      file = request.result;
    } catch { throw new Error('Could not open browser file storage.'); }
  }
  if (!file) throw new Error('This file is no longer in this browser. Add it again from Update paperwork.');
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = attachment.name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
