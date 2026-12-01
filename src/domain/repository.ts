import { datasetSchema, type DemoDataset } from './model';
import { normalizeSeededWorkerName, refreshDemoExamples, seedDataset } from './seed';

export const STORAGE_KEY = 'recruitment-tracker.demo.v1';

export interface DatasetRepository {
  load(): DemoDataset;
  save(data: DemoDataset): void;
}

export function browserRepository(storage: Pick<Storage, 'getItem' | 'setItem'>, now = () => new Date().toISOString()): DatasetRepository {
  return {
    load() {
      let stored: string | null;
      try { stored = storage.getItem(STORAGE_KEY); } catch { throw new Error('Browser storage is unavailable. Allow local storage to save this demo.'); }
      if (stored === null) {
        const data = seedDataset(now());
        this.save(data);
        return data;
      }
      let data: DemoDataset;
      try { data = datasetSchema.parse(JSON.parse(stored)); } catch { throw new Error('Saved demo data is invalid or uses an unsupported version. It has not been overwritten. Reset the fictional data to recover.'); }
      const normalized = { ...data, workers: data.workers.map(normalizeSeededWorkerName) };
      const refreshed = refreshDemoExamples(normalized, now());
      if (refreshed !== normalized) {
        try { this.save(refreshed); } catch { return normalized; }
      }
      return refreshed;
    },
    save(data) {
      datasetSchema.parse(data);
      try { storage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { throw new Error('Could not save: browser storage is unavailable or full. Your form inputs are still here.'); }
    },
  };
}
