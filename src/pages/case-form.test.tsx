import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { CaseForm } from './case-form';
import { DemoProvider } from '../store';
import { seedDataset } from '../domain/seed';
import { type DemoDataset } from '../domain/model';

function setup(failSave = false) {
  const data = seedDataset();
  const save = vi.fn((_data: DemoDataset) => { if (failSave) throw new Error('Could not save: browser storage is full.'); });
  render(<MemoryRouter initialEntries={['/cases/new']}><DemoProvider repository={{ load: () => data, save }}><Routes><Route path="/cases/new" element={<CaseForm />} /><Route path="/cases/:caseId" element={<div>Case saved successfully</div>} /></Routes></DemoProvider></MemoryRouter>);
  return { save, user: userEvent.setup() };
}

describe('guided case form', () => {
  it('creates a minimal valid case and saves unknown expiry as null', async () => {
    const { save, user } = setup();
    await user.type(await screen.findByLabelText('Worker name *'), 'Demo New Worker');
    await user.click(screen.getByRole('button', { name: /Review/ }));
    await user.click(screen.getByRole('button', { name: 'Create case' }));
    expect(await screen.findByText('Case saved successfully')).toBeInTheDocument();
    expect(save.mock.calls[0][0].cases.at(-1)!.visaExpiry).toBeNull();
  });
  it('shows interview fields instead of CV fields for company employers', async () => {
    const { user } = setup();
    await user.selectOptions(await screen.findByLabelText('Employer type *'), 'company');
    await user.click(screen.getByRole('button', { name: /Workflow/ }));
    expect(screen.getByLabelText('Interview status')).toBeInTheDocument();
    expect(screen.queryByLabelText('CV status')).not.toBeInTheDocument();
  });
  it('retains form inputs and reports failed persistence', async () => {
    const { user } = setup(true);
    await user.type(await screen.findByLabelText('Worker name *'), 'Demo Retained Input');
    await user.click(screen.getByRole('button', { name: /Review/ }));
    await user.click(screen.getByRole('button', { name: 'Create case' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
    await user.click(screen.getByRole('button', { name: /Identity/ }));
    expect(screen.getByLabelText('Worker name *')).toHaveValue('Demo Retained Input');
  });
});
