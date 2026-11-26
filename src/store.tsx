import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DateTime } from 'luxon';
import { browserRepository, STORAGE_KEY } from './domain/repository';
import { seedDataset } from './domain/seed';
import { evaluateReminders } from './domain/rules';
import { type DatasetRepository } from './domain/repository';
import { type DemoDataset, type Reminder } from './domain/model';

type Store = {
  data: DemoDataset; now: string; reminders: Reminder[]; message: string;
  commit: (mutate: (current: DemoDataset) => DemoDataset, success?: string) => void;
  acknowledge: (reminder: Reminder) => void;
  advance: (hours: number) => void; realTime: () => void; reset: () => void;
};
const StoreContext = createContext<Store | null>(null);

export function DemoProvider({ children, repository }: { children: ReactNode; repository?: DatasetRepository }) {
  const repo = useMemo(() => repository ?? browserRepository({ getItem: key => window.localStorage.getItem(key), setItem: (key, value) => window.localStorage.setItem(key, value) }), [repository]);
  const [data, setData] = useState<DemoDataset | null>(null);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [realNow, setRealNow] = useState(new Date().toISOString());
  const load = useCallback(() => {
    try { setData(repo.load()); setLoadError(''); } catch (error) { setLoadError(error instanceof Error ? error.message : 'Could not load the demo'); }
  }, [repo]);
  useEffect(() => {
    load();
    const interval = window.setInterval(() => setRealNow(new Date().toISOString()), 60_000);
    const visible = () => { if (document.visibilityState === 'visible') setRealNow(new Date().toISOString()); };
    const storage = (event: StorageEvent) => { if (event.key === STORAGE_KEY) load(); };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('storage', storage);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', visible); window.removeEventListener('storage', storage); };
  }, [load]);
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(''), 5000);
    return () => window.clearTimeout(timeout);
  }, [message]);
  const reset = () => {
    if (!window.confirm('Replace all edits with new fictional examples? This cannot be undone.')) return;
    try { const next = seedDataset(); repo.save(next); setData(next); setLoadError(''); setMessage('Fictional demo data restored.'); } catch (error) { setLoadError((error as Error).message); }
  };
  if (loadError) return <main className="recovery"><div className="brand-mark">P</div><h1>Let’s recover your demo</h1><p role="alert">{loadError}</p><button className="button button-primary" onClick={reset}>Reset fictional data</button><p className="muted">Your stored data has not been silently replaced. This demo requires available browser storage.</p></main>;
  if (!data) return <main className="recovery">Preparing fictional cases…</main>;
  const now = data.clock.mode === 'simulated' ? data.clock.at! : realNow;
  const reminders = evaluateReminders(data, now);
  const commit = (mutate: (current: DemoDataset) => DemoDataset, success = 'Changes saved in this browser.') => {
    const current = repo.load();
    const next = mutate(current);
    repo.save(next);
    setData(next);
    setRealNow(new Date().toISOString());
    setMessage(success);
  };
  const value: Store = {
    data, now, reminders, message, commit, reset,
    acknowledge: reminder => commit(current => {
      const at = new Date().toISOString();
      return { ...current, acknowledgements: { ...current.acknowledgements, [reminder.id]: { severity: reminder.severity, at } }, events: [...current.events, { id: crypto.randomUUID(), caseId: reminder.caseId, action: 'Reminder acknowledged—not resolved', actor: 'Demo operator', at, changes: [{ field: 'reminder', before: 'Needs attention', after: reminder.title }] }] };
    }, 'Reminder acknowledged—not resolved.'),
    advance: hours => commit(current => ({ ...current, clock: { mode: 'simulated', at: DateTime.fromISO(current.clock.mode === 'simulated' ? current.clock.at! : new Date().toISOString()).plus({ hours }).toUTC().toISO()! } }), 'Simulated clock advanced.'),
    realTime: () => commit(current => ({ ...current, clock: { mode: 'real', at: null } }), 'Returned to real time.'),
  };
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useDemo() {
  const value = useContext(StoreContext);
  if (!value) throw new Error('DemoProvider is required');
  return value;
}
