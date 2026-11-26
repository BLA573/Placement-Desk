import { describe, expect, it, vi } from 'vitest';
import { browserRepository, STORAGE_KEY } from './repository';
import { seedDataset } from './seed';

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
