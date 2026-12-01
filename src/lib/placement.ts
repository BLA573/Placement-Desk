import type { PlacementCase } from '../domain/model';

export const placementSections = {
  paperwork: { title: 'Approvals and paperwork', description: 'Update the CV or interview, contract, and LMS details.' },
  visa: { title: 'Visa', description: 'Enter the issue and expiry dates shown on the visa.' },
  travel: { title: 'Travel', description: 'Add a flight or change the current booking.' },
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
