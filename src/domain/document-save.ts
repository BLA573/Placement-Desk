import { emptyCase, saveCase } from './actions';
import { nameKey, type Identity } from './document-reading';
import { normalizePassport, type DemoDataset, type PlacementCase } from './model';

export type IntakeBaseline = Identity & { workerId: string; visaExpiry: string | null };
export type ConfirmedIntake = Identity & {
  caseId: string; employerType: PlacementCase['employerType']; visaExpiry: string | null;
  baseline?: IntakeBaseline; reuseId?: string;
};

export function saveReviewedIntake(data: DemoDataset, input: ConfirmedIntake, at = new Date().toISOString()) {
  const { caseId, baseline, employerType, visaExpiry } = input;
  const name = input.name.trim();
  const passport = normalizePassport(input.passport);
  const placement = data.cases.find(candidate => candidate.id === caseId);
  if (!name) throw new Error('Enter a worker name to start a case.');
  if (baseline) {
    const worker = data.workers.find(candidate => candidate.id === baseline.workerId);
    if (!worker || !placement || placement.workerId !== worker.id || worker.name !== baseline.name || worker.passport !== baseline.passport || placement.visaExpiry !== baseline.visaExpiry) throw new Error('This record changed during review. Reopen the case and check the new values.');
    if (worker.passport && worker.passport !== passport) throw new Error('A different passport cannot replace this worker through document intake.');
    if (data.workers.some(other => passport && other.id !== worker.id && normalizePassport(other.passport) === passport) && worker.passport !== passport) throw new Error('That passport already belongs to another worker. Check the case.');
    if (name === worker.name && passport === worker.passport && visaExpiry === placement.visaExpiry) return data;
    return saveCase(data, { ...worker, name, passport }, { ...placement, visaExpiry }, at);
  }
  if (placement) throw new Error('This case has already been saved.');
  const matches = passport ? data.workers.filter(candidate => normalizePassport(candidate.passport) === passport) : [];
  const reused = matches.find(candidate => candidate.id === input.reuseId);
  if (matches.length && (!reused || nameKey(reused.name) !== nameKey(name))) throw new Error('Review the matching passport and explicitly choose the correct existing worker.');
  if (input.reuseId && !reused) throw new Error('The matching worker changed. Review the passport again.');
  const worker = reused ?? { id: crypto.randomUUID(), name, passport, recruiter: '' };
  return saveCase(data, worker, { ...emptyCase(at), id: caseId, employerType, visaExpiry }, at);
}
