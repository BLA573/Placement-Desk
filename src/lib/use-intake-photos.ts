import { useEffect, useRef, useState } from 'react';
import type { ReadPage } from '../domain/document-evidence';
import { selectDocumentType, type DocumentKind, type Reading } from '../domain/document-reading';
import { PhotoReadError, readPhoto, validatePhoto } from './read-photo';

export type IntakePhoto = ReadPage & { url?: string; original?: Reading };

export function useIntakePhotos() {
  const [pages, setPages] = useState<IntakePhoto[]>([]);
  const [working, setWorking] = useState('');
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const urls = useRef(new Set<string>());
  const sequence = useRef(0);
  const release = (url?: string) => { if (url && urls.current.delete(url)) URL.revokeObjectURL(url); };
  useEffect(() => () => {
    active.current?.abort(); active.current = null;
    for (const url of urls.current) release(url);
  }, []);

  const remove = (page: IntakePhoto) => {
    release(page.url);
    setPages(current => current.filter(candidate => candidate.id !== page.id));
    setError('');
  };

  const chooseType = (id: string, kind?: DocumentKind) => setPages(current => current.map(page => {
    if (page.id !== id) return page;
    const original = page.original ?? page.reading;
    const reading = kind ? selectDocumentType(original, kind) : original;
    return reading ? { ...page, reading, original: kind ? original : undefined } : page;
  }));

  const add = async (source: File[] | (() => Promise<File[]>), replacing?: IntakePhoto) => {
    if (active.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setError(''); setWorking('Preparing photos…');
    try {
      const files = typeof source === 'function' ? await source() : source;
      if (pages.length - Number(!!replacing) + files.length > 4) throw new Error('Review up to four photos at a time. Skip an extra page first.');
      for (const file of files) {
        signal.throwIfAborted();
        const id = crypto.randomUUID();
        const label = replacing?.label ?? `Photo ${++sequence.current}`;
        setWorking(`Reading ${label.toLowerCase()} on this device…`);
        let url: string | undefined;
        let reading: Reading;
        try {
          await validatePhoto(file);
          signal.throwIfAborted();
          url = URL.createObjectURL(file); urls.current.add(url);
          reading = await readPhoto(url, signal, (percent, checkingLayout) => { if (!signal.aborted) setWorking(`${checkingLayout ? 'Checking a second text layout for' : 'Reading'} ${label.toLowerCase()} · ${percent}%`); });
        } catch (failure) {
          if (signal.aborted) { release(url); signal.throwIfAborted(); }
          reading = failure instanceof PhotoReadError ? { kind: 'unknown', issue: failure.issue, notes: [failure.message] }
            : { kind: 'unknown', issue: 'reader', notes: ['The on-device reader did not start or finish. Refresh the app and try the fictional photos; if they also fail, try a current browser.'] };
        }
        if (signal.aborted) { release(url); break; }
        const page = { id, label, url, reading };
        if (replacing) release(replacing.url);
        setPages(current => replacing ? current.map(old => old.id === replacing.id ? page : old) : [...current, page]);
      }
    } catch (failure) {
      if (!signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not open these photos.');
    } finally {
      if (active.current === controller) { active.current = null; setWorking(''); }
    }
  };
  return { pages, working, error, add, remove, chooseType, stop: () => active.current?.abort() };
}
