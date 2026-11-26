import { cloneElement, useId, useState, type ReactElement } from 'react';
import { DateTime } from 'luxon';
import { ArrowLeft, Camera, Check, Save, TriangleAlert, UserRound } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AIRPORTS, CV_STATUSES, INTERVIEW_STATUSES, LMS_STATUSES, currentBooking, label, normalizePassport, type FlightBooking, type PlacementCase, type Worker } from '../domain/model';
import { emptyCase, rebookFlight, saveCase } from '../domain/actions';
import { caseWarnings } from '../domain/rules';
import { useDemo } from '../store';
import { Button } from '../components/ui/button';
import { PageHeading } from '../components/shared';
import { NotFound } from './not-found';

export function Field({ title, children, hint }: { title: string; children: ReactElement<{ id?: string; 'aria-describedby'?: string }>; hint?: string }) {
  const id = useId();
  return <div className="form-field"><label htmlFor={id}>{title}</label>{cloneElement(children, { id, 'aria-describedby': hint ? `${id}-hint` : undefined })}{hint && <small id={`${id}-hint`}>{hint}</small>}</div>;
}

export function CaseForm() {
  const { caseId } = useParams();
  const { data } = useDemo();
  const existing = caseId ? data.cases.find(placement => placement.id === caseId) : undefined;
  if (caseId && !existing) return <NotFound />;
  return <CaseEditor key={caseId || 'new'} existing={existing} />;
}

function CaseEditor({ existing }: { existing?: PlacementCase }) {
  const { data, now, commit } = useDemo();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<PlacementCase>(() => existing ? structuredClone(existing) : emptyCase());
  const [worker, setWorker] = useState<Worker>(() => existing ? { ...data.workers.find(candidate => candidate.id === existing.workerId)! } : { id: crypto.randomUUID(), name: '', passport: '', recruiter: '' });
  const booking = existing ? currentBooking(existing) : null;
  const [ticketEnabled, setTicketEnabled] = useState(!!booking);
  const [airport, setAirport] = useState<string>(booking?.airport || 'ADD');
  const [ticketDate, setTicketDate] = useState(booking?.departureAt ? DateTime.fromISO(booking.departureAt).setZone(booking.zone).toISODate()! : booking?.departureDate || '');
  const [ticketTime, setTicketTime] = useState(booking?.departureAt ? DateTime.fromISO(booking.departureAt).setZone(booking.zone).toFormat('HH:mm') : '');
  const [error, setError] = useState('');
  const [step, setStep] = useState(1);
  const [manualStarted, setManualStarted] = useState(false);
  const [reuseDecision, setReuseDecision] = useState('');
  const duplicate = worker.passport ? data.workers.find(candidate => candidate.id !== worker.id && normalizePassport(candidate.passport) === normalizePassport(worker.passport)) : undefined;
  const patch = <Key extends keyof PlacementCase>(field: Key, value: PlacementCase[Key]) => setDraft(current => ({ ...current, [field]: value }));
  const dateInput = (field: 'selectedDate' | 'cvSubmittedDate' | 'cvDecisionDate' | 'interviewDate' | 'contractDate' | 'visaDate' | 'visaExpiry', title: string) => <Field title={title}><input type="date" value={draft[field] || ''} onChange={event => patch(field, event.target.value || null)} /></Field>;
  const buildDraft = () => {
    let placement = { ...draft };
    if (!ticketEnabled) {
      placement.bookings = placement.bookings.map(candidate => candidate.state === 'active' ? { ...candidate, state: 'cancelled' as const } : candidate);
      return placement;
    }
    if (!ticketDate) throw new Error('Departure date is required when a ticket is recorded.');
    const local = DateTime.fromISO(ticketTime ? `${ticketDate}T${ticketTime}` : ticketDate, { zone: AIRPORTS[airport] });
    if (!local.isValid) throw new Error('Enter valid departure details.');
    const departureAt = ticketTime ? local.toUTC().toISO()! : null;
    const departureDate = ticketTime ? null : ticketDate;
    if (booking && booking.airport === airport && booking.departureAt === departureAt && booking.departureDate === departureDate) return placement;
    const next: FlightBooking = { id: crypto.randomUUID(), airport: airport as FlightBooking['airport'], zone: AIRPORTS[airport], departureAt, departureDate, state: 'active', outcome: 'unconfirmed', actualDepartureAt: null };
    placement = rebookFlight(placement, next);
    return placement;
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault(); setError('');
    try {
      if (duplicate && reuseDecision !== duplicate.id) throw new Error('A matching passport exists. Reuse that worker or explicitly confirm a separate worker.');
      const placement = buildDraft();
      commit(current => saveCase(current, worker, placement));
      navigate(`/cases/${placement.id}`);
    } catch (failure) {
      const issue = failure as { issues?: { path: unknown[]; message: string }[]; message: string };
      setError(issue.issues?.map(entry => `${entry.path.join('.')}: ${entry.message}`).join(' · ') || issue.message);
    }
  };
  let preview = draft;
  try { preview = buildDraft(); } catch { preview = draft; }
  const warnings = caseWarnings(preview, now);
  return <><Link className="back-link" to={existing ? `/cases/${existing.id}` : '/cases'}><ArrowLeft size={15} /> {existing ? 'Back to case' : 'All cases'}</Link><PageHeading eyebrow={existing ? 'Placement record' : 'Placement intake'} title={existing ? 'Edit case' : 'New case'} description="Enter the details below or read them from fictional passport and visa photos." actions={<Button variant="outline" asChild><Link to={existing ? `/cases/${existing.id}/documents` : '/cases/new/documents'} onClick={event => { if (manualStarted && !window.confirm('Switch to photos and discard your unsaved manual edits?')) event.preventDefault(); }}><Camera /> {existing ? 'Add documents' : 'Start with documents'}</Link></Button>} /><div className="form-layout"><form className="panel case-form" onChangeCapture={() => setManualStarted(true)} onSubmit={submit} noValidate><div className="step-tabs">{['Identity', 'Workflow', 'Visa & travel', 'Review'].map((title, index) => <button type="button" key={title} className={step === index + 1 ? 'active' : ''} onClick={() => setStep(index + 1)}><span>{index + 1}</span>{title}</button>)}</div>
    {step === 1 && <section className="form-section"><h2><UserRound size={19} /> Worker & placement</h2><p className="muted">One worker can have more than one placement case.</p><div className="form-grid"><Field title="Worker name *"><input value={worker.name} onChange={event => setWorker(current => ({ ...current, name: event.target.value }))} placeholder="e.g. Demo Hana" /></Field><Field title="Passport / reference" hint="Optional. Fictional identifiers only."><input value={worker.passport} onChange={event => { setWorker(current => ({ ...current, passport: event.target.value })); setReuseDecision(''); }} placeholder="DEMO-0060" /></Field><Field title="Recruiter / R-NAME"><input value={worker.recruiter} onChange={event => setWorker(current => ({ ...current, recruiter: event.target.value }))} /></Field><Field title="Employer type *"><select value={draft.employerType} onChange={event => patch('employerType', event.target.value as PlacementCase['employerType'])}><option value="individual">Individual employer · CV approval</option><option value="company">Company · interview</option></select></Field><Field title="Employer name"><input value={draft.employer} onChange={event => patch('employer', event.target.value)} /></Field><Field title="Assignee"><input value={draft.assignee} onChange={event => patch('assignee', event.target.value)} placeholder="Demo operator" /></Field><Field title="Destination"><select value={draft.destination} onChange={event => patch('destination', event.target.value)}><option value="">Not recorded</option>{['JED', 'MED', 'RUH'].map(value => <option key={value}>{value}</option>)}</select></Field>{dateInput('selectedDate', 'Selected / elected date')}</div>{duplicate && <div className="warning-box"><strong>Matching passport: {duplicate.name}</strong><p>Reuse the existing worker for another placement, or confirm a separate identity.</p><Button type="button" variant="outline" size="sm" onClick={() => { setWorker({ ...duplicate }); setReuseDecision(''); }}>Reuse existing worker</Button><Button type="button" variant="ghost" size="sm" onClick={() => setReuseDecision(duplicate.id)}>{reuseDecision === duplicate.id ? 'Separate worker confirmed' : 'Confirm separate worker'}</Button></div>}{existing && <p className="footnote">Identity changes apply to every placement linked to this worker.</p>}</section>}
    {step === 2 && <section className="form-section"><h2>Requirements & external updates</h2><p className="muted">Record facts reported by staff. This website does not approve or synchronize externally.</p><div className="form-grid">{draft.employerType === 'individual' ? <><Field title="CV status"><select value={draft.cvStatus} onChange={event => patch('cvStatus', event.target.value as PlacementCase['cvStatus'])}>{CV_STATUSES.map(value => <option value={value} key={value}>{label(value)}</option>)}</select></Field>{dateInput('cvSubmittedDate', 'CV submission date')}{dateInput('cvDecisionDate', 'CV decision date')}</> : <><Field title="Interview status"><select value={draft.interviewStatus} onChange={event => patch('interviewStatus', event.target.value as PlacementCase['interviewStatus'])}>{INTERVIEW_STATUSES.map(value => <option value={value} key={value}>{label(value)}</option>)}</select></Field>{dateInput('interviewDate', 'Interview date')}</>}<Field title="Contract received / dropped"><select value={draft.contractReceived ? 'yes' : 'no'} onChange={event => patch('contractReceived', event.target.value === 'yes')}><option value="no">Not recorded</option><option value="yes">Received / dropped</option></select></Field>{dateInput('contractDate', 'Contract receipt date')}<Field title="LMS / LMIS status"><select value={draft.lmsStatus} onChange={event => patch('lmsStatus', event.target.value as PlacementCase['lmsStatus'])}>{LMS_STATUSES.map(value => <option key={value}>{value}</option>)}</select></Field><Field title="LMS identifier / L-ID"><input value={draft.lmsId} onChange={event => patch('lmsId', event.target.value)} /></Field></div><div className="info-box">Only the {draft.employerType === 'individual' ? 'CV approval' : 'interview'} route is required. Earlier information is retained if the employer type changes.</div></section>}
    {step === 3 && <section className="form-section"><h2>Visa & departure</h2><p className="muted">Expiry must come from authoritative information, not a guessed validity period.</p><div className="form-grid">{dateInput('visaDate', 'Recorded visa date')}{dateInput('visaExpiry', 'Visa expiry date')}</div><div className="section-divider" /><label className="checkbox-field"><input type="checkbox" checked={ticketEnabled} onChange={event => setTicketEnabled(event.target.checked)} /> A ticket / departure is recorded</label>{ticketEnabled && <div className="form-grid"><Field title="Departure airport"><select value={airport} onChange={event => setAirport(event.target.value)}>{Object.keys(AIRPORTS).map(value => <option key={value}>{value}</option>)}</select></Field><Field title="Departure date"><input type="date" value={ticketDate} onChange={event => setTicketDate(event.target.value)} /></Field><Field title="Departure time" hint="Leave blank when only the date is known."><input type="time" value={ticketTime} onChange={event => setTicketTime(event.target.value)} /></Field><Field title="Departure timezone"><input readOnly value={AIRPORTS[airport]} /></Field></div>}{booking && <div className="info-box">Changing ticket details preserves the previous booking in history. Removing the ticket cancels its current reminders.</div>}</section>}
    {step === 4 && <section className="form-section"><h2>Review & save</h2><div className="review-grid"><div><small>Worker</small><strong>{worker.name || 'Name required'}</strong></div><div><small>Employer route</small><strong>{draft.employerType === 'individual' ? 'CV approval' : 'Company interview'}</strong></div><div><small>Visa expiry</small><strong>{draft.visaExpiry || 'Unknown · no assumed validity'}</strong></div><div><small>Departure</small><strong>{ticketEnabled ? `${ticketDate || 'Date needed'} ${ticketTime || '· time unknown'}` : 'Not recorded'}</strong></div></div><Field title="Notes"><textarea rows={4} value={draft.notes} onChange={event => patch('notes', event.target.value)} placeholder="Fictional operational notes…" /></Field>{warnings.length > 0 && <div className="warning-box"><strong><TriangleAlert size={16} /> Information to verify</strong><ul>{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul></div>}<div className="info-box"><Check size={17} /> Saved information updates the table, dashboard, timeline, and reminders together.</div></section>}
    {error && <div className="form-error" role="alert">{error}</div>}<div className="form-footer"><Button type="button" variant="ghost" onClick={() => step > 1 ? setStep(step - 1) : navigate(existing ? `/cases/${existing.id}` : '/cases')}>{step > 1 ? 'Previous' : 'Cancel'}</Button><div>{step < 4 ? <Button type="button" onClick={() => setStep(step + 1)}>Continue →</Button> : <Button type="submit"><Save size={16} /> {existing ? 'Save changes' : 'Create case'}</Button>}</div></div></form><aside className="form-aside"><div className="workflow-tip"><h3>Required to start</h3><p>You only need a name and employer type to start. Missing dates stay unknown—not guessed.</p><div className="section-divider" /><small>Prototype limits</small><p>Fictional records stay in this browser. There is no shared workspace or LMS connection.</p></div></aside></div></>;
}
