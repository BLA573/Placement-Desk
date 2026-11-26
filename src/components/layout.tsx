import { Bell, Clock3, LayoutDashboard, Plus, RotateCcw, Table2 } from 'lucide-react';
import { DateTime } from 'luxon';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { useState } from 'react';
import { OPERATING_ZONE } from '../domain/model';
import { useDemo } from '../store';

export function Layout() {
  const { data, now, reminders, advance, realTime, reset, message } = useDemo();
  const [error, setError] = useState('');
  const safe = (action: () => void) => {
    try { action(); setError(''); } catch (failure) { setError((failure as Error).message); }
  };
  const unseen = reminders.filter(reminder => !reminder.acknowledged).length;
  const displayed = DateTime.fromISO(now).setZone(OPERATING_ZONE);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="sidebar">
        <Link className="brand" to="/">
          <div className="brand-mark">P</div>
          <div>Placement Desk<small>Recruitment operations</small></div>
        </Link>
        <div className="workspace-label">Workspace</div>
        <nav aria-label="Main navigation">
          <NavLink end to="/"><LayoutDashboard size={18} /> Today</NavLink>
          <NavLink to="/cases"><Table2 size={18} /> Cases <span className="nav-count">{data.cases.length}</span></NavLink>
          <NavLink to="/reminders"><Bell size={18} /> Reminders <span className="nav-count">{unseen}</span></NavLink>
        </nav>
        <div className="sidebar-bottom">
          <div className="avatar">DO</div>
          <div><strong>Demo operator</strong><small>Fictional workspace</small></div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="workspace-name">Recruitment operations <span className="topbar-tag">Prototype</span></div>
          <div className="topbar-right">
            <span><Clock3 size={14} /> {displayed.toFormat('dd LLL yyyy')} · EAT</span>
            <Link to="/reminders" aria-label="Open reminder inbox" className="notification-button"><Bell size={18} />{unseen > 0 && <i />}</Link>
          </div>
        </header>
        <div className="demo-strip">
          <div className="demo-context">
            <strong className="demo-label">Demo · Fictional data only</strong>
            <span className="demo-detail">Saved in this browser · no background notifications</span>
          </div>
          <div className="demo-controls">
            <span className={data.clock.mode === 'simulated' ? 'simulated-label' : 'clock-label'}>{data.clock.mode === 'simulated' ? 'Simulated time' : 'Real time'} · {displayed.toFormat('HH:mm')}</span>
            <div className="demo-control-buttons">
              <button onClick={() => safe(() => advance(1))}>+1 hour</button>
              <button onClick={() => safe(() => advance(24))}>+1 day</button>
              {data.clock.mode === 'simulated' && <button onClick={() => safe(realTime)}>Real time</button>}
              <button aria-label="Reset fictional data" onClick={() => safe(reset)}><RotateCcw size={12} /> Reset</button>
            </div>
          </div>
        </div>
        {error && <div className="global-error" role="alert">{error}</div>}
        <main id="main-content" tabIndex={-1} className="main-content"><Outlet /></main>
        <footer className="footer">
          <span>Placement Desk · Promotional prototype</span>
          <span>Manual LMS updates · No real personal data · <Link to="/cases/new">Add a fictional case <Plus size={12} /></Link></span>
        </footer>
      </div>
      <nav className="mobile-nav" aria-label="Main navigation">
        <NavLink end to="/"><LayoutDashboard size={18} /> Today</NavLink>
        <NavLink to="/cases"><Table2 size={18} /> Cases</NavLink>
        <NavLink to="/reminders"><Bell size={18} /> Reminders</NavLink>
      </nav>
      {message && <div className="toast" role="status"><span className="online-dot" />{message}</div>}
    </div>
  );
}
