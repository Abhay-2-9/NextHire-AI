import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/lato/latin-400.css';
import '@fontsource/lato/latin-700.css';
import '@fontsource/lato/latin-900.css';
import '@fontsource-variable/montserrat';
import {
  Search,
  Info,
  Bell,
  ChevronDown,
  Menu,
  Plus,
  X,
  House,
  BriefcaseBusiness,
  ChartColumnIncreasing,
  Target,
  Settings,
} from 'lucide-react';
import { request, useAccount, Credentials } from './account';
import { pages, emptyJob } from './model';
import Landing from './Landing';
import { Dashboard, Jobs, Upcoming, JobEditor } from './Dashboard';
import './account.css';
import './style.css';
import './workspace.css';
import './responsive.css';

const Tools = React.lazy(() => import('./Tools'));

class ToolBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <div className="tools stack">
          <p role="alert">This tool could not open. Check your connection and reload the page.</p>
          <button className="button" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      );
    return this.props.children;
  }
}

const route = (hash = location.hash) => {
  const key = hash.slice(1).split('?')[0];
  return Object.hasOwn(pages, key) ? key : 'home';
};
const go = (page) => {
  location.hash = page;
};
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('nh:' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem('nh:' + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      aria-labelledby="modal-title"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-body">
        <header>
          <h2 id="modal-title">{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
function Sidebar({ home, visit, close }) {
  const items = home
    ? ['jobs', 'resume', 'practice', 'plan', 'mentor']
    : ['dashboard', 'jobs', 'resume', 'practice', 'gaps', 'plan', 'mentor', 'email'];
  return (
    <aside className="rail">
      <button className="mobile close" aria-label="Close menu" onClick={close}>
        <X />
      </button>
      <a href="#home" className="brand" onClick={close}>
        <img src="/mark.svg" alt="" />
        NextHire AI
      </a>
      <button className="rainbow" onClick={() => visit('practice')}>
        Try Interview
      </button>
      <small>APPLY &amp; PREPARE</small>
      <nav aria-label="Main">
        {items.map((key) => (
          <a
            key={key}
            onClick={close}
            href={'#' + key}
            aria-current={route() === key ? 'page' : undefined}
            className={key === 'practice' ? 'separate' : ''}
          >
            {pages[key]}
            {key === 'mentor' && <b aria-hidden="true">AI</b>}
          </a>
        ))}
      </nav>
      {!home && (
        <a href="#settings" className="settings" onClick={close}>
          Settings
        </a>
      )}
    </aside>
  );
}
function Finder({ jobs, visit, edit }) {
  const [q, set] = useState(''),
    [open, show] = useState(false);
  const input = useRef();
  const match = (str) => str.toLowerCase().includes(q.toLowerCase().trim());
  const results = [
    ...Object.entries(pages).map(([p, label]) => ({ label, select: () => visit(p) })),
    ...jobs.map((j) => ({ label: j.company + ' · ' + j.role, select: () => edit(j) })),
  ]
    .filter((item) => match(item.label))
    .slice(0, 8);
  function select(r) {
    if (!r) return;
    set('');
    show(false);
    input.current.blur();
    r.select();
  }
  useEffect(() => {
    function key(e) {
      if (
        e.key === '/' &&
        !document.querySelector('dialog[open]') &&
        !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
      ) {
        e.preventDefault();
        input.current.focus();
        show(true);
      }
    }
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  return (
    <div
      className="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          show(false);
          set('');
          e.target.blur();
        }
      }}
    >
      <label htmlFor="workspace-search" className="search-icon">
        <Search strokeWidth={3} aria-hidden="true" />
      </label>
      <span className="search-label" aria-hidden="true">
        Search
      </span>
      <input
        id="workspace-search"
        type="search"
        aria-label="Search tools and jobs"
        ref={input}
        value={q}
        placeholder="Search NextHire..."
        onFocus={() => show(true)}
        onClick={() => show(true)}
        onChange={(e) => {
          set(e.target.value);
          show(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') select(results[0]);
        }}
      />
      <button
        aria-label="Search tips"
        onClick={() => {
          show(true);
          input.current.focus();
        }}
      >
        <Info />
      </button>
      {open && (
        <div className="results">
          <small>Search tools and jobs · Press / to focus</small>
          {results.map((r, i) => (
            <button key={i} onClick={() => select(r)}>
              {r.label}
            </button>
          ))}
          {!results.length && <p>No matching tools or jobs.</p>}
        </div>
      )}
    </div>
  );
}
const tabs = [
  ['dashboard', 'Overview', House],
  ['jobs', 'Applications', BriefcaseBusiness],
  ['history', 'Practice history', ChartColumnIncreasing],
  ['readiness', 'Career readiness', Target],
];
function App({ clerk, preview }) {
  const [hash, setHash] = useState(location.hash);
  const page = route(hash);
  const [practiceId, resetPractice] = useState(0);
  function modal(key) {
    if (clerk && ['signup', 'login', 'other'].includes(key)) {
      setDialog('');
      clerk.open(key).then((result) => {
        if (result === 'password') setDialog('login');
      });
      return;
    }
    setDialog(key);
  }
  const [dialog, setDialog] = useState(''),
    [job, setJob] = useState(null);
  const [logoutError, setLogoutError] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [system, setSystem] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setSystem(preference.matches);
    preference.addEventListener('change', onChange);
    return () => preference.removeEventListener('change', onChange);
  }, []);

  const { data, email, update, loading, saving, issue, enter, logout, retry, resetDemo } =
    useAccount(clerk);
  const id = email || 'demo';
  const [reduced, reduce] = useState(() => read('motion', false));
  const home = page === 'home',
    close = () => modal('');
  const motion = { reduced, system, toggle: () => reduce(!reduced) };
  function visit(p) {
    close();
    go(p);
  }
  function practiceFor(role) {
    if (role) update({ role });
    resetPractice((n) => n + 1);
    visit('practice');
  }
  useEffect(() => {
    const active = document.querySelector('.tabs a[aria-current]');
    if (!active) return;
    // Keep the current tab visible after session restore, font loads and rotation.
    const tabs = active.parentElement;
    const observer = new ResizeObserver(() => {
      const tab = active.getBoundingClientRect();
      const bar = tabs.getBoundingClientRect();
      if (tab.left < bar.left) tabs.scrollLeft += tab.left - bar.left;
      else if (tab.right > bar.right) tabs.scrollLeft += tab.right - bar.right;
    });
    observer.observe(tabs);
    observer.observe(active);
    return () => observer.disconnect();
  }, [page, loading, id]);
  useEffect(() => {
    if (dialog !== 'menu') return;
    const desktop = matchMedia('(min-width: 981px)');
    const dismiss = () => {
      if (desktop.matches) setDialog('');
    };
    desktop.addEventListener('change', dismiss);
    return () => desktop.removeEventListener('change', dismiss);
  }, [dialog]);
  function edit(j) {
    setJob(j);
    modal('job');
  }
  function login(session) {
    enter(session);
    visit(home ? 'dashboard' : page);
  }
  async function exit() {
    if (leaving) return;
    setLeaving(true);
    setLogoutError(false);
    try {
      if (!email || (await logout())) visit('home');
    } catch {
      setLogoutError(true);
      modal('profile');
    } finally {
      setLeaving(false);
    }
  }
  useEffect(() => {
    function change() {
      if (data.demo && route() === 'home') resetDemo();
      setHash(location.hash);
      close();
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, [data.demo, resetDemo]);
  useEffect(() => {
    document.title = (pages[page] || 'Prepare for your next interview') + ' · NextHire AI';
    document.querySelector('main')?.focus({ preventScroll: true });
  }, [hash, id, practiceId]);
  useEffect(() => {
    save('motion', reduced);
  }, [reduced]);
  if (loading)
    return (
      <div className="loading" role="status">
        Opening NextHire AI…
      </div>
    );
  const nav = { home, visit, close };
  if (clerk?.userId && !email)
    return (
      <div className="loading">
        <div className="stack">
          <p role="alert">{issue || 'Unable to load your workspace.'}</p>
          <button className="button" onClick={retry}>
            Retry
          </button>
          <button className="link" onClick={clerk.logout}>
            Sign out
          </button>
        </div>
      </div>
    );
  const tools = {
    hosted: !!clerk,
    saving,
    issue,
    page,
    practiceFor,
    data,
    update,
    visit,
    motion,
    modal,
    edit,
  };
  const titles = {
    signup: 'Sign Up',
    login: 'Log In',
    profile: data.demo ? 'Demo workspace' : 'Your workspace',
    events: 'Upcoming',
    job: job?.id ? 'Application details' : 'Add job',
    menu: 'Navigation',
  };
  return (
    <div className={'app ' + (home ? 'public ' : 'signed ') + (reduced ? 'reduced' : '')}>
      <a
        href="#main"
        className="skip"
        onClick={(e) => {
          e.preventDefault();
          document.querySelector('main').focus();
        }}
      >
        Skip navigation
      </a>
      <Sidebar {...nav} />
      <div className="body">
        <header className="bar">
          <button aria-label="Open navigation" className="mobile" onClick={() => modal('menu')}>
            <Menu />
          </button>
          <a className="mobile mobile-logo" href="#home" aria-label="NextHire AI home">
            <img alt="" src="/mark.svg" />
          </a>
          <Finder jobs={home ? [] : data.jobs} visit={visit} edit={edit} />
          {home ? (
            email ? (
              <button className="button green" onClick={() => visit('dashboard')}>
                My dashboard
              </button>
            ) : (
              <>
                <button className="button green" onClick={() => modal('signup')}>
                  Sign Up
                </button>
                <button className="button" onClick={() => modal('login')}>
                  Log In
                </button>
              </>
            )
          ) : (
            <>
              <button className="button green" onClick={() => edit(emptyJob())}>
                <Plus />
                Add job
              </button>
              <button aria-label="Upcoming reminders" onClick={() => modal('events')}>
                <Bell />
              </button>
              <button
                className="account"
                aria-label={data.demo ? 'Demo workspace' : 'Your workspace'}
                onClick={() => modal('profile')}
              >
                <b>{data.name[0].toUpperCase()}</b>
                <span>{data.name}</span>
                <ChevronDown />
              </button>
            </>
          )}
        </header>
        {!home && (
          <nav className="tabs" aria-label="Workspace">
            {tabs.map(([p, label, Icon]) => (
              <a href={'#' + p} key={p} aria-current={p === page ? 'page' : undefined}>
                <Icon />
                {label}
              </a>
            ))}
          </nav>
        )}
        {preview && !home && (
          <div className="notice" role="note">
            <strong>Test preview</strong> · Use fictional resumes and job details. Leave personal
            information out of AI requests.
          </div>
        )}
        {clerk?.error && !email && (
          <div className="notice" role="alert">
            {clerk.error}
          </div>
        )}
        {issue && (
          <div className="notice" role="alert">
            {issue} <button onClick={retry}>Retry</button>{' '}
            <button onClick={() => location.reload()}>Reload</button>
          </div>
        )}
        {saving && (
          <div className="sync" role="status">
            Saving…
          </div>
        )}
        {!home && data.demo && (
          <div className="notice demo-notice">
            <strong>Demo Mode</strong>
            <span>Edits reset on refresh, on sign-in or when you return home.</span>
            <button onClick={() => modal('login')}>Log in</button>
          </div>
        )}
        <main key={hash + id + (page === 'practice' ? practiceId : '')} id="main" tabIndex="-1">
          {home ? (
            <Landing signedIn={!!email} />
          ) : page === 'dashboard' ? (
            <Dashboard {...tools} />
          ) : page === 'jobs' ? (
            <Jobs {...tools} />
          ) : (
            <ToolBoundary>
              <React.Suspense
                fallback={
                  <p className="tools" role="status">
                    Opening {pages[page]}…
                  </p>
                }
              >
                <Tools {...tools} />
              </React.Suspense>
            </ToolBoundary>
          )}
        </main>
      </div>
      {dialog && (
        <Modal key={dialog} title={titles[dialog]} close={close}>
          {dialog === 'menu' && <Sidebar {...nav} />}
          {dialog === 'events' && <Upcoming jobs={data.jobs} edit={edit} />}
          {dialog === 'job' && <JobEditor job={job} {...tools} close={close} />}
          {dialog === 'login' && clerk && <clerk.Login modal={modal} />}
          {!clerk && (dialog === 'signup' || dialog === 'login') && (
            <Credentials
              signup={dialog === 'signup'}
              modal={modal}
              onSuccess={login}
              preview={() => visit('dashboard')}
            />
          )}
          {dialog === 'profile' && (
            <div className="stack">
              <p>
                {data.demo
                  ? 'You’re using sample data. Log in before adding work you want to keep.'
                  : data.name + ' · ' + email}
              </p>
              <button className="button" onClick={() => visit('settings')}>
                <Settings />
                Settings
              </button>
              {!email && (
                <button className="button green" onClick={() => modal('login')}>
                  Log in
                </button>
              )}
              {email && logoutError && (
                <p className="error" role="alert">
                  Sign-out could not be confirmed. Check your connection and try logging out again.
                </p>
              )}
              <button className="link" disabled={saving || leaving} onClick={exit}>
                {leaving ? 'Signing out…' : email ? 'Log out' : 'Back to home'}
              </button>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById('root'));
async function boot() {
  try {
    const config = await request('config');
    if (config.mode === 'hosted') {
      const { default: Hosted } = await import('./Hosted');
      root.render(
        <Hosted publishableKey={config.publishableKey} App={App} preview={config.preview} />,
      );
    } else if (config.mode === 'local') root.render(<App />);
    else throw Error();
  } catch {
    root.render(
      <div className="loading">
        <div>
          <p role="alert">NextHire could not connect to its server.</p>
          <button className="button" onClick={boot}>
            Retry
          </button>
        </div>
      </div>,
    );
  }
}
boot();
