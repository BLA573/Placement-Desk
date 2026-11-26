import { useMemo, useState } from 'react';
import { Download, Plus, Search, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { DateTime } from 'luxon';
import { useDemo } from '../store';
import { saveCase } from '../domain/actions';
import { LMS_STATUSES, severityRank, type PlacementCase } from '../domain/model';
import { deriveCase, formatDate } from '../domain/rules';
import { exportCases } from '../domain/export';
import { Badge, EmptyState, PageHeading } from '../components/shared';
import { Button } from '../components/ui/button';

export function CasesPage() {
  const { data, now, reminders, commit } = useDemo();
  const [search, setSearch] = useState('');
  const [destination, setDestination] = useState('all');
  const [employer, setEmployer] = useState('all');
  const [status, setStatus] = useState('all');
  const [urgency, setUrgency] = useState('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'number', desc: false }]);
  const [error, setError] = useState('');
  const filtered = useMemo(() => data.cases.filter(placement => {
    const worker = data.workers.find(candidate => candidate.id === placement.workerId)!;
    const match = `${worker.name} ${worker.passport} ${placement.lmsId} ${placement.number}`.toLowerCase().includes(search.toLowerCase());
    const caseReminders = reminders.filter(reminder => reminder.caseId === placement.id);
    return match && (destination === 'all' || placement.destination === destination) && (employer === 'all' || placement.employerType === employer) && (status === 'all' || placement.lmsStatus === status) && (urgency === 'all' || (urgency === 'none' ? !caseReminders.length : caseReminders.some(reminder => reminder.severity === urgency)));
  }), [data, search, destination, employer, status, urgency, reminders]);
  const workerFor = (placement: PlacementCase) => data.workers.find(candidate => candidate.id === placement.workerId)!;
  const columns: ColumnDef<PlacementCase>[] = [
    { accessorKey: 'number', header: 'No', cell: ({ row }) => <span className="case-number">#{String(row.original.number).padStart(3, '0')}</span> },
    { id: 'name', accessorFn: placement => workerFor(placement).name, header: 'Worker', cell: ({ row }) => <Link className="table-person" to={`/cases/${row.original.id}`}><span className="person-avatar">{workerFor(row.original).name.split(' ').slice(1, 2)[0]?.slice(0, 2).toUpperCase() || 'DO'}</span><span><strong>{workerFor(row.original).name}</strong><small>{workerFor(row.original).passport || 'Passport not recorded'} · {row.original.employerType}</small></span></Link> },
    { accessorKey: 'lmsId', header: 'L-ID', cell: ({ row }) => <span className="mono">{row.original.lmsId || '—'}</span> },
    { id: 'recruiter', accessorFn: placement => workerFor(placement).recruiter, header: 'R-NAME' },
    { accessorKey: 'selectedDate', header: 'Selected / CP', cell: ({ row }) => <div className="stacked-cell"><span>{formatDate(row.original.selectedDate)}</span><small>{deriveCase(row.original, now).selectedAge ?? '—'} days since selection</small></div> },
    { accessorKey: 'visaDate', header: 'Visa date / P', cell: ({ row }) => <div className="stacked-cell"><span>{formatDate(row.original.visaDate)}</span><small>{deriveCase(row.original, now).visaAge ?? '—'} days since visa</small></div> },
    { id: 'visaExpiry', accessorFn: placement => placement.visaExpiry || '9999', header: 'Visa deadline', cell: ({ row }) => { const derived = deriveCase(row.original, now); return <div className="stacked-cell"><Badge severity={derived.visaSeverity}>{derived.visaText}</Badge><small>{formatDate(row.original.visaExpiry)}</small></div>; } },
    { accessorKey: 'lmsStatus', header: 'LMS / LMIS', cell: ({ row }) => <select className="status-select" aria-label={`LMS status for ${workerFor(row.original).name}`} value={row.original.lmsStatus} onChange={event => { try { commit(current => saveCase(current, current.workers.find(worker => worker.id === row.original.workerId)!, { ...current.cases.find(placement => placement.id === row.original.id)!, lmsStatus: event.target.value as PlacementCase['lmsStatus'] })); setError(''); } catch (failure) { setError((failure as Error).message); } }}>{LMS_STATUSES.map(value => <option key={value}>{value}</option>)}</select> },
    { accessorKey: 'destination', header: 'To', cell: ({ row }) => <span className="destination-code">{row.original.destination || '—'}</span> },
    { id: 'departure', accessorFn: placement => { const booking = deriveCase(placement, now).booking; return booking?.departureAt || booking?.departureDate || '9999'; }, header: 'Ticket / departure', cell: ({ row }) => { const derived = deriveCase(row.original, now); return <div className="stacked-cell"><span>{derived.booking ? formatDate(derived.booking.departureAt || derived.booking.departureDate, derived.booking.zone) : 'No ticket'}</span><small>{derived.booking?.zone || '—'}</small><Badge severity={derived.flightSeverity}>{derived.flightText}</Badge></div>; } },
    { accessorKey: 'lifecycle', header: 'Case', cell: ({ row }) => <Badge className={row.original.lifecycle === 'completed' ? 'badge-success' : ''}>{row.original.lifecycle}</Badge> },
  ];
  const table = useReactTable({ data: filtered, columns, state: { sorting }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 12 } }, autoResetPageIndex: true });
  const download = () => {
    const blob = new Blob([exportCases(data, table.getSortedRowModel().rows.map(row => row.original), now)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `fictional-placement-demo-${DateTime.fromISO(now).toISODate()}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };
  return <><PageHeading eyebrow="Placement register" title="Cases" description="Search placement records, check deadlines and record LMS updates" actions={<><Button variant="outline" onClick={download}><Download size={16} /> Export CSV</Button><Button asChild><Link to="/cases/new"><Plus size={16} /> New case</Link></Button></>} /><section className="panel"><div className="filter-bar cases-filters"><div className="search-field"><Search size={17} /><input aria-label="Search cases" placeholder="Name, passport or case ID" value={search} onChange={event => setSearch(event.target.value)} /></div><select aria-label="Destination filter" value={destination} onChange={event => setDestination(event.target.value)}><option value="all">All destinations</option>{Array.from(new Set(data.cases.map(placement => placement.destination).filter(Boolean))).sort().map(value => <option key={value}>{value}</option>)}</select><select aria-label="Employer filter" value={employer} onChange={event => setEmployer(event.target.value)}><option value="all">All employers</option><option value="individual">Individual</option><option value="company">Company</option></select><select aria-label="LMS filter" value={status} onChange={event => setStatus(event.target.value)}><option value="all">All LMS statuses</option>{LMS_STATUSES.map(value => <option key={value}>{value}</option>)}</select><select aria-label="Urgency filter" value={urgency} onChange={event => setUrgency(event.target.value)}><option value="all">All urgency</option><option value="critical">Critical</option><option value="warning">Warning</option><option value="info">Information</option><option value="none">No reminders</option></select></div>{error && <p className="global-error" role="alert">{error}</p>}<div className="table-toolbar"><span><strong>{filtered.length}</strong> placements {filtered.length !== data.cases.length && `of ${data.cases.length}`}</span><span>Deadlines from recorded dates</span></div>{filtered.length ? <div className="table-scroll" tabIndex={0} aria-label="Scrollable cases table"><table><thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => <th key={header.id}><button onClick={header.column.getToggleSortingHandler()}>{flexRender(header.column.columnDef.header, header.getContext())}<ArrowUpDown size={11} /></button></th>)}</tr>)}</thead><tbody>{table.getRowModel().rows.map(row => { const highest = reminders.filter(reminder => reminder.caseId === row.original.id).sort((first, second) => severityRank[second.severity] - severityRank[first.severity])[0]; return <tr key={row.id} className={highest ? `row-${highest.severity}` : ''}>{row.getVisibleCells().map(cell => <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>; })}</tbody></table></div> : <EmptyState title="No cases found" description="Try a different search or filter, or add a fictional placement." />}<div className="pagination"><span>Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span><div><Button variant="outline" size="sm" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}><ChevronLeft size={15} /> Previous</Button><Button variant="outline" size="sm" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>Next <ChevronRight size={15} /></Button></div></div></section><p className="footnote">LMS labels are recorded manually; their order is not assumed. Selection age and visa age do not determine expiry.</p></>;
}
