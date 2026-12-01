import { DateTime } from 'luxon';
import { AIRPORTS, type DemoDataset, type PlacementCase, type Worker } from './model';
import { operatingDate } from './rules';
import { sampleCV, sampleVideo } from './sample-attachments';

const names = ['Hana', 'Selam', 'Meron', 'Ruth', 'Eden', 'Sara', 'Mahi', 'Liya', 'Almaz', 'Rahel'];
const destinations = ['JED', 'MED', 'RUH'];
const seededWorkers = Array.from({ length: 59 }, (_, index) => ({ id: `worker-${index + 1}`, name: `${names[index % names.length]} ${String(index + 1).padStart(2, '0')}`, passport: `DEMO-${String(index + 1).padStart(4, '0')}`, recruiter: ['Demo North team', 'Demo Central team', 'Demo East team'][index % 3] }));
const seededWorkersById = new Map(seededWorkers.map(worker => [worker.id, worker]));
const exampleNote = 'Fictional demonstration record. No real worker information.';
const exampleInitialized = 'Fictional case initialized';
const showcaseVisaDays = [-2, 0, 2, 5, 12, 25, 40, null, 18, 35, 30, 30];
const showcaseFlightHours = [0, 0, 0, 48, 0, 0, 0, 0, -1, -24, -25, 120];
const exampleOverrides: Partial<Record<number, { visaDays?: number | null; flightHours?: number; flightDays?: number }>> = {
  2: { flightDays: 0 },
  3: { flightDays: 1 },
  5: { visaDays: null },
  6: { flightDays: 4 },
  7: { flightDays: 5 },
  13: { visaDays: 8 },
  14: { visaDays: 7 },
  15: { flightHours: 72 },
  17: { visaDays: 30 },
  20: { visaDays: null },
};

export function normalizeSeededWorkerName(worker: Worker): Worker {
  const name = seededWorkersById.get(worker.id)?.name;
  return name && worker.name === `Demo ${name}` ? { ...worker, name } : worker;
}

export function seedDataset(now = new Date().toISOString()): DemoDataset {
  const today = operatingDate(now);
  const date = (offset: number) => today.plus({ days: offset }).toISODate()!;
  const workers = seededWorkers.map(worker => ({ ...worker }));
  const cases: PlacementCase[] = Array.from({ length: 60 }, (_, index) => {
    const caseNumber = index + 1;
    const scenario = index % showcaseVisaDays.length;
    const showcase = index < showcaseVisaDays.length;
    const company = index % 2 !== 0;
    const justStamped = caseNumber === 17;
    const hasSampleFiles = caseNumber === 7;
    const contractReceived = justStamped || ![4, 5].includes(scenario);
    const normalVisaDays = [4, 6, 8].includes(scenario) ? 12 + (index % 3) : 30 + (index % 14);
    const normalFlightHours = scenario === 9 ? -24 : 144 + (index % 5) * 12;
    const {
      visaDays = showcase ? showcaseVisaDays[scenario] : normalVisaDays,
      flightHours = showcase ? showcaseFlightHours[scenario] : normalFlightHours,
      flightDays = scenario === 6 ? 5 + Math.floor(index / showcaseVisaDays.length) : null,
    } = exampleOverrides[caseNumber] ?? {};
    const hasBooking = ![0, 4, 7].includes(scenario);
    const outcome = showcase && scenario === 10 ? 'missed' : scenario === 9 ? 'flown' : 'unconfirmed';
    const bookings: PlacementCase['bookings'] = hasBooking ? [{ id: `booking-${caseNumber}`, airport: 'ADD', zone: AIRPORTS.ADD, departureAt: flightDays === null ? DateTime.fromISO(now).plus({ hours: flightHours }).toUTC().toISO()! : null, departureDate: flightDays === null ? null : date(flightDays), state: 'active', outcome, actualDepartureAt: scenario === 9 ? now : null }] : [];
    if (scenario === 8) bookings.unshift({ id: `old-booking-${caseNumber}`, airport: 'ADD', zone: AIRPORTS.ADD, departureAt: DateTime.fromISO(now).minus({ days: 2 }).toUTC().toISO()!, departureDate: null, state: 'superseded', outcome: 'missed', actualDepartureAt: null });
    return {
      id: `case-${caseNumber}`, number: caseNumber, workerId: `worker-${caseNumber === 60 ? 1 : caseNumber}`,
      employerType: company ? 'company' : 'individual', employer: company ? 'Demo Horizon Company' : 'Demo Individual Employer',
      assignee: ['Demo operator A', 'Demo operator B'][index % 2], destination: destinations[index % 3], selectedDate: date(-40 - index),
      cvStatus: company ? 'not_submitted' : scenario === 0 ? 'submitted' : scenario === 2 ? 'rejected' : 'approved', cvSubmittedDate: company ? null : date(-30), cvDecisionDate: company || scenario === 0 ? null : date(-25),
      cvAttachment: hasSampleFiles ? sampleCV : null, videoAttachment: hasSampleFiles ? sampleVideo : null,
      videoSentTo: hasSampleFiles ? 'Fictional Employer Liaison' : '', videoSentDate: hasSampleFiles ? date(-28) : null,
      interviewStatus: !company ? 'not_scheduled' : scenario === 1 ? 'scheduled' : scenario === 3 ? 'failed' : 'passed', interviewDate: company ? date(scenario === 1 ? 4 : -25) : null,
      contractSignedDate: scenario === 4 && !justStamped ? null : date(-23),
      contractReceived, contractDate: contractReceived ? date(-22) : null,
      lmsId: `DEMO-L${String(caseNumber).padStart(4, '0')}`, lmsStatus: scenario === 7 ? 'NOT RECORDED' : outcome === 'missed' ? 'FLIGHT MISS' : hasBooking ? 'BOOKED' : ['IMPORTED', 'ISSUED', 'CREATED'][index % 3] as PlacementCase['lmsStatus'],
      visaDate: caseNumber === 5 ? null : date(justStamped ? 0 : -20),
      visaStampedDate: [5, 18].includes(caseNumber) ? null : date(justStamped ? 0 : -19),
      visaExpiry: visaDays === null ? null : date(visaDays), bookings,
      lifecycle: scenario === 9 ? 'completed' : scenario === 11 ? 'cancelled' : 'active',
      notes: exampleNote, createdAt: now, updatedAt: now,
    };
  });
  return { version: 1, exampleDate: today.toISODate()!, workers, cases, events: cases.map(placement => ({ id: `event-${placement.id}`, caseId: placement.id, action: exampleInitialized, actor: 'Demo operator', at: now, changes: [] })), acknowledgements: {}, clock: { mode: 'real', at: null } };
}

export function refreshDemoExamples(data: DemoDataset, now: string): DemoDataset {
  if (data.clock.mode === 'simulated' || data.exampleDate === operatingDate(now).toISODate()) return data;

  const initialized = new Map<string, string>();
  const touched = new Set<string>();
  for (const event of data.events) {
    if (event.id === `event-${event.caseId}` && event.action === exampleInitialized && !event.changes.length && !initialized.has(event.caseId)) {
      initialized.set(event.caseId, event.at);
    } else touched.add(event.caseId);
  }

  const workersById = new Map(data.workers.map(worker => [worker.id, worker]));
  const fresh = seedDataset(now);
  const refreshed = new Set<string>();
  const cases = data.cases.map(placement => {
    const example = fresh.cases[placement.number - 1];
    if (example?.id !== placement.id || example.workerId !== placement.workerId || placement.notes !== exampleNote ||
      placement.createdAt !== placement.updatedAt || initialized.get(placement.id) !== placement.createdAt || touched.has(placement.id)) return placement;

    const worker = workersById.get(placement.workerId)!;
    const originalWorker = seededWorkersById.get(placement.workerId)!;
    if (normalizeSeededWorkerName(worker).name !== originalWorker.name || worker.passport !== originalWorker.passport || worker.recruiter !== originalWorker.recruiter) return placement;
    if ((placement.cvAttachment && placement.cvAttachment.id !== example.cvAttachment?.id) ||
      (placement.videoAttachment && placement.videoAttachment.id !== example.videoAttachment?.id)) return placement;

    refreshed.add(placement.id);
    return example;
  });
  if (!refreshed.size) return data;
  const events = data.events.map(event => refreshed.has(event.caseId) ? { ...event, at: now } : event);
  return { ...data, exampleDate: fresh.exampleDate, cases, events };
}
