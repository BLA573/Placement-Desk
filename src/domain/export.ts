import { currentBooking, type DemoDataset, type PlacementCase } from './model';
import { deriveCase } from './rules';

export function csvCell(value: unknown) {
  const text = String(value ?? '');
  const safe = /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function exportCases(data: DemoDataset, cases: PlacementCase[], now: string) {
  const headers = ['No', 'Name', 'Passport (fictional)', 'L-ID', 'R-NAME', 'Employer type', 'Destination', 'Selected date', 'Days since selection', 'Visa date', 'Visa age', 'Visa expiry', 'Visa days left', 'LMS status', 'Departure', 'Departure timezone', 'Flight outcome', 'Case lifecycle', 'Contract signed (approved)', 'Contract received', 'Contract receipt date', 'Interview status', 'Interview date', 'Video sent to', 'Video sent date', 'Visa stamped and approved'];
  const rows = cases.map(placement => {
    const worker = data.workers.find(candidate => candidate.id === placement.workerId)!;
    const derived = deriveCase(placement, now);
    const booking = currentBooking(placement);
    const company = placement.employerType === 'company';
    return [
      placement.number, worker.name, worker.passport, placement.lmsId, worker.recruiter, placement.employerType, placement.destination, placement.selectedDate,
      derived.selectedAge, placement.visaDate, derived.visaAge, placement.visaExpiry, derived.visaDays, placement.lmsStatus,
      booking?.departureAt || booking?.departureDate, booking?.zone, booking?.outcome, placement.lifecycle,
      placement.contractSignedDate, derived.contractReceived ? 'Received' : 'Not recorded', placement.contractDate,
      company ? placement.interviewStatus : null, company ? placement.interviewDate : null,
      company ? null : placement.videoSentTo, company ? null : placement.videoSentDate, placement.visaStampedDate,
    ];
  });
  return '\uFEFF' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
}
