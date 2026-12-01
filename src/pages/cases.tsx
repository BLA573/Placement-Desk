import { useMemo, useState } from 'react';
import { Download, Plus, Search, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { DateTime } from 'luxon';
import { useDemo } from '../store';
import { saveCase } from '../domain/actions';
import { currentBooking, label, LMS_STATUSES, type PlacementCase } from '../domain/model';
import { deriveCase, formatDate } from '../domain/rules';
import { exportCases } from '../domain/export';
import { initialWorkList, selectWorkList, type WorkListContext, type WorkListRow, type WorkListState } from '../lib/work-list';
import { nextActionLinks, placementNumber } from '../lib/placement';
import { Badge, EmptyState } from '../components/shared';
import { Button } from '../components/ui/button';

const detailedPageSize = 12;

export function CasesPage() {
  const { data, now, reminders, commit } = useDemo();
  const { workList, setWorkList } = useOutletContext<WorkListContext>();
  const [sorting, setSorting] = useState<SortingState>([{ id: 'number', desc: false }]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [error, setError] = useState('');
  const rows = useMemo(() => selectWorkList(data, reminders, workList), [data, reminders, workList]);
  const destinations = Array.from(new Set(data.cases.map(placement => placement.destination).filter(Boolean))).sort();
  const pageCount = Math.max(1, Math.ceil(rows.length / detailedPageSize));
  const pageIndex = Math.min(workList.page, pageCount - 1);
  const updateList = (patch: Partial<WorkListState>) => setWorkList(current => ({ ...current, page: 0, ...patch }));
  const hasAdvancedFilters = [workList.destination, workList.employer, workList.status, workList.urgency].some(value => value !== 'all');
  const hasFilters = hasAdvancedFilters || workList.attentionOnly || workList.search.trim() !== '';
  const countLabel = `${rows.length} ${rows.length === 1 ? 'placement' : 'placements'}${rows.length === data.cases.length ? '' : ` of ${data.cases.length}`}`;
  const resultCount = <span className="work-list-count" aria-hidden="true" title={countLabel}>{rows.length}</span>;

  const changeStatus = (caseId: string, lmsStatus: PlacementCase['lmsStatus']) => {
    try {
      commit(current => {
        const placement = current.cases.find(candidate => candidate.id === caseId);
        if (!placement) throw new Error('This placement no longer exists.');
        return saveCase(current, current.workers.find(worker => worker.id === placement.workerId)!, { ...placement, lmsStatus });
      });
      setError('');
    } catch (failure) { setError((failure as Error).message); }
  };

  const columns: ColumnDef<WorkListRow>[] = [
    { id: 'number', accessorFn: row => row.placement.number, header: 'Placement', cell: ({ row }) => <span className="case-number">{placementNumber(row.original.placement)}</span> },
    { id: 'name', accessorFn: row => row.worker.name, header: 'Worker', cell: ({ row }) => <Link className="table-person" to={`/cases/${row.original.placement.id}`}><span><strong>{row.original.worker.name}</strong><small>{row.original.worker.passport || 'Passport not recorded'} · {label(row.original.placement.employerType)}</small></span></Link> },
    { id: 'lmsId', accessorFn: row => row.placement.lmsId, header: 'LMS ID', cell: ({ row }) => <span className="mono">{row.original.placement.lmsId || '—'}</span> },
    { id: 'recruiter', accessorFn: row => row.worker.recruiter, header: 'Recruiter' },
    { id: 'selectedDate', accessorFn: row => row.placement.selectedDate, header: 'Selection date', cell: ({ row }) => <div className="stacked-cell"><span>{formatDate(row.original.placement.selectedDate)}</span><small>{deriveCase(row.original.placement, now).selectedAge ?? '—'} days since selection</small></div> },
    { id: 'visaDate', accessorFn: row => row.placement.visaDate, header: 'Visa issue date', cell: ({ row }) => <div className="stacked-cell"><span>{formatDate(row.original.placement.visaDate)}</span><small>{deriveCase(row.original.placement, now).visaAge ?? '—'} days since issue</small></div> },
    { id: 'visaExpiry', accessorFn: row => row.placement.visaExpiry || '9999', header: 'Visa expiry', cell: ({ row }) => { const derived = deriveCase(row.original.placement, now); return <div className="stacked-cell"><Badge severity={derived.visaSeverity}>{derived.visaText}</Badge><small>{formatDate(row.original.placement.visaExpiry)}</small></div>; } },
    { id: 'lmsStatus', accessorFn: row => row.placement.lmsStatus, header: 'LMS status', cell: ({ row }) => <select className="status-select" aria-label={`LMS status for ${row.original.worker.name}`} value={row.original.placement.lmsStatus} onChange={event => changeStatus(row.original.placement.id, event.target.value as PlacementCase['lmsStatus'])}>{LMS_STATUSES.map(value => <option key={value}>{value}</option>)}</select> },
    { id: 'destination', accessorFn: row => row.placement.destination, header: 'Destination', cell: ({ row }) => <span className="destination-code">{row.original.placement.destination || '—'}</span> },
    { id: 'departure', accessorFn: row => { const booking = currentBooking(row.placement); return booking?.departureAt || booking?.departureDate || '9999'; }, header: 'Departure', cell: ({ row }) => { const derived = deriveCase(row.original.placement, now); return <div className="stacked-cell"><span>{derived.booking ? formatDate(derived.booking.departureAt || derived.booking.departureDate, derived.booking.zone) : 'No ticket'}</span><small>{derived.flightText}</small></div>; } },
    { id: 'lifecycle', accessorFn: row => row.placement.lifecycle, header: 'Placement status', cell: ({ row }) => <Badge className={row.original.placement.lifecycle === 'completed' ? 'badge-success' : ''}>{label(row.original.placement.lifecycle)}</Badge> },
  ];
  const table = useReactTable({
    data: rows, columns, getRowId: row => row.placement.id,
    state: { sorting: workList.detailed ? sorting : [], pagination: { pageSize: detailedPageSize, pageIndex } },
    onSortingChange: updater => { setSorting(updater); updateList({}); },
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  });
  const download = () => {
    const placements = table.getSortedRowModel().rows.map(row => row.original.placement);
    const url = URL.createObjectURL(new Blob([exportCases(data, placements, now)], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `fictional-placement-demo-${DateTime.fromISO(now).toISODate()}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return <>
    <header className="work-list-heading">
      <h1>Work list</h1>
      <Button size="sm" asChild><Link to="/cases/new"><Plus size={16} /> Add placement</Link></Button>
    </header>
    <section className="panel work-list" aria-label="Placements">
      <div className="work-list-tools">
        <div className="search-field work-list-search"><Search size={17} aria-hidden="true" /><input aria-label="Search placements" placeholder="Search by worker name" value={workList.search} onChange={event => updateList({ search: event.target.value })} /></div>
        <div className="work-list-views" role="group" aria-label="Placement filters">
          <Button variant="outline" size="sm" aria-pressed={!workList.attentionOnly} onClick={() => updateList({ attentionOnly: false })}>All placements{!workList.attentionOnly && resultCount}</Button>
          <Button variant="outline" size="sm" aria-pressed={workList.attentionOnly} onClick={() => updateList({ attentionOnly: true })}>Needs attention{workList.attentionOnly && resultCount}</Button>
          <Button variant="outline" size="sm" aria-expanded={optionsOpen} aria-controls="work-list-advanced" data-filtered={hasAdvancedFilters} onClick={() => setOptionsOpen(open => !open)}>More options{hasAdvancedFilters && <span className="sr-only"> · Filters applied</span>}</Button>
        </div>
        <p className="sr-only" role="status">{countLabel}</p>
        <div className="work-list-advanced" id="work-list-advanced" hidden={!optionsOpen}>
          <select aria-label="Destination filter" value={workList.destination} onChange={event => updateList({ destination: event.target.value })}><option value="all">All destinations</option>{destinations.map(value => <option key={value}>{value}</option>)}</select>
          <select aria-label="Employer filter" value={workList.employer} onChange={event => updateList({ employer: event.target.value })}><option value="all">All employers</option><option value="individual">Individual</option><option value="company">Company</option></select>
          <select aria-label="LMS filter" value={workList.status} onChange={event => updateList({ status: event.target.value })}><option value="all">All LMS statuses</option>{LMS_STATUSES.map(value => <option key={value}>{value}</option>)}</select>
          <select aria-label="Urgency filter" value={workList.urgency} onChange={event => updateList({ urgency: event.target.value })}><option value="all">Any urgency</option><option value="critical">Critical</option><option value="warning">Warning</option><option value="info">Information</option><option value="none">No reminders</option></select>
          <Button variant="outline" size="sm" aria-pressed={workList.detailed} onClick={() => updateList({ detailed: !workList.detailed })}>Detailed table</Button>
          <Button variant="outline" size="sm" onClick={download}><Download size={15} /> Export CSV</Button>
        </div>
      </div>
      {error && <p className="global-error" role="alert">{error}</p>}
      {!rows.length ? (
        !data.cases.length ? <EmptyState title="No placements yet" description="Add a placement to get started."><Button asChild><Link to="/cases/new">Add placement</Link></Button></EmptyState> :
          <EmptyState title={workList.attentionOnly && !hasAdvancedFilters && !workList.search.trim() ? 'Nothing flagged' : 'No matching placements'} description="Show all placements or try another search.">
            {hasFilters && <Button variant="outline" onClick={() => updateList({ ...initialWorkList, detailed: workList.detailed })}>Clear search and filters</Button>}
          </EmptyState>
      ) : workList.detailed ? (
        <div className="table-scroll" tabIndex={0} aria-label="Scrollable placements table">
          <table>
            <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => {
              const sorted = header.column.getIsSorted();
              return <th key={header.id} scope="col" aria-sort={sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}><button onClick={header.column.getToggleSortingHandler()}>{flexRender(header.column.columnDef.header, header.getContext())}<ArrowUpDown size={11} /></button></th>;
            })}</tr>)}</thead>
            <tbody>{table.getRowModel().rows.map(row => <tr key={row.id} className={row.original.reminder ? `row-${row.original.reminder.severity}` : ''}>{row.getVisibleCells().map(cell => <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="work-list-labels" aria-hidden="true"><span>Worker</span><span>Priority</span><span>Next step</span><span>Reason</span><span>Due date</span><span>Flight</span><span>Actions</span></div>
          <ul className="work-list-rows" role="list" aria-label="Placement results">{rows.map(row => <WorkRow key={row.placement.id} row={row} now={now} />)}</ul>
        </>
      )}
      {workList.detailed && pageCount > 1 && <div className="pagination">
        <span>Page {pageIndex + 1} of {pageCount}</span>
        <div><Button variant="outline" size="sm" disabled={pageIndex === 0} onClick={() => updateList({ page: pageIndex - 1 })}><ChevronLeft size={15} /> Previous</Button><Button variant="outline" size="sm" disabled={pageIndex + 1 >= pageCount} onClick={() => updateList({ page: pageIndex + 1 })}>Next <ChevronRight size={15} /></Button></div>
      </div>}
    </section>
  </>;
}

function WorkRow({ row: { placement, worker, reminder }, now }: { row: WorkListRow; now: string }) {
  const profile = `/cases/${placement.id}`;
  const due = reminder?.deadline;
  const derived = deriveCase(placement, now);
  const action = reminder && nextActionLinks(placement, reminder, derived.departurePassed)[0];
  return <li className="work-row">
    <Link className="work-worker" to={profile}><strong title={worker.name}>{worker.name}</strong>{' '}<small className="case-number">{placementNumber(placement)}</small></Link>
    <div className="work-action">
      <span className="work-priority">{reminder && <Badge severity={reminder.severity}>{label(reminder.severity)}</Badge>}</span>
      <span className="work-task" title={reminder?.action}>{reminder?.action ?? (placement.lifecycle === 'active' ? 'Nothing flagged' : label(placement.lifecycle))}</span>
      <span className="work-reason" title={reminder?.title}>{reminder?.title}</span>
    </div>
    <div className="work-timing">
      {due ? <div className="work-due"><span className="work-timing-label">Due date: </span><time dateTime={due}>{formatDate(due, reminder?.category === 'flight' ? derived.booking?.zone : undefined)}</time></div> : <div className="work-due work-no-timing">—</div>}
      {derived.flightSummary ? <div className="work-flight" title={derived.flightText}><span className="work-timing-label">Flight: </span>{derived.flightSummary}</div> : <div className="work-flight work-no-timing">—</div>}
    </div>
    <div className="work-row-actions">
      <Button size="sm" asChild><Link to={action?.to ?? `${profile}/edit`} aria-label={action ? `Process ${worker.name}: ${action.label}` : `Edit ${worker.name}'s placement`} title={action?.label}>{action ? 'Process' : 'Edit'}</Link></Button>
      <Button variant="outline" size="sm" asChild><Link to={profile} aria-label={`View ${worker.name}'s placement`}>View</Link></Button>
    </div>
  </li>;
}
