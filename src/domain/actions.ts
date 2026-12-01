import { currentBooking, datasetSchema, normalizePassport, type DemoDataset, type FlightBooking, type PlacementCase, type Worker } from './model';

export function emptyCase(now = new Date().toISOString()): PlacementCase {
  return {
    id: crypto.randomUUID(), number: 1, workerId: '', employerType: 'individual', employer: '', assignee: '', destination: '', selectedDate: null,
    cvStatus: 'not_submitted', cvSubmittedDate: null, cvDecisionDate: null, interviewStatus: 'not_scheduled', interviewDate: null,
    cvAttachment: null, videoAttachment: null, videoSentTo: '', videoSentDate: null,
    contractSignedDate: null, contractReceived: false, contractDate: null, lmsId: '', lmsStatus: 'NOT RECORDED', visaDate: null, visaStampedDate: null, visaExpiry: null,
    bookings: [], lifecycle: 'active', notes: '', createdAt: now, updatedAt: now,
  };
}

function event(data: DemoDataset, placement: PlacementCase, action: string, changes: { field: string; before: string; after: string }[], at: string): DemoDataset {
  return { ...data, events: [...data.events, { id: crypto.randomUUID(), caseId: placement.id, action, actor: 'Demo operator', at, changes }] };
}

export function saveCase(data: DemoDataset, worker: Worker, draft: PlacementCase, at = new Date().toISOString()): DemoDataset {
  const oldCase = data.cases.find(placement => placement.id === draft.id);
  const oldWorker = data.workers.find(candidate => candidate.id === worker.id);
  const savedWorker = { ...worker, name: worker.name.trim(), passport: normalizePassport(worker.passport), recruiter: worker.recruiter.trim() };
  const placement = { ...draft, videoSentTo: draft.videoSentTo.trim(), workerId: savedWorker.id, number: oldCase?.number ?? Math.max(0, ...data.cases.map(candidate => candidate.number)) + 1, updatedAt: at };
  const changes: { field: string; before: string; after: string }[] = [];
  if (oldCase) {
    for (const field of Object.keys(placement) as (keyof PlacementCase)[]) {
      if (field === 'updatedAt' || field === 'bookings') continue;
      if (JSON.stringify(oldCase[field]) === JSON.stringify(placement[field])) continue;
      if (field === 'cvAttachment' || field === 'videoAttachment') changes.push({ field, before: oldCase[field]?.name ?? 'Not recorded', after: placement[field]?.name ?? 'Not recorded' });
      else changes.push({ field, before: String(oldCase[field] ?? 'Not recorded'), after: String(placement[field] ?? 'Not recorded') });
    }
    if (JSON.stringify(oldCase.bookings) !== JSON.stringify(placement.bookings)) changes.push({ field: 'bookings', before: bookingSummary(currentBooking(oldCase)), after: bookingSummary(currentBooking(placement)) });
  }
  if (oldWorker) for (const field of ['name', 'passport', 'recruiter'] as const) if (oldWorker[field] !== savedWorker[field]) changes.push({ field, before: oldWorker[field], after: savedWorker[field] });
  let next: DemoDataset = {
    ...data,
    workers: oldWorker ? data.workers.map(candidate => candidate.id === savedWorker.id ? savedWorker : candidate) : [...data.workers, savedWorker],
    cases: oldCase ? data.cases.map(candidate => candidate.id === placement.id ? placement : candidate) : [...data.cases, placement],
  };
  if (!oldCase || changes.length) next = event(next, placement, oldCase ? 'Case updated' : 'Case created', changes, at);
  return datasetSchema.parse(next);
}

function bookingSummary(booking: FlightBooking | null) {
  return booking ? `${booking.airport} ${booking.departureAt || booking.departureDate} (${booking.outcome})` : 'No ticket';
}

export function rebookFlight(placement: PlacementCase, booking: FlightBooking): PlacementCase {
  return { ...placement, bookings: [...placement.bookings.map(candidate => candidate.state === 'active' ? { ...candidate, state: 'superseded' as const } : candidate), booking] };
}

export function recordFlightOutcome(data: DemoDataset, caseId: string, outcome: 'flown' | 'missed', at = new Date().toISOString()): DemoDataset {
  const placement = data.cases.find(candidate => candidate.id === caseId);
  if (!placement || placement.lifecycle !== 'active' || !currentBooking(placement)) throw new Error('An active case with a current booking is required.');
  const changed = { ...placement, lifecycle: outcome === 'flown' ? 'completed' as const : 'active' as const, updatedAt: at, bookings: placement.bookings.map(booking => booking.state === 'active' ? { ...booking, outcome } : booking) };
  return datasetSchema.parse(event({ ...data, cases: data.cases.map(candidate => candidate.id === caseId ? changed : candidate) }, changed, outcome === 'flown' ? 'Departure explicitly confirmed' : 'Flight explicitly marked missed', [{ field: 'flight outcome', before: currentBooking(placement)!.outcome, after: outcome }], at));
}

export function changeLifecycle(data: DemoDataset, caseId: string, lifecycle: 'active' | 'cancelled', at = new Date().toISOString()): DemoDataset {
  const placement = data.cases.find(candidate => candidate.id === caseId);
  if (!placement) throw new Error('Case not found');
  const changed: PlacementCase = { ...placement, lifecycle, updatedAt: at, bookings: placement.bookings.map(booking => booking.state === 'active' && (lifecycle === 'cancelled' || placement.lifecycle === 'completed') ? { ...booking, state: lifecycle === 'cancelled' ? 'cancelled' : 'superseded' } : booking) };
  return datasetSchema.parse(event({ ...data, cases: data.cases.map(candidate => candidate.id === caseId ? changed : candidate) }, changed, lifecycle === 'active' ? 'Case reopened' : 'Case cancelled', [{ field: 'lifecycle', before: placement.lifecycle, after: lifecycle }], at));
}
