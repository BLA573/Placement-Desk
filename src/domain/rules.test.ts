import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';
import { seedDataset } from './seed';
import { dayDifference, deriveCase, evaluateReminders } from './rules';
import { datasetSchema, type DemoDataset, type PlacementCase, type FlightBooking } from './model';
import { changeLifecycle, recordFlightOutcome, rebookFlight, saveCase } from './actions';
import { csvCell, exportCases } from './export';

const now = '2026-11-24T09:00:00Z';

function fixture(patch: Partial<PlacementCase> = {}) {
  const data = seedDataset(now);
  const placement: PlacementCase = { ...data.cases[0], cvStatus: 'approved', contractReceived: true, lmsStatus: 'ISSUED', bookings: [], visaDate: '2026-11-01', visaExpiry: '2026-12-30', ...patch };
  return { ...data, cases: [placement], events: [] };
}

function flight(hours: number, patch: Partial<FlightBooking> = {}): FlightBooking {
  return { id: 'test-booking', airport: 'ADD', zone: 'Africa/Addis_Ababa', departureAt: DateTime.fromISO(now).plus({ hours }).toUTC().toISO()!, departureDate: null, state: 'active', outcome: 'unconfirmed', actualDepartureAt: null, ...patch };
}

describe('calendar and visa rules', () => {
  it('seeds sixty validated fictional cases with repeat placements', () => {
    const data = datasetSchema.parse(seedDataset(now));
    expect(data.cases).toHaveLength(60);
    expect(data.workers).toHaveLength(59);
    expect(data.workers.every(worker => worker.name.startsWith('Demo'))).toBe(true);
  });
  it('uses Addis calendar midnight rather than elapsed hours', () => {
    expect(dayDifference('2026-11-25', '2026-11-24T20:59:00Z')).toBe(1);
    expect(dayDifference('2026-11-25', '2026-11-24T21:00:00Z')).toBe(0);
  });
  it('keeps selection age, visa age, and expiry independent', () => {
    const data = fixture({ selectedDate: '2026-01-01', visaDate: '2026-11-01', visaExpiry: null });
    const derived = deriveCase(data.cases[0], now);
    expect(derived.selectedAge).toBeGreaterThan(300);
    expect(derived.visaAge).toBe(23);
    expect(derived.visaDays).toBeNull();
    expect(derived.visaText).toBe('Expiry unknown');
    expect(evaluateReminders(data, now).some(reminder => reminder.title === 'Visa expired')).toBe(false);
  });
  it('does not invent ages for missing dates', () => {
    const derived = deriveCase(fixture({ visaDate: null, selectedDate: null }).cases[0], now);
    expect(derived.visaAge).toBeNull(); expect(derived.selectedAge).toBeNull();
  });
  it.each([[16, null], [15, 'info'], [8, 'info'], [7, 'warning'], [4, 'warning'], [3, 'critical'], [0, 'critical'], [-1, 'critical']] as const)('assigns one visa urgency band at %s days', (days, severity) => {
    const expiry = DateTime.fromISO(now).setZone('Africa/Addis_Ababa').plus({ days }).toISODate()!;
    const data = fixture({ visaExpiry: expiry });
    expect(deriveCase(data.cases[0], now).visaSeverity).toBe(severity);
    expect(evaluateReminders(data, now).filter(reminder => reminder.category === 'visa')).toHaveLength(severity ? 1 : 0);
  });
  it('remains valid through expiry day', () => {
    const placement = fixture({ visaExpiry: '2026-11-24' }).cases[0];
    expect(deriveCase(placement, '2026-11-24T20:59:59Z').visaText).toBe('Expires today');
    expect(deriveCase(placement, '2026-11-24T21:00:00Z').visaText).toBe('Expired 1d ago');
  });
});

describe('departure logic', () => {
  it.each([[73, null], [72, 'info'], [25, 'info'], [24, 'warning'], [4, 'warning'], [3, 'critical'], [1, 'critical'], [0, 'critical']] as const)('evaluates exact departure %s hours away', (hours, severity) => {
    expect(deriveCase(fixture({ bookings: [flight(hours)] }).cases[0], now).flightSeverity).toBe(severity);
  });
  it('never assumes flown or missed from an elapsed ticket time', () => {
    const data = fixture({ bookings: [flight(-1)] });
    expect(evaluateReminders(data, now)[0].title).toBe('Confirm departure outcome');
    expect(data.cases[0].bookings[0].outcome).toBe('unconfirmed');
    expect(data.cases[0].lifecycle).toBe('active');
  });
  it('keeps date-only tickets date-level until the following local day', () => {
    const data = fixture({ bookings: [flight(0, { departureAt: null, departureDate: '2026-11-24' })] });
    expect(deriveCase(data.cases[0], now).flightText).toBe('Today · time not recorded');
    expect(deriveCase(data.cases[0], now).flightHours).toBeNull();
    expect(deriveCase(data.cases[0], '2026-11-24T21:00:00Z').departurePassed).toBe(true);
  });
  it('warns for departure after expiry but not departure on expiry day', () => {
    expect(deriveCase(fixture({ visaExpiry: '2026-11-24', bookings: [flight(2)] }).cases[0], now).afterExpiry).toBe(false);
    expect(deriveCase(fixture({ visaExpiry: '2026-11-24', bookings: [flight(25)] }).cases[0], now).afterExpiry).toBe(true);
  });
  it('preserves missed booking when rebooking and retires its reminder', () => {
    const data = fixture({ bookings: [flight(-3, { outcome: 'missed' })] });
    const changed = rebookFlight(data.cases[0], flight(100, { id: 'replacement' }));
    expect(changed.bookings[0].state).toBe('superseded');
    expect(changed.bookings[0].outcome).toBe('missed');
    expect(evaluateReminders({ ...data, cases: [changed] }, now).some(reminder => reminder.title.includes('Missed'))).toBe(false);
  });
  it('explicitly confirms and suppresses operational reminders', () => {
    const data = fixture({ visaExpiry: '2026-11-24', bookings: [flight(-1)] });
    const next = recordFlightOutcome(data, data.cases[0].id, 'flown', now);
    expect(next.cases[0].lifecycle).toBe('completed');
    expect(next.cases[0].bookings[0].actualDepartureAt).toBeNull();
    expect(evaluateReminders(next, now)).toHaveLength(0);
  });
  it('cancel and reopen keep historical bookings without reviving reminders', () => {
    const data = fixture({ bookings: [flight(2)] });
    const cancelled = changeLifecycle(data, data.cases[0].id, 'cancelled', now);
    expect(evaluateReminders(cancelled, now)).toHaveLength(0);
    const opened = changeLifecycle(cancelled, data.cases[0].id, 'active', now);
    expect(opened.cases[0].bookings[0].state).toBe('cancelled');
    expect(evaluateReminders(opened, now)).toHaveLength(0);
  });
});

describe('workflow, identity, and acknowledgement', () => {
  it('company interview route does not require CV approval', () => {
    const data = fixture({ employerType: 'company', cvStatus: 'not_submitted', interviewStatus: 'passed' });
    expect(deriveCase(data.cases[0], now).approvalComplete).toBe(true);
    expect(evaluateReminders(data, now)).toHaveLength(0);
  });
  it('accepts out-of-order contract records but still flags missing approval', () => {
    const data = fixture({ cvStatus: 'submitted', contractReceived: true });
    expect(datasetSchema.safeParse(data).success).toBe(true);
    expect(evaluateReminders(data, now).some(reminder => reminder.title === 'CV approval needed')).toBe(true);
  });
  it('acknowledges without resolving and reactivates increased severity', () => {
    const data = fixture({ visaExpiry: '2026-12-01' });
    const reminder = evaluateReminders(data, now)[0];
    const acknowledged: DemoDataset = { ...data, acknowledgements: { [reminder.id]: { severity: reminder.severity, at: now } } };
    expect(evaluateReminders(acknowledged, now)[0].acknowledged).toBe(true);
    expect(evaluateReminders(acknowledged, '2026-11-28T09:00:00Z')[0].acknowledged).toBe(false);
    expect(evaluateReminders(acknowledged, now)).toHaveLength(1);
  });
  it('uses stable identities across polling and note changes', () => {
    const data = fixture({ visaExpiry: '2026-12-01' });
    const first = evaluateReminders(data, now)[0];
    expect(evaluateReminders({ ...data, cases: [{ ...data.cases[0], notes: 'new note' }] }, now)[0].id).toBe(first.id);
  });
  it('reactivates an acknowledged critical reminder when expiry passes', () => {
    const data = fixture({ visaExpiry: '2026-11-24' });
    const first = evaluateReminders(data, now)[0];
    data.acknowledgements[first.id] = { severity: first.severity, at: now };
    expect(evaluateReminders(data, '2026-11-25T09:00:00Z')[0].acknowledged).toBe(false);
  });
  it('can reuse a worker for another placement', () => {
    const data = fixture();
    const worker = data.workers[0];
    const result = saveCase(data, worker, { ...data.cases[0], id: 'second-placement' }, now);
    expect(result.workers).toHaveLength(data.workers.length);
    expect(result.cases).toHaveLength(2);
    expect(result.cases[1].workerId).toBe(worker.id);
  });
  it('validates expiry order and record references', () => {
    expect(datasetSchema.safeParse(fixture({ visaExpiry: '2026-10-31' })).success).toBe(false);
    expect(datasetSchema.safeParse(fixture({ workerId: 'missing' })).success).toBe(false);
  });
  it('escapes and neutralizes CSV formula-like values', () => {
    expect(csvCell(' =SUM(A1)')).toBe('"\' =SUM(A1)"');
    expect(csvCell('a"b,c')).toBe('"a""b,c"');
    const data = fixture();
    expect(exportCases(data, data.cases, now)).toContain('Departure timezone');
    expect(exportCases(data, data.cases, now)).not.toContain('Medical');
  });
});
