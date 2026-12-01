import { DateTime } from 'luxon';
import { z } from 'zod';

export const OPERATING_ZONE = 'Africa/Addis_Ababa';
export const LMS_STATUSES = ['NOT RECORDED', 'CREATED', 'IMPORTED', 'ISSUED', 'BOOKED', '2B CANCELED', 'FLIGHT MISS'] as const;
export const CV_STATUSES = ['not_submitted', 'submitted', 'approved', 'rejected'] as const;
export const INTERVIEW_STATUSES = ['not_scheduled', 'scheduled', 'passed', 'failed'] as const;
export const AIRPORTS: Record<string, string> = { ADD: OPERATING_ZONE, JED: 'Asia/Riyadh', MED: 'Asia/Riyadh', RUH: 'Asia/Riyadh' };

const calendarDate = z.string().refine(value => /^\d{4}-\d{2}-\d{2}$/.test(value) && DateTime.fromISO(value).isValid, 'Enter a valid calendar date');
const instant = z.string().refine(value => /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && DateTime.fromISO(value).isValid, 'Enter a valid timestamp with timezone');
const optionalDate = calendarDate.nullable();
const optionalAttachment = z.object({ id: z.string().min(1), name: z.string().min(1) }).nullable().default(null);

export const workerSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Worker name is required'),
  passport: z.string(),
  recruiter: z.string(),
});

export const bookingSchema = z.object({
  id: z.string().min(1),
  airport: z.enum(['ADD', 'JED', 'MED', 'RUH']),
  zone: z.string().refine(value => DateTime.now().setZone(value).isValid, 'Invalid timezone'),
  departureAt: instant.nullable(),
  departureDate: optionalDate,
  state: z.enum(['active', 'superseded', 'cancelled']),
  outcome: z.enum(['unconfirmed', 'flown', 'missed']),
  actualDepartureAt: instant.nullable(),
}).superRefine((booking, context) => {
  if (!!booking.departureAt === !!booking.departureDate) context.addIssue({ code: 'custom', message: 'Provide an exact departure or a date-only departure', path: ['departureDate'] });
  if (booking.zone !== AIRPORTS[booking.airport]) context.addIssue({ code: 'custom', message: 'Timezone must match the departure airport', path: ['zone'] });
});

export const caseSchema = z.object({
  id: z.string().min(1),
  number: z.number().int().positive(),
  workerId: z.string().min(1),
  employerType: z.enum(['individual', 'company']),
  employer: z.string(),
  assignee: z.string(),
  destination: z.string(),
  selectedDate: optionalDate,
  cvStatus: z.enum(CV_STATUSES),
  cvSubmittedDate: optionalDate,
  cvDecisionDate: optionalDate,
  cvAttachment: optionalAttachment,
  videoAttachment: optionalAttachment,
  videoSentTo: z.string().trim().default(''),
  videoSentDate: optionalDate.default(null),
  interviewStatus: z.enum(INTERVIEW_STATUSES),
  interviewDate: optionalDate,
  contractSignedDate: optionalDate.default(null),
  contractReceived: z.boolean(),
  contractDate: optionalDate,
  lmsId: z.string(),
  lmsStatus: z.enum(LMS_STATUSES),
  visaDate: optionalDate,
  visaStampedDate: optionalDate.default(null),
  visaExpiry: optionalDate,
  bookings: z.array(bookingSchema),
  lifecycle: z.enum(['active', 'completed', 'cancelled']),
  notes: z.string(),
  createdAt: instant,
  updatedAt: instant,
}).superRefine((placement, context) => {
  if (placement.visaDate && placement.visaExpiry && placement.visaExpiry < placement.visaDate) context.addIssue({ code: 'custom', message: 'Expiry cannot precede the visa date', path: ['visaExpiry'] });
  if (placement.visaDate && placement.visaStampedDate && placement.visaStampedDate < placement.visaDate) context.addIssue({ code: 'custom', message: 'Stamp and approval cannot precede the visa issue date', path: ['visaStampedDate'] });
  if (placement.bookings.filter(booking => booking.state === 'active').length > 1) context.addIssue({ code: 'custom', message: 'Only one booking can be active', path: ['bookings'] });
  if (new Set(placement.bookings.map(booking => booking.id)).size !== placement.bookings.length) context.addIssue({ code: 'custom', message: 'Booking IDs must be unique', path: ['bookings'] });
});

export const eventSchema = z.object({
  id: z.string(), caseId: z.string(), action: z.string(), actor: z.literal('Demo operator'), at: instant,
  changes: z.array(z.object({ field: z.string(), before: z.string(), after: z.string() })),
});

export const datasetSchema = z.object({
  version: z.literal(1),
  exampleDate: calendarDate.optional(),
  workers: z.array(workerSchema),
  cases: z.array(caseSchema),
  events: z.array(eventSchema),
  acknowledgements: z.record(z.string(), z.object({ severity: z.enum(['info', 'warning', 'critical']), at: instant })),
  clock: z.object({ mode: z.enum(['real', 'simulated']), at: instant.nullable() }),
}).superRefine((data, context) => {
  const workerIds = new Set(data.workers.map(worker => worker.id));
  const caseIds = new Set(data.cases.map(placement => placement.id));
  if (workerIds.size !== data.workers.length || caseIds.size !== data.cases.length) context.addIssue({ code: 'custom', message: 'Duplicate record IDs' });
  if (new Set(data.cases.map(placement => placement.number)).size !== data.cases.length) context.addIssue({ code: 'custom', message: 'Duplicate case numbers' });
  if (data.cases.some(placement => !workerIds.has(placement.workerId)) || data.events.some(event => !caseIds.has(event.caseId))) context.addIssue({ code: 'custom', message: 'Record references are invalid' });
  if (data.clock.mode === 'simulated' && !data.clock.at) context.addIssue({ code: 'custom', message: 'Simulated clock is missing' });
});

export type Worker = z.infer<typeof workerSchema>;
export type FlightBooking = z.infer<typeof bookingSchema>;
export type PlacementCase = z.infer<typeof caseSchema>;
export type PlacementAttachment = NonNullable<PlacementCase['cvAttachment']>;
export type CaseEvent = z.infer<typeof eventSchema>;
export type DemoDataset = z.infer<typeof datasetSchema>;
export type Severity = 'info' | 'warning' | 'critical';
export type ReminderCategory = 'visa' | 'flight' | 'workflow' | 'data';
export type Reminder = {
  id: string; caseId: string; category: ReminderCategory; severity: Severity;
  rule: 'visa-deadline' | 'visa-unknown' | 'visa-ticket-mismatch' | 'visa-stamp' | 'flight-plan' | 'flight' | 'approval' | 'contract' | 'lms';
  title: string; detail: string; action: string; deadline: string | null; acknowledged: boolean;
};

export const severityRank: Record<Severity, number> = { critical: 3, warning: 2, info: 1 };

export function currentBooking(placement: PlacementCase) {
  return placement.bookings.find(booking => booking.state === 'active') ?? null;
}

export function normalizePassport(value: string) {
  return value.replace(/\s/g, '').toUpperCase();
}

export function label(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, character => character.toUpperCase());
}
