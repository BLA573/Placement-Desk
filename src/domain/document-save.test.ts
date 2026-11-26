import { describe, expect, it } from 'vitest';
import { seedDataset } from './seed';
import { saveReviewedIntake, type ConfirmedIntake } from './document-save';

const input: ConfirmedIntake = { name: 'Hana Example', passport: 'DEMO-7842', visaExpiry: null, employerType: 'company', caseId: 'demo-intake-case' };

describe('reviewed intake save', () => {
  it('creates from a passport, then adds only expiry to the same case and is idempotent on repeat', () => {
    const first = saveReviewedIntake(seedDataset(), input);
    const placement = first.cases.at(-1)!;
    const baseline = { ...input, workerId: placement.workerId };
    expect(placement).toMatchObject({ employerType: 'company', visaExpiry: null });
    const next = saveReviewedIntake(first, { ...input, visaExpiry: '2030-11-26', baseline });
    expect(next.cases.at(-1)).toMatchObject({ id: placement.id, workerId: placement.workerId, visaExpiry: '2030-11-26', visaDate: null, lmsStatus: 'NOT RECORDED' });
    expect(next.workers).toHaveLength(first.workers.length);
    expect(saveReviewedIntake(next, { ...input, visaExpiry: '2030-11-26', baseline: { ...baseline, visaExpiry: '2030-11-26' } })).toBe(next);
    expect(() => saveReviewedIntake(next, { ...input, baseline })).toThrow('changed during review');
  });
  it('requires explicit duplicate reuse without overwriting shared identity', () => {
    const first = saveReviewedIntake(seedDataset(), input);
    const another = { ...input, caseId: 'another' };
    expect(() => saveReviewedIntake(first, another)).toThrow('matching passport');
    const reuseId = first.cases.at(-1)!.workerId;
    expect(() => saveReviewedIntake(first, { ...another, reuseId, name: 'Different Person' })).toThrow('matching passport');
    const next = saveReviewedIntake(first, { ...another, reuseId });
    expect(next.workers).toEqual(first.workers);
    expect(next.cases.at(-1)!.workerId).toBe(reuseId);
  });
});
