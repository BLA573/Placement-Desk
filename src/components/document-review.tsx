import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from './ui/button';
import { passportEvidence, visaEvidence, type ReadPage } from '../domain/document-evidence';
import { nameKey, type ReadingField } from '../domain/document-reading';
import { saveReviewedIntake, type IntakeBaseline } from '../domain/document-save';
import { normalizePassport, type PlacementCase } from '../domain/model';
import { useDemo } from '../store';

type ReviewRow = {
  key: string; title: string; value: string; printed?: ReadingField; page?: ReadPage; saved?: string;
  check: boolean; readOnly?: boolean; optional?: boolean; date?: boolean;
};

function FieldReview({ row, checked, edit, verify }: { row: ReviewRow; checked: boolean; edit: (value: string) => void; verify: (checked: boolean) => void }) {
  const id = useId();
  const status = row.check && !checked ? 'Needs a check' : row.value ? row.saved === row.value ? 'On case' : 'Ready to use' : row.optional ? 'Not recorded' : 'Still needed';
  const openPhoto = () => {
    const preview = document.getElementById(`preview-${row.page?.id}`) as HTMLDetailsElement | null;
    if (preview) { preview.open = true; preview.querySelector('summary')?.focus(); }
  };
  return <div className="intake-field form-field">
    <div className="intake-field-title"><label htmlFor={id}>{row.title}</label><small className={status === 'Needs a check' ? 'intake-flag' : ''}>{status}</small></div>
    <input id={id} type={row.date ? 'date' : 'text'} autoComplete="off" value={row.value} maxLength={row.title === 'Passport number' ? 32 : 100} readOnly={row.readOnly} onChange={event => edit(event.target.value)} />
    {row.page && row.printed && <p className="intake-source"><button type="button" onClick={openPhoto}>{row.page.label}</button> · <q>{row.printed.source}</q></p>}
    {row.saved && row.value !== row.saved && <p className="intake-change">Currently on case: <strong>{row.saved}</strong> <button type="button" className="intake-text-button" onClick={() => edit(row.saved!)}>Keep current</button></p>}
    {row.check && <label className="intake-check"><input type="checkbox" checked={checked} onChange={event => verify(event.target.checked)} /> I checked {row.title.toLowerCase()} against the photo.</label>}
  </div>;
}

export function DocumentReview({ pages, busy, caseId, baseline, originalRoute }: { pages: ReadPage[]; busy: boolean; caseId: string; baseline?: IntakeBaseline; originalRoute?: PlacementCase['employerType'] }) {
  const { data, commit } = useDemo();
  const navigate = useNavigate();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<Record<string, string | undefined>>({});
  const [route, setRoute] = useState<PlacementCase['employerType'] | ''>(originalRoute ?? '');
  const [reuseId, setReuseId] = useState('');
  const [error, setError] = useState('');
  const passport = passportEvidence(pages, baseline);
  const printedName = passport.page?.reading.name, printedNumber = passport.page?.reading.passport;
  const nameId = `${passport.page?.id ?? 'manual'}-name`, numberId = `${passport.page?.id ?? 'manual'}-number`;
  const name = edits[nameId] ?? printedName?.value ?? baseline?.name ?? '';
  const number = edits[numberId] ?? printedNumber?.value ?? baseline?.passport ?? '';
  const visa = visaEvidence(pages, { name: name.trim(), passport: number }, passport, baseline);
  const expiryId = `${visa.page?.id}-${passport.page?.id}-${nameKey(name)}-${normalizePassport(number)}-expiry`;
  const printedExpiry = visa.page?.reading.expiry;
  const expiry = (visa.page ? edits[expiryId] ?? printedExpiry?.value : undefined) ?? baseline?.visaExpiry ?? '';
  const needsCheck = (value: string, printed?: ReadingField, saved?: string | null) => !!value && value !== saved && (!!saved || !!printed?.check || (!!printed && printed.value !== value));
  const rows: ReviewRow[] = [
    { key: nameId, title: 'Worker name', value: name, printed: printedName, page: passport.page, saved: baseline?.name, check: needsCheck(name, printedName, baseline?.name), readOnly: !!baseline && !passport.page },
    { key: numberId, title: 'Passport number', value: number, printed: printedNumber, page: passport.page, saved: baseline?.passport, check: needsCheck(number, printedNumber, baseline?.passport), readOnly: !!baseline?.passport || (!!baseline && !passport.page), optional: true },
    { key: expiryId, title: 'Visa expiry', value: expiry, printed: printedExpiry, page: visa.page, saved: baseline?.visaExpiry ?? undefined, date: true, optional: true, readOnly: !visa.page,
      check: needsCheck(expiry, printedExpiry, baseline?.visaExpiry) || (!!expiry && expiry !== baseline?.visaExpiry && (!!visa.checkHolder || !printedExpiry)) },
  ];
  const matches = !baseline && number.trim() ? data.workers.filter(worker => normalizePassport(worker.passport) === normalizePassport(number)) : [];
  const matched = matches.find(worker => worker.id === reuseId && nameKey(worker.name) === nameKey(name));
  const shared = baseline && data.cases.filter(placement => placement.workerId === baseline.workerId).length > 1;
  const identityChanged = baseline && (name.trim() !== baseline.name || normalizePassport(number) !== baseline.passport);
  const changed = !baseline || identityChanged || (expiry || baseline.visaExpiry) !== baseline.visaExpiry;
  const ready = !busy && (passport.page || visa.page) && name.trim() && route && changed && (!matches.length || matched) && rows.every(row => !row.check || checks[row.key] === row.value);
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready || !route) return;
    try {
      commit(current => saveReviewedIntake(current, { caseId, baseline, name, passport: number, employerType: route, visaExpiry: expiry || baseline?.visaExpiry || null, reuseId: matched?.id }));
      navigate(`/cases/${caseId}`);
    } catch (failure) {
      const issue = failure as { issues?: { message: string }[]; message?: string };
      setError(issue.issues?.map(entry => entry.message).join(' · ') || issue.message || 'Could not save these changes.');
    }
  };
  return <form onSubmit={save} className="intake-review">
    {[passport.problem, visa.problem].filter(Boolean).map(problem => <p className="intake-notice" role="status" key={problem}>{problem}</p>)}
    {visa.page && visa.checkHolder && <p className="intake-notice">The holder match needs a check. Compare the printed name and passport number before using the visa expiry.</p>}
    {rows.map(row => <FieldReview key={row.key} row={row} checked={checks[row.key] === row.value} edit={value => { setEdits(current => ({ ...current, [row.key]: value })); setChecks(current => ({ ...current, [row.key]: undefined })); setReuseId(''); setError(''); }} verify={ok => setChecks(current => ({ ...current, [row.key]: ok ? row.value : undefined }))} />)}
    {shared && identityChanged && <p className="intake-notice">The identity change will apply to every placement linked to this worker.</p>}
    {visa.page && !printedExpiry && <p className="intake-hint">Only enter an expiry you can read on the visa. Otherwise leave it unchanged.</p>}
    {matches.length > 0 && <div className="intake-notice"><label className="form-field">Matching passport · choose an existing worker<select value={matched?.id ?? ''} onChange={event => setReuseId(event.target.value)}><option value="">Choose a worker to reuse</option>{matches.map(worker => <option key={worker.id} value={worker.id} disabled={nameKey(worker.name) !== nameKey(name)}>{worker.name}</option>)}</select></label><p>Confirm the name matches. Reuse creates a placement, not a second identity.</p></div>}
    {!baseline && <div className="form-field intake-field"><label htmlFor="intake-route">Employer type</label><select id="intake-route" value={route} onChange={event => setRoute(event.target.value as typeof route)}><option value="">Choose employer type</option><option value="individual">Individual employer · CV approval</option><option value="company">Company · interview</option></select></div>}
    {baseline && !changed && <p className="intake-hint">No changes to apply.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="intake-save"><Button type="submit" disabled={!ready}>{baseline ? 'Apply changes' : 'Save placement'}</Button></div>
  </form>;
}
