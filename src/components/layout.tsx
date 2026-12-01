import { Bell, List, RotateCcw } from 'lucide-react';
import { DateTime } from 'luxon';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { OPERATING_ZONE } from '../domain/model';
import { initialWorkList, type WorkListContext } from '../lib/work-list';
import { useDemo } from '../store';

export function Layout() {
  const { data, now, advance, realTime, reset, message } = useDemo();
  const { pathname, search, hash } = useLocation();
  const [error, setError] = useState('');
  const [workList, setWorkList] = useState(initialWorkList);
  const simulated = data.clock.mode === 'simulated';
  const displayed = DateTime.fromISO(now).setZone(OPERATING_ZONE);
  const isList = pathname === '/' || pathname === '/cases';
  const page = pathname.endsWith('/edit') ? `${pathname}${search}` : pathname;
  const previousPage = useRef(page);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    if (target) {
      target.scrollIntoView();
      target.focus({ preventScroll: true });
    } else if (previousPage.current !== page) {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    }
    previousPage.current = page;
  }, [hash, page]);

  const safe = (action: () => void) => {
    try { action(); setError(''); } catch (failure) { setError((failure as Error).message); }
  };
  const navigation = <>
    <Link to="/" className={isList || pathname.startsWith('/cases/') ? 'active' : undefined} aria-current={isList ? 'page' : undefined}><List size={18} /> Work list</Link>
    <NavLink to="/reminders"><Bell size={18} /> Reminders</NavLink>
  </>;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="sidebar">
        <Link className="brand" to="/">
          <div className="brand-mark">P</div>
          <div>Placement Desk<small>Recruitment operations</small></div>
        </Link>
        <nav aria-label="Main navigation">{navigation}</nav>
      </aside>
      <div className="main-shell">
        <header className="demo-strip">
          <div className="demo-context">
            <Link to="/" className="mobile-brand">Placement Desk</Link>
            <strong className="demo-label">Fictional data only</strong>
            {simulated && <span className="simulated-label">Simulated time · {displayed.toFormat('dd LLL, HH:mm')} EAT</span>}
          </div>
          <details className="demo-tools" key={page}>
            <summary>Demo tools</summary>
            <div className="demo-tools-panel">
              <p>Saved in this browser. No background notifications.</p>
              <p>Untouched examples refresh daily in real time.</p>
              <p>{displayed.toFormat('dd LLL yyyy, HH:mm')} EAT</p>
              <div className="demo-controls">
                <button onClick={() => safe(() => advance(1))}>+1 hour</button>
                <button onClick={() => safe(() => advance(24))}>+1 day</button>
                {simulated && <button onClick={() => safe(realTime)}>Real time</button>}
                <button aria-label="Reset fictional data" onClick={() => safe(reset)}><RotateCcw size={12} /> Reset</button>
              </div>
            </div>
          </details>
        </header>
        {error && <div className="global-error" role="alert">{error}</div>}
        <main id="main-content" ref={main} tabIndex={-1} className={`main-content${isList ? ' main-content-work-list' : ''}`}><Outlet context={{ workList, setWorkList } satisfies WorkListContext} /></main>
        <footer className="footer"><span>Placement Desk · Fictional demo</span><span>LMS status is recorded manually</span></footer>
      </div>
      <nav className="mobile-nav" aria-label="Main navigation">{navigation}</nav>
      {message && <div className="toast" role="status"><span className="online-dot" />{message}</div>}
    </div>
  );
}
