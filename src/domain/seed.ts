import { DateTime } from 'luxon';
import { AIRPORTS, OPERATING_ZONE, type DemoDataset, type PlacementCase } from './model';

const names = ['Demo Hana', 'Demo Selam', 'Demo Meron', 'Demo Ruth', 'Demo Eden', 'Demo Sara', 'Demo Mahi', 'Demo Liya', 'Demo Almaz', 'Demo Rahel'];
const destinations = ['JED', 'MED', 'RUH'];

export function seedDataset(now = new Date().toISOString()): DemoDataset {
  const today = DateTime.fromISO(now).setZone(OPERATING_ZONE).startOf('day');
  const date = (offset: number) => today.plus({ days: offset }).toISODate()!;
  const workers = Array.from({ length: 59 }, (_, index) => ({ id: `worker-${index + 1}`, name: `${names[index % names.length]} ${String(index + 1).padStart(2, '0')}`, passport: `DEMO-${String(index + 1).padStart(4, '0')}`, recruiter: ['Demo North team', 'Demo Central team', 'Demo East team'][index % 3] }));
  const cases: PlacementCase[] = Array.from({ length: 60 }, (_, index) => {
    const scenario = index % 12;
    const visaExpiry = scenario === 7 ? null : date([-2, 0, 2, 5, 12, 25, 40, 0, 18, 35, -8, 30][scenario]);
    const hours = [-2, 2, 12, 48, 96, 200, 30, 20, -1, 72, -25, 120][scenario];
    const hasBooking = ![0, 4, 7].includes(scenario);
    const outcome = scenario === 10 ? 'missed' : scenario === 9 ? 'flown' : 'unconfirmed';
    const bookings: PlacementCase['bookings'] = hasBooking ? [{ id: `booking-${index + 1}`, airport: 'ADD', zone: AIRPORTS.ADD, departureAt: scenario === 6 ? null : DateTime.fromISO(now).plus({ hours }).toUTC().toISO()!, departureDate: scenario === 6 ? date(1) : null, state: 'active', outcome, actualDepartureAt: scenario === 9 ? now : null }] : [];
    if (scenario === 8) bookings.unshift({ id: `old-booking-${index + 1}`, airport: 'ADD', zone: AIRPORTS.ADD, departureAt: DateTime.fromISO(now).minus({ days: 2 }).toUTC().toISO()!, departureDate: null, state: 'superseded', outcome: 'missed', actualDepartureAt: null });
    return {
      id: `case-${index + 1}`, number: index + 1, workerId: `worker-${index === 59 ? 1 : index + 1}`,
      employerType: index % 2 ? 'company' : 'individual', employer: index % 2 ? 'Demo Horizon Company' : 'Demo Individual Employer',
      assignee: ['Demo operator A', 'Demo operator B'][index % 2], destination: destinations[index % 3], selectedDate: date(-40 - index),
      cvStatus: scenario === 0 ? 'submitted' : scenario === 2 ? 'rejected' : 'approved', cvSubmittedDate: date(-30), cvDecisionDate: scenario === 0 ? null : date(-25),
      interviewStatus: scenario === 1 ? 'scheduled' : scenario === 3 ? 'failed' : 'passed', interviewDate: scenario === 1 ? null : date(-25),
      contractReceived: ![4, 5].includes(scenario), contractDate: [4, 5].includes(scenario) ? null : date(-22),
      lmsId: `DEMO-L${String(index + 1).padStart(4, '0')}`, lmsStatus: scenario === 7 ? 'NOT RECORDED' : scenario === 10 ? 'FLIGHT MISS' : hasBooking ? 'BOOKED' : ['IMPORTED', 'ISSUED', 'CREATED'][index % 3] as PlacementCase['lmsStatus'],
      visaDate: date(-20), visaExpiry, bookings,
      lifecycle: scenario === 9 ? 'completed' : scenario === 11 ? 'cancelled' : 'active',
      notes: 'Fictional demonstration record. No real worker information.', createdAt: now, updatedAt: now,
    };
  });
  return { version: 1, workers, cases, events: cases.map(placement => ({ id: `event-${placement.id}`, caseId: placement.id, action: 'Fictional case initialized', actor: 'Demo operator', at: now, changes: [] })), acknowledgements: {}, clock: { mode: 'real', at: null } };
}
