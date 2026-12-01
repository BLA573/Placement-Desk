import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { CaseForm } from './case-form';
import { DemoProvider } from '../store';
import { seedDataset } from '../domain/seed';
import { type DemoDataset } from '../domain/model';

function setup(path = '/cases/new', failSave = false) {
  let data = seedDataset('2026-11-24T09:00:00Z');
  const replace = (next: DemoDataset) => { data = next; };
  const save = vi.fn((next: DemoDataset) => {
    if (failSave) throw new Error('Could not save: browser storage is full.');
    replace(next);
  });
  render(<MemoryRouter initialEntries={[path]}><DemoProvider repository={{ load: () => data, save }}><Routes>
    <Route path="/cases/new" element={<CaseForm />} />
    <Route path="/cases/:caseId/edit" element={<CaseForm />} />
    <Route path="/cases/:caseId" element={<div>Placement saved successfully</div>} />
  </Routes></DemoProvider></MemoryRouter>);
  return { save, read: () => data, replace, user: userEvent.setup() };
}

describe('placement forms', () => {
  it('saves a minimal placement in one step without inventing dates', async () => {
    const { read, user } = setup();
    await user.type(await screen.findByLabelText('Worker name'), 'Demo New Worker');
    expect(screen.getByRole('radio', { name: 'Individual' })).not.toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Individual' }));
    await user.click(screen.getByRole('button', { name: 'Save placement' }));
    expect(await screen.findByText('Placement saved successfully')).toBeInTheDocument();
    expect(read().cases.at(-1)).toMatchObject({ employerType: 'individual', visaExpiry: null, visaDate: null, bookings: [] });
  });

  it('requires a decision before creating a worker with a matching passport', async () => {
    const { read, save, user } = setup();
    await user.type(await screen.findByLabelText('Worker name'), 'Demo Separate Worker');
    await user.type(screen.getByLabelText('Passport or reference (optional)'), 'demo-0001');
    await user.click(screen.getByRole('radio', { name: 'Company' }));
    await user.click(screen.getByRole('button', { name: 'Save placement' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('matching passport');
    expect(save).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirm separate worker' }));
    await user.click(screen.getByRole('button', { name: 'Save placement' }));
    expect(await screen.findByText('Placement saved successfully')).toBeInTheDocument();
    expect(read().workers.at(-1)).toMatchObject({ name: 'Demo Separate Worker', passport: 'DEMO-0001' });
    expect(read().cases.at(-1)).toMatchObject({ employerType: 'company', workerId: read().workers.at(-1)!.id });
  });

  it('shows interview fields rather than CV fields in a company’s paperwork', async () => {
    setup('/cases/case-2/edit?section=paperwork');
    expect(await screen.findByLabelText('Interview status')).toBeInTheDocument();
    expect(screen.getByLabelText('Interview date')).toBeInTheDocument();
    expect(screen.queryByLabelText('CV status')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('CV file')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Video sent to')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Visa expiry date')).not.toBeInTheDocument();
  });

  it('merges only the edited visa date into the latest record', async () => {
    const { read, replace, user } = setup('/cases/case-2/edit?section=visa');
    const expiry = await screen.findByLabelText('Visa expiry date');
    const before = read();
    const placement = before.cases.find(candidate => candidate.id === 'case-2')!;
    const otherEdit = { ...placement, notes: 'Edited elsewhere', lmsStatus: 'ISSUED' as const, bookings: placement.bookings.map(booking => ({ ...booking, departureAt: '2026-11-30T09:00:00.000Z', departureDate: null })) };
    replace({ ...before, cases: before.cases.map(candidate => candidate.id === placement.id ? otherEdit : candidate) });

    fireEvent.change(expiry, { target: { value: '2026-12-10' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Placement saved successfully')).toBeInTheDocument();
    const saved = read().cases.find(candidate => candidate.id === placement.id)!;
    expect(saved).toEqual({ ...otherEdit, visaExpiry: '2026-12-10', updatedAt: saved.updatedAt });
    expect(read().events.at(-1)?.changes.map(change => change.field)).toEqual(['visaExpiry']);
  });

  it('rejects invalid visa dates and leaves the fields in place', async () => {
    const { save, user } = setup('/cases/case-2/edit?section=visa');
    const expiry = await screen.findByLabelText('Visa expiry date');
    fireEvent.change(expiry, { target: { value: '2026-10-01' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Expiry cannot precede the visa date');
    expect(expiry).toHaveValue('2026-10-01');
    expect(save).not.toHaveBeenCalled();
  });

  it('retains form inputs and reports failed persistence', async () => {
    const { user } = setup('/cases/new', true);
    await user.type(await screen.findByLabelText('Worker name'), 'Demo Retained Input');
    await user.click(screen.getByRole('radio', { name: 'Company' }));
    await user.click(screen.getByRole('button', { name: 'Save placement' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
    expect(screen.getByLabelText('Worker name')).toHaveValue('Demo Retained Input');
    expect(screen.getByRole('radio', { name: 'Company' })).toBeChecked();
  });
});
