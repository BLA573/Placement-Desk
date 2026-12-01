import { useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { useDemo } from '../store';
import { EmptyState, PageHeading, ReminderCard } from '../components/shared';

export function RemindersPage() {
  const { reminders } = useDemo();
  const [params, setParams] = useSearchParams();
  const category = params.get('category') || 'all';
  const [state, setState] = useState('all');
  const seen = reminders.filter(reminder => reminder.acknowledged).length;
  const filtered = reminders.filter(reminder => (category === 'all' || reminder.category === category) && (state === 'all' || (state === 'seen' ? reminder.acknowledged : !reminder.acknowledged)));
  return <>
    <PageHeading title="Reminders" description="Marking a reminder as seen doesn’t resolve the issue." />
    <div className="reminder-summary"><strong>{reminders.length} outstanding</strong><span>·</span><span>{seen} marked as seen</span></div>
    <section className="panel">
      <div className="filter-bar">
        <div className="tabs" role="group" aria-label="Reminder categories">{['all', 'visa', 'flight', 'workflow', 'data'].map(value => <button className={category === value ? 'active' : ''} aria-pressed={category === value} key={value} onClick={() => setParams(value === 'all' ? {} : { category: value })}>{value === 'data' ? 'Missing data' : value === 'workflow' ? 'Paperwork' : value}</button>)}</div>
        <select aria-label="Seen filter" value={state} onChange={event => setState(event.target.value)}><option value="all">All outstanding</option><option value="unseen">Not seen</option><option value="seen">Marked as seen</option></select>
      </div>
      {filtered.length ? filtered.map(reminder => <ReminderCard reminder={reminder} key={reminder.id} />) : <EmptyState title="No matching reminders" description="Try another category or filter." />}
    </section>
    <p className="footnote">This demo updates reminders while the site is open. It does not send messages.</p>
  </>;
}
