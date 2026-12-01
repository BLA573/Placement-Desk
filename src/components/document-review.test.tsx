import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DocumentReview } from './document-review';
import { DemoProvider } from '../store';
import { seedDataset } from '../domain/seed';
import { readDocument } from '../domain/document-reading';
import type { ReadPage } from '../domain/document-evidence';
import type { DemoDataset } from '../domain/model';
import { saveReviewedIntake, type IntakeBaseline } from '../domain/document-save';

const page = (text: string, lowLine = ''): ReadPage => ({ id: 'photo', label: 'Photo 1', reading: readDocument(text.split('\n').map(line => ({ text: line, confidence: line === lowLine ? 51 : 98 }))) });
const printed = 'Passport number: DEMO-4411';
const passport = page(`PASSPORT\nFull name: Mina Example\n${printed}`, printed);
const savedFacts = { name: 'Mina Example', passport: 'DEMO-4411', visaExpiry: '2030-01-01', employerType: 'company' as const, caseId: 'existing' };

function open(pages: ReadPage[], data = seedDataset(), baseline?: IntakeBaseline) {
  const save = vi.fn((_next: DemoDataset) => {});
  render(<MemoryRouter initialEntries={['/review']}><DemoProvider repository={{ load: () => data, save }}><Routes>
    <Route path="/review" element={<DocumentReview pages={pages} busy={false} caseId={baseline ? 'existing' : 'new-document-case'} baseline={baseline} originalRoute={baseline ? 'company' : undefined} />} />
    <Route path="/cases/:caseId" element={<h1>Saved</h1>} />
  </Routes></DemoProvider></MemoryRouter>);
  return { user: userEvent.setup(), save };
}

describe('photo review decisions', () => {
  it('requires a low-confidence digit to be checked again if edited', async () => {
    const { user, save } = open([passport]);
    await user.selectOptions(await screen.findByLabelText('Employer type'), 'individual');
    const create = screen.getByRole('button', { name: 'Save placement' });
    expect(create).toBeDisabled();
    const check = screen.getByRole('checkbox', { name: /I checked passport number/ });
    await user.click(check); expect(create).toBeEnabled();
    await user.type(screen.getByLabelText('Passport number', { exact: true }), '2');
    expect(check).not.toBeChecked(); expect(create).toBeDisabled(); expect(save).not.toHaveBeenCalled();
    await user.click(check); await user.click(create);
    expect(save.mock.calls[0][0].workers.at(-1)!.passport).toBe('DEMO-44112');
  });
  it('shows the saved expiry, lets staff keep it, and never overwrites it silently', async () => {
    const data = saveReviewedIntake(seedDataset(), savedFacts);
    const visa = page(`VISA\n${printed}\nVisa expiry: 2031-02-03`);
    const { user, save } = open([visa], data, { ...savedFacts, workerId: data.cases.at(-1)!.workerId });
    expect(await screen.findByText('2030-01-01')).toBeInTheDocument();
    expect(screen.getByLabelText('Visa expiry', { exact: true })).toHaveValue('2031-02-03');
    const apply = screen.getByRole('button', { name: 'Apply changes' }); expect(apply).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /I checked visa expiry/ })); expect(apply).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Keep current' })); expect(apply).toBeDisabled();
    expect(save).not.toHaveBeenCalled();
  });
  it('offers a duplicate for explicit reuse before creating a placement', async () => {
    const data = saveReviewedIntake(seedDataset(), savedFacts);
    const { user, save } = open([page(`PASSPORT\nFull name: Mina Example\n${printed}`)], data);
    await user.selectOptions(await screen.findByLabelText('Employer type'), 'company');
    const create = screen.getByRole('button', { name: 'Save placement' }); expect(create).toBeDisabled();
    await user.selectOptions(screen.getByRole('combobox', { name: /Matching passport/ }), data.cases.at(-1)!.workerId);
    await user.click(create); expect(save.mock.calls[0][0].workers).toEqual(data.workers);
  });
});
