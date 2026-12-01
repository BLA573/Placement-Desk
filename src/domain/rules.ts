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
  const visaCleared = !!placement.visaStampedDate && dayDifference(placement.visaStampedDate, now) <= 0;
  const booking = currentBooking(placement);
  const flightPlanNeeded = !booking && visaCleared && (visaDays === null || visaDays >= 0) && placement.lifecycle === 'active';
  let flightHours: number | null = null;
  let flightDays: number | null = null;
  let flightSeverity: Severity | null = null;
  let departurePassed = false;
  let flightText = 'No flight recorded';
  let flightSummary: string | null = null;
  if (booking?.outcome === 'flown') {
    flightText = 'Departure confirmed';
    flightSummary = 'Flown';
  } else if (placement.lifecycle === 'active') {
    if (flightPlanNeeded) {
      flightText = 'Visa stamped and approved · add flight date';
      flightSummary = 'Add flight date';
    } else if (booking?.outcome === 'missed') {
      flightText = 'Missed · rebook needed';
      flightSummary = 'Missed · rebook';
      flightSeverity = 'critical';
    } else if (booking) {
      const localNow = DateTime.fromISO(now).setZone(booking.zone);
      const departure = DateTime.fromISO((booking.departureAt || booking.departureDate)!, { zone: booking.zone });
      const days = Math.round(departure.startOf('day').diff(localNow.startOf('day'), 'days').days);
      const hours = booking.departureAt ? departure.diff(localNow, 'hours').hours : null;
      departurePassed = hours === null ? days < 0 : hours <= 0;
      if (departurePassed) {
        flightText = 'Confirm departure outcome';
        flightSummary = 'Outcome needed';
        flightSeverity = 'critical';
      } else if (!visaCleared) {
        flightText = 'Awaiting visa stamp and approval';
        flightSummary = 'Awaiting visa';
      } else {
        flightDays = days;
        flightHours = hours;
        flightSeverity = days <= 1 ? 'critical' : days <= 4 ? 'warning' : days <= 5 ? 'info' : null;
        flightSummary = days === 0 ? 'Today' : days === 1 ? '1 day left' : `${days} days left`;
        flightText = hours === null ? `${flightSummary} · time not recorded` : flightSummary;
        if (hours !== null) {
          const minutes = Math.max(1, Math.ceil(hours * 60));
          flightText += minutes >= 1440
            ? ` · ${Math.floor(minutes / 1440)}d ${Math.floor(minutes % 1440 / 60)}h to departure`
            : ` · ${Math.floor(minutes / 60)}h ${minutes % 60}m to departure`;
        }
      }
    }
  } else if (placement.lifecycle === 'cancelled') {
    flightText = 'Placement cancelled';
  }
  const approvalComplete = placement.employerType === 'individual' ? placement.cvStatus === 'approved' : placement.interviewStatus === 'passed';
  const contractReceived = placement.contractReceived || !!placement.contractDate;
  let afterExpiry = false;
  if (booking && placement.visaExpiry) {
    afterExpiry = booking.departureAt
      ? DateTime.fromISO(booking.departureAt).toMillis() > DateTime.fromISO(placement.visaExpiry, { zone: OPERATING_ZONE }).endOf('day').toMillis()
      : !!booking.departureDate && booking.departureDate > placement.visaExpiry;
  }
  return {
    selectedAge: placement.selectedDate ? -dayDifference(placement.selectedDate, now) : null,
    visaAge: placement.visaDate ? -dayDifference(placement.visaDate, now) : null,
    visaDays, visaSeverity, visaCleared, booking, flightHours, flightDays, flightSeverity, departurePassed,
    flightText, flightSummary, flightPlanNeeded, approvalComplete, contractReceived, afterExpiry,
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
    const recordedVisaDate = placement.visaDate || placement.visaStampedDate;
    if (recordedVisaDate && !placement.visaExpiry) add('visa-unknown', recordedVisaDate, 'data', 'warning', 'Visa expiry unknown', 'A visa date is recorded, but no authoritative expiry date is supplied.', 'Record the expiry date');
    if (derived.booking && derived.flightSeverity) {
      const booking = derived.booking;
      add('flight', `${booking.id}:${booking.outcome}:${derived.departurePassed ? 'passed' : 'upcoming'}`, 'flight', derived.flightSeverity, booking.outcome === 'missed' ? 'Missed flight needs rebooking' : derived.departurePassed ? 'Confirm departure outcome' : 'Departure approaching', `${derived.flightText} · ${booking.airport} → ${placement.destination || 'Destination unknown'}.`, booking.outcome === 'missed' ? 'Arrange a replacement booking' : derived.departurePassed ? 'Confirm flown or missed' : 'Review departure details', booking.departureAt || booking.departureDate);
    } else if (derived.booking?.outcome === 'unconfirmed' && !derived.visaCleared) {
      add('visa-stamp', derived.booking.id, 'visa', 'info', 'Flight countdown awaiting visa', 'The flight date is recorded. The countdown starts after the visa stamp and approval are confirmed.', 'Record visa stamp and approval');
    } else if (derived.flightPlanNeeded) {
      add('flight-plan', placement.visaStampedDate!, 'flight', 'info', 'Visa ready for travel planning', 'The visa is stamped and approved. No planned departure date is recorded.', 'Add flight date');
    }
    if (derived.afterExpiry && derived.booking?.outcome !== 'flown') add('visa-ticket-mismatch', `${derived.booking!.id}:${placement.visaExpiry}`, 'visa', 'warning', 'Departure is after visa expiry', 'The planned departure is beyond the entered expiry date. Date-only bookings require timing verification.', 'Verify validity or change the booking', placement.visaExpiry);
    if (!derived.approvalComplete) {
      const status = placement.employerType === 'individual' ? placement.cvStatus : placement.interviewStatus;
      add('approval', `${placement.employerType}:${status}`, 'workflow', 'info', placement.employerType === 'individual' ? 'CV approval needed' : 'Interview outcome needed', `${placement.employerType === 'individual' ? 'CV' : 'Interview'} status: ${status.replaceAll('_', ' ')}.`, placement.employerType === 'individual' ? 'Record CV submission or decision' : 'Record interview scheduling or result');
    } else if (!placement.contractSignedDate) add('contract', 'signature', 'workflow', 'info', 'Contract signing date missing', 'Signing counts as approval. No signing date is recorded.', 'Record contract signing');
    else if (!derived.contractReceived) add('contract', 'receipt', 'workflow', 'info', 'Signed contract not received', 'The signed contract is approved, but receipt has not been recorded.', 'Record contract receipt');
    if (derived.contractReceived && (!placement.lmsId.trim() || placement.lmsStatus === 'NOT RECORDED')) {
      const missing = [!placement.lmsId.trim() && 'ID', placement.lmsStatus === 'NOT RECORDED' && 'status'].filter(Boolean).join(' and ');
      add('lms', missing, 'workflow', 'info', 'LMS update needed', `Copy the ${missing} from the external system.`, `Record LMS ${missing}`);
    }
  }
  return reminders.sort((first, second) => severityRank[second.severity] - severityRank[first.severity] || (first.deadline || '9999').localeCompare(second.deadline || '9999') || (data.cases.find(placement => placement.id === first.caseId)!.number - data.cases.find(placement => placement.id === second.caseId)!.number));
}

export function caseWarnings(placement: PlacementCase, now: string) {
  const derived = deriveCase(placement, now);
  const warnings: string[] = [];
  if (derived.selectedAge !== null && derived.selectedAge < 0) warnings.push('Selection date is in the future. Verify this source information.');
  if ((placement.contractSignedDate || derived.contractReceived) && !derived.approvalComplete) warnings.push('Contract is recorded before the CV or interview approval is complete.');
  if (placement.contractReceived && !placement.contractDate) warnings.push('Contract receipt date is not recorded.');
  if (placement.employerType === 'individual' && placement.cvStatus === 'approved' && !placement.cvDecisionDate) warnings.push('CV approval date is not recorded.');
  if (placement.employerType === 'individual' && !!placement.videoSentTo !== !!placement.videoSentDate) warnings.push('Record both the video recipient and sent date.');
  if (placement.employerType === 'company' && placement.interviewStatus === 'passed' && !placement.interviewDate) warnings.push('Interview date is not recorded.');
  if ((placement.visaDate || placement.visaStampedDate) && !placement.visaExpiry) warnings.push('Visa expiry is unknown. Do not infer it from visa age.');
  if (derived.booking?.departureDate) warnings.push('Departure time is not recorded; the flight is date-only.');
  if (derived.afterExpiry) warnings.push('Departure falls after visa expiry. Verify visa validity or reprocessing.');
  if (placement.lifecycle === 'completed' && placement.lmsStatus === 'FLIGHT MISS') warnings.push('External FLIGHT MISS status conflicts with the confirmed internal departure. Verify the external record.');
  if (placement.lifecycle === 'active' && placement.lmsStatus === '2B CANCELED') warnings.push('External cancellation label does not automatically cancel this case. Confirm the case lifecycle.');
  return warnings;
}
