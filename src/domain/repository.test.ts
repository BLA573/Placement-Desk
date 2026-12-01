import { describe, expect, it, vi } from 'vitest';
import { emptyCase, saveCase } from './actions';
import { browserRepository, STORAGE_KEY } from './repository';
import { evaluateReminders } from './rules';
import { seedDataset } from './seed';
import { initialWorkList, selectWorkList } from '../lib/work-list';

const seededAt = '2026-11-24T09:00:00Z';
const later = '2026-12-01T09:00:00Z';

describe('validated browser persistence', () => {
  it('initializes only missing data and persists edits', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    const repo = browserRepository(storage);
    const data = repo.load();
    data.cases[0].notes = 'A saved fictional note';
    repo.save(data);
    expect(repo.load().cases[0].notes).toBe('A saved fictional note');
  });
  it('drops the old prefix from seeded names without resetting browser data', () => {
    const data = seedDataset();
    data.workers[0].name = 'Demo Hana 01';
    data.workers[1].name = 'Demo Renamed Worker';
    data.cases[0].notes = 'Keep this saved note';
    const setItem = vi.fn();
    const repo = browserRepository({ getItem: () => JSON.stringify(data), setItem });
    const loaded = repo.load();
    expect(loaded.workers[0].name).toBe('Hana 01');
    expect(loaded.workers[1].name).toBe('Demo Renamed Worker');
    expect(loaded.cases[0].notes).toBe('Keep this saved note');
    expect(setItem).not.toHaveBeenCalled();
  });
  it('defaults the new fields without treating old receipt and issue dates as approvals', () => {
    const data = seedDataset(seededAt);
    const newFields = ['contractSignedDate', 'visaStampedDate', 'cvAttachment', 'videoAttachment', 'videoSentTo', 'videoSentDate'];
    const cases = data.cases.map(placement => Object.fromEntries(Object.entries(placement).filter(([key]) => !newFields.includes(key))));
    const setItem = vi.fn();
    const repo = browserRepository({ getItem: () => JSON.stringify({ ...data, cases }), setItem }, () => seededAt);
    const loaded = repo.load();
    expect(loaded.cases[6]).toEqual({
      ...cases[6], contractSignedDate: null, visaStampedDate: null, cvAttachment: null, videoAttachment: null, videoSentTo: '', videoSentDate: null,
    });
    expect(loaded.events).toEqual(data.events);
    expect(setItem).not.toHaveBeenCalled();
  });
  it('refreshes aged examples to five Critical rows plus Warning and Info', () => {
    const old = seedDataset(seededAt);
    const rowsAt = (data: typeof old) => selectWorkList(data, evaluateReminders(data, later), initialWorkList);
    expect(rowsAt(old).filter(row => row.reminder?.severity === 'critical').length).toBeGreaterThan(5);

    let saved = JSON.stringify(old);
    const setItem = vi.fn((key: string, value: string) => { if (key === STORAGE_KEY) saved = value; });
    const repo = browserRepository({ getItem: () => saved, setItem }, () => later);
    const rows = rowsAt(repo.load());
    expect(rows.filter(row => row.reminder?.severity === 'critical')).toHaveLength(5);
    expect(rows.filter(row => row.reminder?.severity === 'warning')).toHaveLength(6);
    expect(rows.filter(row => row.reminder?.severity === 'info').length).toBeGreaterThan(6);
    expect(repo.load().exampleDate).toBe('2026-12-01');
    expect(setItem).toHaveBeenCalledTimes(1);
  });
  it('upgrades old examples even on the same day without replacing saved work', () => {
    const data = seedDataset(seededAt);
    const edited = data.cases[0];
    const updated = saveCase(data, data.workers[0], { ...edited, visaExpiry: '2026-11-16', cvAttachment: { id: 'local-cv', name: 'saved-cv.pdf' } }, seededAt);
    const added = emptyCase(seededAt);
    const old = saveCase(updated, { id: 'added-worker', name: 'Saved fictional worker', passport: '', recruiter: '' }, added, seededAt);
    delete old.exampleDate;
    old.cases[22].visaExpiry = '2026-11-16';
    old.cases[23].notes = 'Saved note';
    old.workers[1].name = 'Renamed example worker';
    const repo = browserRepository({ getItem: () => JSON.stringify(old), setItem: vi.fn() }, () => seededAt);
    const loaded = repo.load();

    expect(loaded.cases[22]).toEqual(seedDataset(seededAt).cases[22]);
    expect(loaded.cases[0]).toEqual(old.cases[0]);
    expect(loaded.cases[1]).toEqual(old.cases[1]);
    expect(loaded.cases[23]).toEqual(old.cases[23]);
    expect(loaded.cases.at(-1)).toEqual(old.cases.at(-1));
    expect(loaded.workers).toEqual(old.workers);
    expect(loaded.events.filter(event => event.caseId === edited.id || event.caseId === added.id)).toEqual(old.events.filter(event => event.caseId === edited.id || event.caseId === added.id));
    expect(evaluateReminders(loaded, seededAt).some(reminder => reminder.caseId === edited.id && reminder.severity === 'critical')).toBe(true);
  });
  it('keeps the stored dates while the demo clock is simulated', () => {
    const data = seedDataset(seededAt);
    data.clock = { mode: 'simulated', at: later };
    const setItem = vi.fn();
    const repo = browserRepository({ getItem: () => JSON.stringify(data), setItem }, () => later);
    expect(repo.load()).toEqual(data);
    expect(setItem).not.toHaveBeenCalled();
  });
  it('does not overwrite malformed or unsupported saved data', () => {
    const setItem = vi.fn();
    const repo = browserRepository({ getItem: () => '{broken', setItem });
    expect(() => repo.load()).toThrow('has not been overwritten');
    expect(setItem).not.toHaveBeenCalled();
    const wrongVersion = browserRepository({ getItem: () => JSON.stringify({ ...seedDataset(), version: 2 }), setItem });
    expect(() => wrongVersion.load()).toThrow('unsupported version');
  });
  it('reports unavailable and full storage rather than claiming success', () => {
    const repo = browserRepository({ getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); } });
    expect(() => repo.load()).toThrow('unavailable');
    expect(() => repo.save(seedDataset())).toThrow('Your form inputs are still here');
  });
  it('uses the documented versioned key', () => {
    const setItem = vi.fn();
    browserRepository({ getItem: () => null, setItem }).load();
    expect(setItem).toHaveBeenCalledWith(STORAGE_KEY, expect.any(String));
  });
});
