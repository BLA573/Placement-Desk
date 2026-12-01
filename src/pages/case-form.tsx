import { cloneElement, useId, useRef, useState, type FormEvent, type ReactElement } from 'react';
import { DateTime } from 'luxon';
import { ArrowLeft, ArrowRight, Camera } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ZodError } from 'zod';
import { AIRPORTS, CV_STATUSES, INTERVIEW_STATUSES, LMS_STATUSES, currentBooking, label, normalizePassport, type FlightBooking, type PlacementCase, type Worker } from '../domain/model';
import { emptyCase, rebookFlight, saveCase } from '../domain/actions';
import { attachmentFields, attachmentOptions, deleteAttachmentFiles, validateAttachment, writeAttachmentFiles, type AttachmentField } from '../domain/attachments';
import { editPlacementPath, isPlacementSection, placementNumber, placementSections, type PlacementSection } from '../lib/placement';
import { useDemo } from '../store';
import { Button } from '../components/ui/button';
import { PageHeading } from '../components/shared';
import { NotFound } from './not-found';

function Field({ title, children, hint }: { title: string; children: ReactElement<{ id?: string; 'aria-describedby'?: string }>; hint?: string }) {
  const id = useId();
  return <div className="form-field"><label htmlFor={id}>{title}</label>{cloneElement(children, { id, 'aria-describedby': hint ? `${id}-hint` : undefined })}{hint && <small id={`${id}-hint`}>{hint}</small>}</div>;
}

export function CaseForm() {
  const { caseId } = useParams();
  const [params] = useSearchParams();
  const { data } = useDemo();
  if (!caseId) return <NewPlacement key="new" />;
  const placement = data.cases.find(candidate => candidate.id === caseId);
  if (!placement) return <NotFound />;
  const worker = data.workers.find(candidate => candidate.id === placement.workerId)!;
  const section = params.get('section');

  if (isPlacementSection(section)) return <PlacementEditor key={`${caseId}:${section}`} placement={placement} worker={worker} section={section} />;
  return <>
    <BackLink to={`/cases/${caseId}`}>Back to placement</BackLink>
    <PageHeading eyebrow={`Placement ${placementNumber(placement)} · ${worker.name}`} title="Update placement" description="Choose what you want to change." />
    <ul className="panel edit-choices" role="list">
      {Object.entries(placementSections).map(([key, item]) => isPlacementSection(key) && <li key={key}>
        <Link to={editPlacementPath(caseId, key)}><span><strong>{item.title}</strong><small>{item.description}</small></span><ArrowRight aria-hidden="true" /></Link>
      </li>)}
    </ul>
  </>;
}

type MatchDecision = { workerId: string; action: 'reuse' | 'separate' };

function matchingWorker(workers: Worker[], worker: Worker) {
  const passport = normalizePassport(worker.passport);
  return passport ? workers.find(candidate => candidate.id !== worker.id && normalizePassport(candidate.passport) === passport) : undefined;
}

function resolveWorker(workers: Worker[], worker: Worker, decision: MatchDecision | undefined) {
  const match = matchingWorker(workers, worker);
  if (match && decision?.workerId === match.id) return decision.action === 'reuse' ? match : worker;
  if (match || decision) throw new Error('Check the matching passport. Reuse the existing worker or confirm a separate worker.');
  return worker;
}

function WorkerMatch({ match, decision, choose }: { match: Worker; decision?: MatchDecision; choose: (decision: MatchDecision) => void }) {
  return <div className="worker-match">
    <p><strong>Matching passport: {match.name}</strong></p>
    <p>Use the existing worker for this placement, or confirm this is someone else.</p>
    <div className="form-inline-actions">
      <Button type="button" variant="outline" size="sm" aria-pressed={decision?.action === 'reuse'} onClick={() => choose({ workerId: match.id, action: 'reuse' })}>Reuse existing worker</Button>
      <Button type="button" variant="outline" size="sm" aria-pressed={decision?.action === 'separate'} onClick={() => choose({ workerId: match.id, action: 'separate' })}>Confirm separate worker</Button>
    </div>
  </div>;
}

function NewPlacement() {
  const { data, commit } = useDemo();
  const navigate = useNavigate();
  const [worker, setWorker] = useState<Worker>(() => ({ id: crypto.randomUUID(), name: '', passport: '', recruiter: '' }));
  const [employerType, setEmployerType] = useState<PlacementCase['employerType'] | ''>('');
  const [decision, setDecision] = useState<MatchDecision>();
  const [error, setError] = useState('');
  const match = matchingWorker(data.workers, worker);
  const reuse = decision?.action === 'reuse' && match?.id === decision.workerId ? match : undefined;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!employerType) { setError('Choose who is hiring.'); return; }
    try {
      const placement = { ...emptyCase(), employerType };
      commit(current => saveCase(current, resolveWorker(current.workers, worker, decision), placement), 'Placement saved.');
      navigate(`/cases/${placement.id}`);
    } catch (failure) { setError(formError(failure)); }
  };

  return <>
    <BackLink to="/cases">Back to work list</BackLink>
    <PageHeading title="Add placement" description="Start with the worker’s name and who’s hiring. Add other details later." />
    <form className="panel focused-form quick-create" onSubmit={submit}>
      <div className="form-section focused-fields">
        <Field title="Worker name"><input required value={reuse?.name ?? worker.name} readOnly={!!reuse} onChange={event => setWorker(current => ({ ...current, name: event.target.value }))} placeholder="e.g. Hana Example" /></Field>
        <fieldset className="employer-choices">
          <legend>Who’s hiring?</legend>
          <div>{(['individual', 'company'] as const).map(value => <label key={value}>
            <input type="radio" name="employerType" value={value} checked={employerType === value} onChange={() => setEmployerType(value)} required /> {label(value)}
          </label>)}</div>
        </fieldset>
        <Field title="Passport or reference (optional)" hint="Use a fictional identifier only."><input value={worker.passport} onChange={event => { setWorker(current => ({ ...current, passport: event.target.value })); setDecision(undefined); }} /></Field>
        {match && <WorkerMatch match={match} decision={decision} choose={setDecision} />}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <FormActions back="/cases" save="Save placement" />
    </form>
    <Link className="photo-option text-link" to="/cases/new/documents" onClick={event => {
      if ((worker.name || worker.passport || employerType) && !window.confirm('Switch to photos and discard this unsaved placement?')) event.preventDefault();
    }}><Camera aria-hidden="true" /> Fill from a photo</Link>
  </>;
}

type TicketFields = { recorded: boolean; airport: FlightBooking['airport']; date: string; time: string };
type DateField = 'selectedDate' | 'cvSubmittedDate' | 'cvDecisionDate' | 'videoSentDate' | 'interviewDate' | 'contractSignedDate' | 'visaDate' | 'visaStampedDate' | 'visaExpiry';

function ticketFields(placement: PlacementCase): TicketFields {
  const booking = currentBooking(placement);
  const local = booking?.departureAt ? DateTime.fromISO(booking.departureAt).setZone(booking.zone) : null;
  return { recorded: !!booking, airport: booking?.airport || 'ADD', date: local?.toISODate() || booking?.departureDate || '', time: local?.toFormat('HH:mm') || '' };
}

function updateTicket(placement: PlacementCase, ticket: TicketFields) {
  if (!ticket.recorded) return { ...placement, bookings: placement.bookings.map(booking => booking.state === 'active' ? { ...booking, state: 'cancelled' as const } : booking) };
  if (!ticket.date) throw new Error('Enter the departure date.');
  const zone = AIRPORTS[ticket.airport];
  const local = DateTime.fromISO(ticket.time ? `${ticket.date}T${ticket.time}` : ticket.date, { zone });
  if (!local.isValid) throw new Error('Enter valid departure details.');
  const departureAt = ticket.time ? local.toUTC().toISO()! : null;
  const departureDate = ticket.time ? null : ticket.date;
  const booking = currentBooking(placement);
  if (booking?.airport === ticket.airport && booking.departureAt === departureAt && booking.departureDate === departureDate) return placement;
  return rebookFlight(placement, { id: crypto.randomUUID(), airport: ticket.airport, zone, departureAt, departureDate, state: 'active', outcome: 'unconfirmed', actualDepartureAt: null });
}

function changedFields<RecordType extends object>(initial: RecordType, draft: RecordType) {
  const patch: Partial<RecordType> = {};
  for (const key of Object.keys(draft) as (keyof RecordType)[]) {
    if (initial[key] !== draft[key]) patch[key] = draft[key];
  }
  return patch;
}

function PlacementEditor({ placement, worker, section }: { placement: PlacementCase; worker: Worker; section: PlacementSection }) {
  const { data, commit } = useDemo();
  const navigate = useNavigate();
  const form = useRef<HTMLFormElement>(null);
  const [initial] = useState(() => ({ placement, worker, ticket: ticketFields(placement) }));
  const [draft, setDraft] = useState(initial.placement);
  const [identity, setIdentity] = useState(initial.worker);
  const [ticket, setTicket] = useState(initial.ticket);
  const [decision, setDecision] = useState<MatchDecision>();
  const [files, setFiles] = useState<Partial<Record<AttachmentField, File | null>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const back = `/cases/${placement.id}`;
  const passportChanged = normalizePassport(initial.worker.passport) !== normalizePassport(identity.passport);
  const match = passportChanged ? matchingWorker(data.workers, identity) : undefined;
  const reuse = decision?.action === 'reuse' && match?.id === decision.workerId ? match : undefined;
  const change = <Key extends keyof PlacementCase>(key: Key, value: PlacementCase[Key]) => setDraft(current => ({ ...current, [key]: value }));
  const dateField = (key: DateField, title: string, hint?: string) => <Field title={title} hint={hint}><input type="date" value={draft[key] || ''} onChange={event => change(key, event.target.value || null)} /></Field>;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setError('');
    const placementPatch = changedFields(initial.placement, draft);
    const workerPatch = changedFields(initial.worker, identity);
    const fileChanges = attachmentFields.filter(field => files[field] !== undefined);
    const travelChanged = section === 'travel' && Object.keys(changedFields(initial.ticket, ticket)).length > 0;
    if (!travelChanged && !fileChanges.length && !Object.keys(placementPatch).length && !Object.keys(workerPatch).length) { navigate(back); return; }

    let stagedIds: string[] = [];
    const replacedIds: string[] = [];
    try {
      const uploads = fileChanges.flatMap(field => {
        const file = files[field];
        if (!file) { placementPatch[field] = null; return []; }
        validateAttachment(field, file);
        const id = crypto.randomUUID();
        placementPatch[field] = { id, name: file.name };
        return [{ id, file }];
      });
      if (uploads.length) {
        setSaving(true);
        await writeAttachmentFiles(uploads);
        stagedIds = uploads.map(upload => upload.id);
      }
      commit(current => {
        const latest = current.cases.find(candidate => candidate.id === placement.id);
        if (!latest || latest.createdAt !== initial.placement.createdAt) throw new Error('This placement is no longer the same record. Reopen it before saving.');
        const latestWorker = current.workers.find(candidate => candidate.id === latest.workerId)!;
        if (section === 'paperwork' && latest.employerType !== initial.placement.employerType) throw new Error('The employer type changed. Reopen this section before saving.');
        if (fileChanges.length && latestWorker.id !== initial.worker.id) throw new Error('The worker changed. Reopen the paperwork before saving files.');
        if (section === 'details' && Object.keys(workerPatch).length && latestWorker.id !== initial.worker.id) throw new Error('The worker linked to this placement changed. Reopen this section before saving.');
        if (travelChanged && currentBooking(latest)?.id !== currentBooking(initial.placement)?.id) throw new Error('The booking changed. Reopen this section before saving.');
        for (const field of fileChanges) {
          const previous = latest[field];
          if (previous?.id !== initial.placement[field]?.id) throw new Error('A file changed. Reopen the paperwork before saving files.');
          if (previous) replacedIds.push(previous.id);
        }

        const updatedWorker = { ...latestWorker, ...workerPatch };
        const nextWorker = passportChanged ? resolveWorker(current.workers, updatedWorker, decision) : updatedWorker;
        const updated = { ...latest, ...placementPatch };
        return saveCase(current, nextWorker, travelChanged ? updateTicket(updated, ticket) : updated);
      });
    } catch (failure) {
      await deleteAttachmentFiles(stagedIds).catch(() => {});
      setError(formError(failure));
      return;
    } finally { setSaving(false); }
    void deleteAttachmentFiles(replacedIds).catch(() => {});
    if (form.current) navigate(back);
  };

  return <>
    <BackLink to={back}>Back to placement</BackLink>
    <PageHeading eyebrow={`Placement ${placementNumber(placement)} · ${worker.name}`} title={placementSections[section].title} description={placementSections[section].description} />
    <form ref={form} className="panel focused-form" onSubmit={submit}>
      <fieldset className="form-section focused-fields" disabled={saving}>
        {section === 'paperwork' && <>
          <div className="paperwork-section">
            <h2>{draft.employerType === 'individual' ? 'CV and video' : 'Company interview'}</h2>
            <div className="form-grid">
              {draft.employerType === 'individual' ? <>
                <Field title="CV status"><select value={draft.cvStatus} onChange={event => change('cvStatus', event.target.value as PlacementCase['cvStatus'])}>{CV_STATUSES.map(value => <option value={value} key={value}>{label(value)}</option>)}</select></Field>
                {dateField('cvSubmittedDate', 'CV submission date')}
                {dateField('cvDecisionDate', 'CV decision date')}
                <Field title="Video sent to"><input value={draft.videoSentTo} onChange={event => change('videoSentTo', event.target.value)} /></Field>
                {dateField('videoSentDate', 'Video sent date')}
              </> : <>
                <Field title="Interview status"><select value={draft.interviewStatus} onChange={event => change('interviewStatus', event.target.value as PlacementCase['interviewStatus'])}>{INTERVIEW_STATUSES.map(value => <option value={value} key={value}>{label(value)}</option>)}</select></Field>
                {dateField('interviewDate', 'Interview date')}
              </>}
            </div>
            {draft.employerType === 'individual' && <>
              <p className="footnote">Fictional files only. Saved in this browser, not sent to the recipient.</p>
              <div className="form-grid">{attachmentFields.map(field => <AttachmentInput key={field} field={field} savedName={draft[field]?.name} pending={files[field]} choose={file => setFiles(current => ({ ...current, [field]: file }))} />)}</div>
            </>}
          </div>
          <div className="paperwork-section">
            <h2>Contract</h2>
            <div className="form-grid">
              {dateField('contractSignedDate', 'Contract signing date', 'Signing counts as approval. Record receipt separately.')}
              <Field title="Contract received"><select value={draft.contractReceived || draft.contractDate ? 'yes' : 'no'} onChange={event => {
                const received = event.target.value === 'yes';
                setDraft(current => ({ ...current, contractReceived: received, contractDate: received ? current.contractDate : null }));
              }}><option value="no">Not recorded</option><option value="yes">Received</option></select></Field>
              <Field title="Contract receipt date"><input type="date" value={draft.contractDate || ''} onChange={event => {
                const date = event.target.value || null;
                setDraft(current => ({ ...current, contractDate: date, contractReceived: !!date || current.contractReceived }));
              }} /></Field>
            </div>
          </div>
          <div className="paperwork-section">
            <h2>LMS</h2>
            <div className="form-grid">
              <Field title="LMS ID"><input value={draft.lmsId} onChange={event => change('lmsId', event.target.value)} /></Field>
              <Field title="LMS status" hint="Enter the status reported by the external system."><select value={draft.lmsStatus} onChange={event => change('lmsStatus', event.target.value as PlacementCase['lmsStatus'])}>{LMS_STATUSES.map(value => <option key={value}>{value}</option>)}</select></Field>
            </div>
          </div>
        </>}
        {section === 'visa' && <div className="form-grid">
          {dateField('visaDate', 'Visa issue date')}
          {dateField('visaStampedDate', 'Visa stamped and approved date', 'Enter the date both were confirmed. This enables the flight countdown.')}
          {dateField('visaExpiry', 'Visa expiry date', 'Use the recorded expiry date. Leave it blank if unknown.')}
        </div>}
        {section === 'travel' && <>
          {initial.ticket.recorded && <label className="checkbox-field ticket-checkbox"><input type="checkbox" checked={ticket.recorded} onChange={event => setTicket(current => ({ ...current, recorded: event.target.checked }))} /> A flight is booked</label>}
          {(ticket.recorded || !initial.ticket.recorded) && <div className="form-grid">
            <Field title="Departure airport"><select value={ticket.airport} onChange={event => setTicket(current => ({ ...current, airport: event.target.value as TicketFields['airport'], recorded: true }))}>{Object.keys(AIRPORTS).map(value => <option key={value}>{value}</option>)}</select></Field>
            <Field title="Departure date"><input type="date" required value={ticket.date} onChange={event => setTicket(current => ({ ...current, date: event.target.value, recorded: true }))} /></Field>
            <Field title="Departure time (optional)" hint={`Local time at ${ticket.airport} (${AIRPORTS[ticket.airport]}). Leave blank if only the date is known.`}><input type="time" value={ticket.time} onChange={event => setTicket(current => ({ ...current, time: event.target.value, recorded: true }))} /></Field>
          </div>}
          {!ticket.recorded && initial.ticket.recorded && <div className="worker-match">Saving will remove the current flight from the travel plan and keep it in booking history.</div>}
        </>}
        {section === 'details' && <>
          <div className="form-grid">
            <Field title="Worker name"><input required value={reuse?.name ?? identity.name} readOnly={!!reuse} onChange={event => setIdentity(current => ({ ...current, name: event.target.value }))} /></Field>
            <Field title="Passport or reference (optional)"><input value={identity.passport} onChange={event => { setIdentity(current => ({ ...current, passport: event.target.value })); setDecision(undefined); }} /></Field>
            <Field title="Recruiter"><input value={reuse?.recruiter ?? identity.recruiter} readOnly={!!reuse} onChange={event => setIdentity(current => ({ ...current, recruiter: event.target.value }))} /></Field>
            <Field title="Who’s hiring?"><select value={draft.employerType} onChange={event => change('employerType', event.target.value as PlacementCase['employerType'])}><option value="individual">Individual</option><option value="company">Company</option></select></Field>
            <Field title="Employer name"><input value={draft.employer} onChange={event => change('employer', event.target.value)} /></Field>
            <Field title="Assigned to"><input value={draft.assignee} onChange={event => change('assignee', event.target.value)} /></Field>
            <Field title="Destination"><select value={draft.destination} onChange={event => change('destination', event.target.value)}><option value="">Not recorded</option>{Array.from(new Set(['JED', 'MED', 'RUH', draft.destination].filter(Boolean))).map(value => <option key={value}>{value}</option>)}</select></Field>
            {dateField('selectedDate', 'Selection date')}
          </div>
          {match && <WorkerMatch match={match} decision={decision} choose={setDecision} />}
          <Field title="Notes"><textarea rows={4} value={draft.notes} onChange={event => change('notes', event.target.value)} /></Field>
          <small className="muted">Changing a worker’s identity details updates every placement linked to that worker.</small>
        </>}
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <FormActions back={back} save="Save changes" saving={saving} />
    </form>
  </>;
}

function BackLink({ to, children }: { to: string; children: string }) {
  return <Link className="back-link" to={to}><ArrowLeft aria-hidden="true" /> {children}</Link>;
}

function AttachmentInput({ field, savedName, pending, choose }: { field: AttachmentField; savedName?: string; pending?: File | null; choose: (file: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { label, extensions, maxMiB } = attachmentOptions[field];
  const name = pending === undefined ? savedName : pending?.name;
  return <div className="attachment-input">
    <Field title={`${label} file`} hint={`${extensions.join(', ')} · up to ${maxMiB} MiB`}><input ref={input} type="file" accept={extensions.join(',')} onChange={event => {
      const file = event.currentTarget.files?.[0];
      if (file) choose(file);
    }} /></Field>
    {name && <div className="form-inline-actions"><span>{pending ? 'Selected' : 'Saved'}: {name}</span><Button type="button" variant="ghost" size="sm" onClick={() => {
      if (input.current) input.current.value = '';
      choose(null);
    }} aria-label={`Remove ${label} file`}>Remove</Button></div>}
    {pending === null && savedName && <p>File will be removed when you save.</p>}
  </div>;
}

function FormActions({ back, save, saving = false }: { back: string; save: string; saving?: boolean }) {
  return <div className="form-footer"><Button variant="ghost" asChild><Link to={back}>Cancel</Link></Button><Button type="submit" disabled={saving}>{saving ? 'Saving…' : save}</Button></div>;
}

function formError(failure: unknown) {
  if (failure instanceof ZodError) return failure.issues.map(issue => issue.message).join(' · ');
  return failure instanceof Error ? failure.message : 'Could not save this placement.';
}
