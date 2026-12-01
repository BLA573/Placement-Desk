import { describe, expect, it } from 'vitest';
import { evaluateReminders } from '../domain/rules';
import { seedDataset } from '../domain/seed';
import { initialWorkList, selectWorkList } from './work-list';

const now = '2026-11-24T09:00:00Z';

describe('placement work list', () => {
  it('puts the first reminder for each placement in priority order', () => {
    const data = seedDataset(now);
    const reminders = evaluateReminders(data, now);
    const expectedOrder = [...new Set(reminders.map(reminder => reminder.caseId))];
    const rows = selectWorkList(data, reminders, initialWorkList);
    expect(rows).toHaveLength(data.cases.length);
    expect(rows.slice(0, expectedOrder.length).map(row => row.placement.id)).toEqual(expectedOrder);
    expect(rows[0].reminder).toEqual(reminders[0]);
    expect(rows.slice(expectedOrder.length).every(row => !row.reminder)).toBe(true);
  });

  it('keeps seen reminders in Needs attention', () => {
    const data = seedDataset(now);
    const [first] = evaluateReminders(data, now);
    data.acknowledgements[first.id] = { severity: first.severity, at: now };
    const rows = selectWorkList(data, evaluateReminders(data, now), { ...initialWorkList, attentionOnly: true });
    expect(rows[0].reminder).toMatchObject({ id: first.id, acknowledged: true });
    expect(rows.every(row => row.reminder)).toBe(true);
  });

  it('finds worker names and references, formatted placement numbers, and LMS IDs', () => {
    const data = seedDataset(now);
    const reminders = evaluateReminders(data, now);
    for (const search of ['  demo almaZ 09  ', '#009', 'demo-l0009']) {
      expect(selectWorkList(data, reminders, { ...initialWorkList, search }).map(row => row.placement.id)).toEqual(['case-9']);
    }
    const repeat = selectWorkList(data, reminders, { ...initialWorkList, search: 'DEMO-0001' });
    expect(repeat.map(row => row.placement.id).sort()).toEqual(['case-1', 'case-60']);
    expect(selectWorkList(data, reminders, { ...initialWorkList, search: 'DEMO-0001', employer: 'company' }).map(row => row.placement.id)).toEqual(['case-60']);
  });
});
