import { ArrowRight, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DateTime } from 'luxon';
import { useDemo } from '../store';
import { deriveCase, formatDate } from '../domain/rules';
import { OPERATING_ZONE } from '../domain/model';
import { Badge, EmptyState, PageHeading, ReminderCard } from '../components/shared';
import { Button } from '../components/ui/button';

export function Dashboard() {
  const { data, now, reminders } = useDemo();
  const active = data.cases.filter(placement => placement.lifecycle === 'active');
  const visas = reminders.filter(reminder => reminder.category === 'visa' && reminder.title !== 'Departure is after visa expiry');
  const expired = visas.filter(reminder => reminder.title === 'Visa expired');
  const upcoming = active.filter(placement => {
    const derived = deriveCase(placement, now);
    return derived.booking?.outcome === 'unconfirmed' && ((derived.flightHours !== null && derived.flightHours > 0 && derived.flightHours <= 24) || derived.flightDays === 0);
  });
  const outcomes = reminders.filter(reminder => reminder.title === 'Confirm departure outcome');
  const attention = reminders.filter(reminder => !reminder.acknowledged);
  const flights = active.filter(placement => {
    const derived = deriveCase(placement, now);
    return derived.booking?.outcome === 'unconfirmed' && !derived.departurePassed;
  }).sort((first, second) => (deriveCase(first, now).booking?.departureAt || deriveCase(first, now).booking?.departureDate || '').localeCompare(deriveCase(second, now).booking?.departureAt || deriveCase(second, now).booking?.departureDate || '')).slice(0, 3);
  const metrics = [
    { title: 'Visa deadlines', count: visas.length, note: `${expired.length} already expired`, severity: 'critical', filter: 'visa' },
    { title: 'Flights in 24 hours', count: upcoming.length, note: 'Check travel readiness', severity: 'warning', filter: 'flight' },
    { title: 'Confirm departures', count: outcomes.length, note: 'Awaiting staff confirmation', severity: 'critical', filter: 'flight' },
    { title: 'Approval follow-ups', count: reminders.filter(reminder => reminder.category === 'workflow' && reminder.title.includes('needed')).length, note: 'CV, interview or LMS update', severity: 'info', filter: 'workflow' },
  ];

  return (
    <>
      <PageHeading
        eyebrow={DateTime.fromISO(now).setZone(OPERATING_ZONE).toFormat('cccc, d LLLL yyyy')}
        title="Today"
        description="Visa deadlines, approval follow-ups and scheduled departures"
        actions={<Button asChild><Link to="/cases/new"><Plus size={16} /> New case</Link></Button>}
      />
      <section className="summary-banner">
        <div>
          <h2>{active.length} active placements</h2>
          <p>{attention.length} unacknowledged reminders · Calculated from recorded dates</p>
        </div>
        <Link to="/reminders">Review inbox <ArrowRight size={14} /></Link>
      </section>
      <section className="metric-grid" aria-label="Today's metrics">
        {metrics.map(metric => (
          <Link to={`/reminders?category=${metric.filter}`} className="metric-card" key={metric.title}>
            <div className="metric-top">{metric.title}</div>
            <strong className={metric.count ? `metric-value-${metric.severity}` : ''}>{metric.count}</strong>
            <div className="metric-bottom">{metric.note}</div>
          </Link>
        ))}
      </section>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div><h2>Priority actions</h2><p>Sorted by severity and deadline</p></div>
            <Link to="/reminders">All reminders <ArrowRight size={16} /></Link>
          </div>
          {attention.length ? attention.slice(0, 3).map(reminder => <ReminderCard key={reminder.id} reminder={reminder} />) : <EmptyState title="You're up to date" description="No unacknowledged reminders currently need attention." />}
          <div className="panel-note">Deadlines are calculated from recorded dates. Past flight time does not confirm departure.</div>
        </section>
        <aside className="dashboard-side">
          <section className="panel">
            <div className="panel-heading"><div><h2>Upcoming departures</h2><p>Current ticket records</p></div><Link to="/cases">All cases</Link></div>
            {flights.length ? flights.map(placement => {
              const worker = data.workers.find(candidate => candidate.id === placement.workerId)!;
              const derived = deriveCase(placement, now);
              return (
                <Link to={`/cases/${placement.id}`} className="flight-row" key={placement.id}>
                  <div className="flight-route"><span>{derived.booking!.airport}</span><ArrowRight size={12} /><span>{placement.destination}</span><Badge severity={derived.flightSeverity}>{derived.flightText}</Badge></div>
                  <strong>{worker.name}</strong>
                  <small>{formatDate(derived.booking!.departureAt || derived.booking!.departureDate, derived.booking!.zone)} · {derived.booking!.zone} · Ticket recorded</small>
                </Link>
              );
            }) : <EmptyState title="No upcoming departures" description="Add ticket information to see the travel schedule." />}
            <div className="panel-note">Flight outcomes are confirmed by staff, never inferred from time.</div>
          </section>
        </aside>
      </div>
    </>
  );
}
