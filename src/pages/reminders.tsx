import { useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { useDemo } from '../store';
import { EmptyState, PageHeading, ReminderCard } from '../components/shared';

export function RemindersPage() {
  const { reminders } = useDemo();
  const [params, setParams] = useSearchParams();
  const category = params.get('category') || 'all';
  const [state, setState] = useState('all');
  const filtered = reminders.filter(reminder => (category === 'all' || reminder.category === category) && (state === 'all' || (state === 'seen' ? reminder.acknowledged : !reminder.acknowledged)));
  return <><PageHeading eyebrow="Visa, travel and workflow" title="Reminders" description="Acknowledging a reminder marks it as seen. Only fixing the underlying condition resolves it." /><div className="reminder-summary"><strong>{reminders.filter(reminder => !reminder.acknowledged).length} need attention</strong><span>·</span><span>{reminders.filter(reminder => reminder.acknowledged).length} acknowledged</span></div><section className="panel"><div className="filter-bar"><div className="tabs" aria-label="Reminder categories">{['all', 'visa', 'flight', 'workflow', 'data'].map(value => <button className={category === value ? 'active' : ''} key={value} onClick={() => setParams(value === 'all' ? {} : { category: value })}>{value === 'data' ? 'Missing data' : value}</button>)}</div><select aria-label="Acknowledgement filter" value={state} onChange={event => setState(event.target.value)}><option value="all">All active reminders</option><option value="unseen">Needs attention</option><option value="seen">Acknowledged</option></select></div>{filtered.length ? filtered.map(reminder => <ReminderCard reminder={reminder} key={reminder.id} />) : <EmptyState title="Nothing in this view" description="Try another category or acknowledgement filter." />}</section><p className="footnote">Reminder rules run while the website is open and recalculate when you return. This demo does not send messages or run while closed.</p></>;
}
