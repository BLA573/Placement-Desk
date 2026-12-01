import { currentBooking, type PlacementCase, type Reminder } from '../domain/model';

export const placementSections = {
  paperwork: { title: 'Approvals and paperwork', description: 'Update the CV and video or company interview, contract, and LMS details.' },
  visa: { title: 'Visa', description: 'Record the issue, confirmed stamp and approval, and expiry dates.' },
  travel: { title: 'Travel', description: 'Enter a planned departure date or change the current flight.' },
  details: { title: 'Placement details', description: 'Edit the worker, employer, destination, or notes.' },
} as const;

export type PlacementSection = keyof typeof placementSections;

export function isPlacementSection(value: string | null): value is PlacementSection {
  return value !== null && Object.hasOwn(placementSections, value);
}

export function placementNumber(placement: PlacementCase) {
  return `#${String(placement.number).padStart(3, '0')}`;
}

export function editPlacementPath(caseId: string, section: PlacementSection) {
  return `/cases/${caseId}/edit?section=${section}`;
}

export function nextActionLinks(placement: PlacementCase, reminder: Reminder, departurePassed: boolean): { to: string; label: string; secondary?: boolean }[] {
  switch (reminder.rule) {
    case 'visa-unknown': return [{ to: editPlacementPath(placement.id, 'visa'), label: 'Enter expiry date' }];
    case 'visa-deadline': return [{ to: editPlacementPath(placement.id, 'visa'), label: 'Review visa' }];
    case 'visa-stamp': return [{ to: editPlacementPath(placement.id, 'visa'), label: reminder.action }];
    case 'visa-ticket-mismatch': return [{ to: editPlacementPath(placement.id, 'visa'), label: 'Review visa' }, { to: editPlacementPath(placement.id, 'travel'), label: 'Review booking', secondary: true }];
    case 'flight-plan': return [{ to: editPlacementPath(placement.id, 'travel'), label: reminder.action }];
    case 'flight':
      if (currentBooking(placement)?.outcome === 'missed') return [{ to: editPlacementPath(placement.id, 'travel'), label: 'Rebook flight' }];
      return [{ to: `/cases/${placement.id}#travel`, label: departurePassed ? 'Confirm flown or missed' : 'Review flight' }];
    case 'approval': return [{ to: editPlacementPath(placement.id, 'paperwork'), label: placement.employerType === 'company' ? 'Update interview' : 'Update CV status' }];
    case 'contract':
    case 'lms': return [{ to: editPlacementPath(placement.id, 'paperwork'), label: reminder.action }];
  }
}
