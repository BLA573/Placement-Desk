import { useState, type ReactNode } from 'react';
import { ArrowLeft, Camera } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useDemo } from '../store';
import { changeLifecycle, recordFlightOutcome } from '../domain/actions';
import { currentBooking, label, type PlacementCase, type Reminder } from '../domain/model';
import { caseWarnings, deriveCase, formatDate } from '../domain/rules';
import { editPlacementPath, placementNumber } from '../lib/placement';
import { Badge, PageHeading, ReminderCard } from '../components/shared';
import { Button } from '../components/ui/button';
import { NotFound } from './not-found';

export function CaseProfile() {
  const { caseId } = useParams();
  const { data, now, reminders, commit } = useDemo();
  const [error, setError] = useState('');
  const placement = data.cases.find(candidate => candidate.id === caseId);
  if (!placement) return <NotFound />;

  const worker = data.workers.find(candidate => candidate.id === placement.workerId)!;
  const derived = deriveCase(placement, now);
  const { booking } = derived;
  const caseReminders = reminders.filter(reminder => reminder.caseId === placement.id);
  const events = data.events.filter(event => event.caseId === placement.id).reverse();
  const warnings = caseWarnings(placement, now);
  const earlierBookings = placement.bookings.filter(candidate => candidate.id !== booking?.id).reverse();
  const company = placement.employerType === 'company';
  const safe = (action: () => void) => {
    try { action(); setError(''); } catch (failure) { setError((failure as Error).message); }
  };
  const recordOutcome = (outcome: 'flown' | 'missed') => {
    const message = outcome === 'flown'
      ? 'Confirm the worker actually flew? A passed departure time alone is not proof.'
      : 'Confirm that staff verified the flight was missed?';
    if (window.confirm(message)) safe(() => commit(current => {
      const latest = current.cases.find(candidate => candidate.id === placement.id);
      if (!latest || currentBooking(latest)?.id !== booking?.id) throw new Error('The booking changed. Review the current flight before confirming.');
      return recordFlightOutcome(current, placement.id, outcome);
    }));
  };

  return <>
    <Link className="back-link" to="/cases"><ArrowLeft aria-hidden="true" /> Back to work list</Link>
    <PageHeading eyebrow={`Placement ${placementNumber(placement)}`} title={worker.name} description={`${company ? 'Company' : 'Individual'} employer${placement.destination ? ` · ${placement.destination}` : ''}`} actions={<Badge className={placement.lifecycle === 'completed' ? 'badge-success' : ''}>{label(placement.lifecycle)}</Badge>} />
    {error && <p role="alert" className="global-error">{error}</p>}
    <div className="placement-stack">
      <NextAction placement={placement} reminder={caseReminders[0]} departurePassed={derived.departurePassed} />
      <div className="placement-groups">
        <PlacementGroup id="paperwork" title="Approvals and paperwork" action={<UpdateLink to={editPlacementPath(placement.id, 'paperwork')}>Update paperwork</UpdateLink>}>
          <dl>
            <Detail title={company ? 'Company interview' : 'CV approval'}>{label(company ? placement.interviewStatus : placement.cvStatus)}</Detail>
            <Detail title="Contract">{placement.contractReceived ? `Received${placement.contractDate ? ` · ${formatDate(placement.contractDate)}` : ''}` : 'Not recorded'}</Detail>
            <Detail title="LMS status">{placement.lmsStatus}{placement.lmsId && ` · ${placement.lmsId}`}</Detail>
          </dl>
        </PlacementGroup>
        <PlacementGroup id="visa" title="Visa" action={<UpdateLink to={editPlacementPath(placement.id, 'visa')}>Update visa</UpdateLink>}>
          <dl>
            <Detail title="Issue date">{formatDate(placement.visaDate)}</Detail>
            <Detail title="Expiry date">{formatDate(placement.visaExpiry)}</Detail>
          </dl>
          {placement.visaExpiry && <Badge severity={derived.visaSeverity}>{derived.visaText}</Badge>}
          <Link className="text-link" to={`/cases/${placement.id}/documents`}><Camera aria-hidden="true" /> Add documents</Link>
        </PlacementGroup>
        <PlacementGroup id="travel" title="Travel" action={<UpdateLink to={editPlacementPath(placement.id, 'travel')}>{booking ? 'Change flight' : 'Add flight'}</UpdateLink>}>
          {booking ? <>
            <dl>
              <Detail title="Route">{booking.airport} → {placement.destination || 'Destination not recorded'}</Detail>
              <Detail title="Departure">{formatDate(booking.departureAt || booking.departureDate, booking.zone)}{booking.departureDate ? ' · Time not recorded' : ' · Local time'}</Detail>
            </dl>
            <Badge severity={derived.flightSeverity}>{derived.flightText}</Badge>
            {placement.lifecycle === 'active' && <div className="form-inline-actions">
              <Button variant="outline" size="sm" onClick={() => recordOutcome('flown')}>Confirm flown</Button>
              {booking.outcome !== 'missed' && <Button variant="outline" size="sm" onClick={() => recordOutcome('missed')}>Record missed</Button>}
            </div>}
          </> : <p className="muted">No flight recorded.</p>}
        </PlacementGroup>
      </div>
      <details className="panel placement-more">
        <summary>More details</summary>
        <div className="placement-more-content">
          <section className="placement-extra">
            <div className="placement-extra-heading"><h2>Placement details</h2><UpdateLink to={editPlacementPath(placement.id, 'details')}>Edit details</UpdateLink></div>
            <dl>
              <Detail title="Passport or reference">{worker.passport || 'Not recorded'}</Detail>
              <Detail title="Recruiter">{worker.recruiter || 'Not recorded'}</Detail>
              <Detail title="Employer">{placement.employer || 'Not recorded'}</Detail>
              <Detail title="Assigned to">{placement.assignee || 'Not recorded'}</Detail>
              <Detail title="Selection date">{formatDate(placement.selectedDate)}{derived.selectedAge !== null && ` · ${derived.selectedAge} days since selection`}</Detail>
              {company ? <Detail title="Interview date">{formatDate(placement.interviewDate)}</Detail> : <>
                <Detail title="CV submission date">{formatDate(placement.cvSubmittedDate)}</Detail>
                <Detail title="CV decision date">{formatDate(placement.cvDecisionDate)}</Detail>
              </>}
            </dl>
            <h3>Notes</h3>
            <p className="notes">{placement.notes || 'No notes yet.'}</p>
          </section>
          {warnings.length > 0 && <section className="placement-extra">
            <h2>Information to verify</h2>
            <ul className="placement-warnings">{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
          </section>}
          {earlierBookings.length > 0 && <section className="placement-extra">
            <h2>Booking history</h2>
            <ul className="placement-records" role="list">{earlierBookings.map(previous => <li key={previous.id}>
              <strong>{previous.airport} · {formatDate(previous.departureAt || previous.departureDate, previous.zone)}</strong>
              <p>{label(previous.state)} · {label(previous.outcome)}{previous.departureDate && ' · Time not recorded'}</p>
            </li>)}</ul>
          </section>}
          {caseReminders.length > 0 && <section className="placement-extra">
            <h2>Reminders for this placement</h2>
            {caseReminders.map(reminder => <ReminderCard key={reminder.id} reminder={reminder} linkToPlacement={false} />)}
          </section>}
          <section className="placement-extra">
            <h2>Activity history</h2>
            <ul className="placement-records" role="list">{events.map(event => <li key={event.id}>
              <strong>{event.action}</strong>
              <p>{formatDate(event.at)} EAT · {event.actor}</p>
              {event.changes.map((change, index) => <p key={`${change.field}-${index}`}>{label(change.field)}: {change.before} → {change.after}</p>)}
            </li>)}</ul>
            <p className="footnote">Saved in this browser, not a production audit log.</p>
          </section>
          <Button variant="outline" size="sm" onClick={() => {
            const active = placement.lifecycle === 'active';
            const message = active ? 'Cancel this placement and stop its reminders?' : 'Reopen this placement? Previous bookings stay in history.';
            if (window.confirm(message)) safe(() => commit(current => changeLifecycle(current, placement.id, active ? 'cancelled' : 'active')));
          }}>{placement.lifecycle === 'active' ? 'Cancel placement' : 'Reopen placement'}</Button>
        </div>
      </details>
    </div>
  </>;
}

function NextAction({ placement, reminder, departurePassed }: { placement: PlacementCase; reminder?: Reminder; departurePassed: boolean }) {
  if (!reminder) return <section className="panel next-action" aria-labelledby="next-action"><h2 id="next-action">Next action</h2><p className="muted">Nothing flagged.</p></section>;
  const travelZone = reminder.category === 'flight' ? currentBooking(placement)?.zone : undefined;
  return <section className={`panel next-action next-action-${reminder.severity}`} aria-labelledby="next-action">
    <div className="next-action-copy">
      <h2 id="next-action">Next action</h2>
      <h3>{reminder.title} {reminder.acknowledged && <Badge>Seen</Badge>}</h3>
      <p>{reminder.detail}</p>
      {reminder.deadline && <p>Due date: <time dateTime={reminder.deadline}>{formatDate(reminder.deadline, travelZone)}</time></p>}
    </div>
    <div className="form-inline-actions">{nextActionLinks(placement, reminder, departurePassed).map(action => (
      <Button key={action.to} variant={action.secondary ? 'outline' : 'default'} asChild>
        {action.to.startsWith('#') ? <a href={action.to}>{action.label}</a> : <Link to={action.to}>{action.label}</Link>}
      </Button>
    ))}</div>
  </section>;
}

function nextActionLinks(placement: PlacementCase, reminder: Reminder, departurePassed: boolean): { to: string; label: string; secondary?: boolean }[] {
  switch (reminder.rule) {
    case 'visa-unknown': return [{ to: editPlacementPath(placement.id, 'visa'), label: 'Enter expiry date' }];
    case 'visa-deadline': return [{ to: editPlacementPath(placement.id, 'visa'), label: 'Review visa' }];
    case 'visa-ticket-mismatch': return [{ to: editPlacementPath(placement.id, 'visa'), label: 'Review visa' }, { to: editPlacementPath(placement.id, 'travel'), label: 'Review booking', secondary: true }];
    case 'flight':
      if (currentBooking(placement)?.outcome === 'missed') return [{ to: editPlacementPath(placement.id, 'travel'), label: 'Rebook flight' }];
      return [{ to: '#travel', label: departurePassed ? 'Confirm flown or missed' : 'Review flight' }];
    case 'approval': return [{ to: editPlacementPath(placement.id, 'paperwork'), label: placement.employerType === 'company' ? 'Update interview' : 'Update CV status' }];
    case 'contract': return [{ to: editPlacementPath(placement.id, 'paperwork'), label: 'Record contract' }];
    case 'lms': return [{ to: editPlacementPath(placement.id, 'paperwork'), label: 'Update LMS status' }];
  }
}

function PlacementGroup({ id, title, action, children }: { id: string; title: string; action: ReactNode; children: ReactNode }) {
  return <section id={id} className="panel placement-group" tabIndex={-1} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>{title}</h2>
    <div className="placement-group-body">{children}</div>
    {action}
  </section>;
}

function Detail({ title, children }: { title: string; children: ReactNode }) {
  return <div><dt>{title}</dt><dd>{children}</dd></div>;
}

function UpdateLink({ to, children }: { to: string; children: string }) {
  return <Button variant="outline" size="sm" asChild><Link to={to}>{children}</Link></Button>;
}
