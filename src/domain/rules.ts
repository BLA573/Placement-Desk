import { DateTime } from 'luxon';
import { currentBooking, OPERATING_ZONE, severityRank, type DemoDataset, type PlacementCase, type Reminder, type ReminderCategory, type Severity } from './model';

export function operatingDate(now: string) {
  return DateTime.fromISO(now).setZone(OPERATING_ZONE).startOf('day');
}

export function dayDifference(date: string, now: string) {
  return Math.round(DateTime.fromISO(date, { zone: OPERATING_ZONE }).startOf('day').diff(operatingDate(now), 'days').days);
}

export function formatDate(value: string | null, zone = OPERATING_ZONE) {
  if (!value) return 'Not recorded';
  return DateTime.fromISO(value, { zone }).setZone(zone).toFormat(value.includes('T') ? 'dd LLL yyyy, HH:mm' : 'dd LLL yyyy');
}

export function deriveCase(placement: PlacementCase, now: string) {
  const visaDays = placement.visaExpiry ? dayDifference(placement.visaExpiry, now) : null;
  const visaSeverity: Severity | null = visaDays === null || visaDays > 15 ? null : visaDays <= 3 ? 'critical' : visaDays <= 7 ? 'warning' : 'info';
  const booking = currentBooking(placement);
  let flightHours: number | null = null;
  let flightDays: number | null = null;
  let flightSeverity: Severity | null = null;
  let departurePassed = false;
  let flightText = 'No ticket recorded';
  if (booking) {
    if (booking.outcome === 'flown') flightText = 'Departure confirmed';
    else if (booking.outcome === 'missed') { flightText = 'Missed · rebook needed'; flightSeverity = 'critical'; }
    else if (booking.departureAt) {
      flightHours = DateTime.fromISO(booking.departureAt).diff(DateTime.fromISO(now), 'hours').hours;
      departurePassed = flightHours <= 0;
      flightSeverity = flightHours <= 3 ? 'critical' : flightHours <= 24 ? 'warning' : flightHours <= 72 ? 'info' : null;
      const minutes = Math.max(1, Math.ceil(flightHours * 60));
      flightText = departurePassed ? 'Confirm departure outcome' : minutes >= 1440 ? `${Math.floor(minutes / 1440)}d ${Math.floor(minutes % 1440 / 60)}h left` : `${Math.floor(minutes / 60)}h ${minutes % 60}m left`;
    } else if (booking.departureDate) {
      const localToday = DateTime.fromISO(now).setZone(booking.zone).startOf('day');
      flightDays = Math.round(DateTime.fromISO(booking.departureDate, { zone: booking.zone }).diff(localToday, 'days').days);
      departurePassed = flightDays < 0;
      flightSeverity = flightDays < 0 ? 'critical' : flightDays === 0 ? 'warning' : flightDays <= 3 ? 'info' : null;
      flightText = flightDays < 0 ? 'Confirm departure outcome' : flightDays === 0 ? 'Today · time not recorded' : flightDays === 1 ? 'Tomorrow · time not recorded' : `In ${flightDays} days · time not recorded`;
    }
  }
  const approvalComplete = placement.employerType === 'individual' ? placement.cvStatus === 'approved' : placement.interviewStatus === 'passed';
  let afterExpiry = false;
  if (booking && placement.visaExpiry) {
    afterExpiry = booking.departureAt
      ? DateTime.fromISO(booking.departureAt).toMillis() > DateTime.fromISO(placement.visaExpiry, { zone: OPERATING_ZONE }).endOf('day').toMillis()
      : !!booking.departureDate && booking.departureDate > placement.visaExpiry;
  }
  return {
    selectedAge: placement.selectedDate ? -dayDifference(placement.selectedDate, now) : null,
    visaAge: placement.visaDate ? -dayDifference(placement.visaDate, now) : null,
    visaDays, visaSeverity, booking, flightHours, flightDays, flightSeverity, departurePassed, flightText, approvalComplete, afterExpiry,
    visaText: visaDays === null ? 'Expiry unknown' : visaDays < 0 ? `Expired ${Math.abs(visaDays)}d ago` : visaDays === 0 ? 'Expires today' : `${visaDays} days left`,
  };
}

export function evaluateReminders(data: DemoDataset, now: string): Reminder[] {
  const reminders: Reminder[] = [];
  for (const placement of data.cases) {
    if (placement.lifecycle !== 'active') continue;
    const derived = deriveCase(placement, now);
    const add = (rule: Reminder['rule'], context: string, category: ReminderCategory, severity: Severity, title: string, detail: string, action: string, deadline: string | null = null) => {
      const id = JSON.stringify([placement.id, rule, context]);
      const acknowledgement = data.acknowledgements[id];
      reminders.push({ id, caseId: placement.id, rule, category, severity, title, detail, action, deadline, acknowledged: !!acknowledgement && severityRank[acknowledgement.severity] >= severityRank[severity] });
    };
    if (derived.visaSeverity) add('visa-deadline', `${placement.visaExpiry}:${derived.visaDays! < 0 ? 'expired' : 'valid'}:${derived.booking?.id || 'no-ticket'}`, 'visa', derived.visaSeverity, derived.visaDays! < 0 ? 'Visa expired' : derived.visaDays === 0 ? 'Visa expires today' : 'Visa expiry approaching', `${derived.visaText}.${derived.booking ? '' : ' No ticket recorded.'}`, 'Review visa and travel plan', placement.visaExpiry);
    if (placement.visaDate && !placement.visaExpiry) add('visa-unknown', placement.visaDate, 'data', 'warning', 'Visa expiry unknown', 'A visa date is recorded, but no authoritative expiry date is supplied.', 'Record the expiry date');
    if (derived.booking && derived.flightSeverity) {
      const booking = derived.booking;
      add('flight', `${booking.id}:${booking.outcome}:${derived.departurePassed ? 'passed' : 'upcoming'}`, 'flight', derived.flightSeverity, booking.outcome === 'missed' ? 'Missed flight needs rebooking' : derived.departurePassed ? 'Confirm departure outcome' : 'Departure approaching', `${derived.flightText} · ${booking.airport} → ${placement.destination || 'Destination unknown'}.`, booking.outcome === 'missed' ? 'Arrange a replacement booking' : derived.departurePassed ? 'Confirm flown or missed' : 'Review departure details', booking.departureAt || booking.departureDate);
    }
    if (derived.afterExpiry && derived.booking?.outcome !== 'flown') add('visa-ticket-mismatch', `${derived.booking!.id}:${placement.visaExpiry}`, 'visa', 'warning', 'Departure is after visa expiry', 'The planned departure is beyond the entered expiry date. Date-only bookings require timing verification.', 'Verify validity or change the booking', placement.visaExpiry);
    if (!derived.approvalComplete) {
      const status = placement.employerType === 'individual' ? placement.cvStatus : placement.interviewStatus;
      add('approval', `${placement.employerType}:${status}`, 'workflow', 'info', placement.employerType === 'individual' ? 'CV approval needed' : 'Interview outcome needed', `${placement.employerType === 'individual' ? 'CV' : 'Interview'} status: ${status.replaceAll('_', ' ')}.`, placement.employerType === 'individual' ? 'Record CV submission or decision' : 'Record interview scheduling or result');
    } else if (!placement.contractReceived) add('contract', placement.employerType, 'workflow', 'info', 'Contract follow-up', 'Approval is complete, but no contract receipt/drop is recorded.', 'Record contract receipt');
    if (placement.contractReceived && placement.lmsStatus === 'NOT RECORDED') add('lms', 'missing', 'workflow', 'info', 'LMS update needed', 'Contract receipt is recorded. External-system status is still unknown.', 'Enter the reported LMS status');
  }
  return reminders.sort((first, second) => severityRank[second.severity] - severityRank[first.severity] || (first.deadline || '9999').localeCompare(second.deadline || '9999') || (data.cases.find(placement => placement.id === first.caseId)!.number - data.cases.find(placement => placement.id === second.caseId)!.number));
}

export function caseWarnings(placement: PlacementCase, now: string) {
  const derived = deriveCase(placement, now);
  const warnings: string[] = [];
  if (derived.selectedAge !== null && derived.selectedAge < 0) warnings.push('Selection date is in the future. Verify this source information.');
  if (placement.contractReceived && !derived.approvalComplete) warnings.push('Contract is recorded before the current approval requirement is complete.');
  if (placement.contractReceived && !placement.contractDate) warnings.push('Contract receipt date is not recorded.');
  if (placement.employerType === 'individual' && placement.cvStatus === 'approved' && !placement.cvDecisionDate) warnings.push('CV approval date is not recorded.');
  if (placement.employerType === 'company' && placement.interviewStatus === 'passed' && !placement.interviewDate) warnings.push('Interview date is not recorded.');
  if (placement.visaDate && !placement.visaExpiry) warnings.push('Visa expiry is unknown. Do not infer it from visa age.');
  if (derived.booking?.departureDate) warnings.push('Departure time is not recorded; only a date-level countdown is available.');
  if (derived.afterExpiry) warnings.push('Departure falls after visa expiry. Verify visa validity or reprocessing.');
  if (placement.lifecycle === 'completed' && placement.lmsStatus === 'FLIGHT MISS') warnings.push('External FLIGHT MISS status conflicts with the confirmed internal departure. Verify the external record.');
  if (placement.lifecycle === 'active' && placement.lmsStatus === '2B CANCELED') warnings.push('External cancellation label does not automatically cancel this case. Confirm the case lifecycle.');
  return warnings;
}
