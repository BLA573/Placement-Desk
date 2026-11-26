import { ArrowUpRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState, type ReactNode } from 'react';
import { useDemo } from '../store';
import { type Reminder, type Severity } from '../domain/model';
import { Button } from './ui/button';

export function Badge({ children, severity, className = '' }: { children: ReactNode; severity?: Severity | null; className?: string }) {
  return <span className={`badge ${severity ? `badge-${severity}` : 'badge-neutral'} ${className}`}>{children}</span>;
}

export function PageHeading({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="muted">{description}</p></div><div className="heading-actions">{actions}</div></div>;
}

export function ReminderCard({ reminder }: { reminder: Reminder }) {
  const { data, acknowledge } = useDemo();
  const [error, setError] = useState('');
  const placement = data.cases.find(candidate => candidate.id === reminder.caseId)!;
  const worker = data.workers.find(candidate => candidate.id === placement.workerId)!;
  return <article className={`reminder-card reminder-${reminder.severity} ${reminder.acknowledged ? 'is-acknowledged' : ''}`}>
    <div className="reminder-copy"><div className="reminder-title"><h3>{reminder.title}</h3><Badge severity={reminder.severity}>{reminder.severity}</Badge>{reminder.acknowledged && <Badge><Check size={12} /> Seen</Badge>}</div><Link className="person-link" to={`/cases/${placement.id}`}>{worker.name} <span>· #{String(placement.number).padStart(3, '0')} · {placement.employerType === 'company' ? 'Company' : 'Individual'}</span></Link><p>{reminder.detail}</p><small>Next: {reminder.action}</small>{error && <p role="alert" className="error-text">{error}</p>}</div>
    <div className="reminder-actions"><Button variant="ghost" size="sm" asChild><Link to={`/cases/${placement.id}`}>Open case <ArrowUpRight size={15} /></Link></Button>{!reminder.acknowledged && <Button variant="outline" size="sm" onClick={() => { try { acknowledge(reminder); } catch (failure) { setError((failure as Error).message); } }}>Acknowledge</Button>}</div>
  </article>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="empty-state"><Check size={28} /><h3>{title}</h3><p>{description}</p></div>;
}
