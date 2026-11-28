import { Fragment, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  Activity,
  Bell,
  Building2,
  ChartNoAxesCombined,
  ClipboardList,
  FlaskConical,
  House,
  Layers3,
  LogOut,
  Map,
  MapPin,
  Menu,
  Plus,
  ShieldCheck,
  UserRound,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import {
  type Account,
  type Config,
  type Neighborhood,
  type Notice,
  ApiError,
  api,
  setToken,
  token,
} from './api'
import { Portal } from './context'
import { Home } from './Dashboard'
import { Login, MyReports, Notifications, Profile } from './Account'
import { IssueBrowser, IssueDetail } from './Issues'
import NeighborhoodSetup from './NeighborhoodSetup'
import ReportPage from './Report'
import { Planner, Simulator } from './Simulation'
import { Empty, Failure, Loading } from './ui'
import './style.css'

const HealthPage = lazy(() =>
  import('./Insights').then((module) => ({ default: module.HealthPage })),
)
const MunicipalOverview = lazy(() =>
  import('./Insights').then((module) => ({
    default: module.MunicipalOverview,
  })),
)

const citizenNav = [
  { to: '/', label: 'Home', Icon: House },
  { to: '/report', label: 'Report an Issue', Icon: Plus },
  { to: '/map', label: 'Neighborhood Map', Icon: Map },
  { to: '/issues', label: 'Community Issues', Icon: Users },
  { to: '/reports', label: 'My Reports', Icon: ClipboardList },
  { to: '/simulator', label: 'What-If Simulator', Icon: FlaskConical },
  { to: '/notifications', label: 'Notifications', Icon: Bell },
  { to: '/profile', label: 'Profile', Icon: UserRound },
]
const municipalNav = [
  { to: '/municipal', label: 'Overview', Icon: House },
  { to: '/municipal/issues', label: 'Issue Management', Icon: ClipboardList },
  { to: '/municipal/planner', label: 'Priority Planner', Icon: Wrench },
  { to: '/municipal/health', label: 'Neighborhood Health', Icon: Activity },
  {
    to: '/municipal/simulation',
    label: 'Simulation Center',
    Icon: FlaskConical,
  },
  {
    to: '/municipal/verification',
    label: 'Resolution Verification',
    Icon: ShieldCheck,
  },
  { to: '/municipal/analytics', label: 'Analytics', Icon: ChartNoAxesCombined },
  { to: '/profile', label: 'Profile', Icon: UserRound },
]
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) =>
        count < 1 && (!(error instanceof ApiError) || error.status >= 500),
      staleTime: 20000,
    },
  },
})

function App() {
  const qc = useQueryClient()
  const location = useLocation()
  const [account, setAccount] = useState<Account | null>(null)
  const [ready, setReady] = useState(false)
  const [sessionError, setSessionError] = useState<unknown>()
  const [selected, setSelected] = useState(
    () => localStorage.getItem('civic-neighborhood') || '',
  )
  const [menuOpen, setMenuOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [dark, setDark] = useState(
    () => localStorage.getItem('civic-theme') === 'dark',
  )
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('civic-theme', dark ? 'dark' : 'light')
  }, [dark])
  const config = useQuery({
    queryKey: ['config'],
    queryFn: () => api<Config>('/config'),
  })
  const neighborhoodKey = ['neighborhoods', account?.id]
  const hoods = useQuery({
    queryKey: neighborhoodKey,
    queryFn: () => api<Neighborhood[]>('/neighborhoods'),
    enabled: !!account,
  })
  const notices = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<Notice[]>('/notifications'),
    enabled: !!account,
  })
  const neighborhood =
    hoods.data?.find((h) => h.id === selected) ||
    hoods.data?.find((h) => h.id === 'nava-nagar') ||
    hoods.data?.[0] || null
  const municipal =
    location.pathname.startsWith('/municipal') ||
    (location.pathname === '/profile' && account?.role === 'reviewer')
  useEffect(() => {
    setMenuOpen(false)
    window.scrollTo(0, 0)
  }, [location.pathname])
  useEffect(() => {
    if (!config.data) return
    let mounted = true
    async function initialize() {
      try {
        if (
          config.data?.demo &&
          !token &&
          !['/login', '/register', '/about', '/how-it-works'].includes(
            location.pathname,
          )
        ) {
          const demo = await api<{ token: string; profile: Account }>(
            '/auth/demo?role=citizen',
            { method: 'POST' },
          )
          if (mounted) {
            setToken(demo.token)
            setAccount(demo.profile)
          }
          return
        }
        if (token) {
          const a = await api<Account>('/profile')
          if (mounted) setAccount(a)
        }
      } catch (e) {
        if (mounted) {
          if (e instanceof ApiError && e.status === 401) setToken('')
          else setSessionError(e)
        }
      } finally {
        if (mounted) setReady(true)
      }
    }
    void initialize()
    return () => {
      mounted = false
    }
  }, [config.data?.demo])
  async function logout() {
    sessionStorage.removeItem('civic-citizen-token')
    setToken('')
    setAccount(null)
    setSelected('')
    localStorage.removeItem('civic-neighborhood')
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'config' })
  }
  function chooseNeighborhood(id: string) {
    setSelected(id)
    localStorage.setItem('civic-neighborhood', id)
  }
  async function selectCreatedNeighborhood(created: Neighborhood) {
    await qc.cancelQueries({ queryKey: neighborhoodKey, exact: true })
    qc.setQueryData<Neighborhood[]>(neighborhoodKey, (previous = []) =>
      [...previous.filter((hood) => hood.id !== created.id), created]
        .sort((a, b) => a.name.localeCompare(b.name)),
    )
    chooseNeighborhood(created.id)
    void qc.invalidateQueries({ queryKey: neighborhoodKey, exact: true })
  }
  async function demoReviewer() {
    try {
      const demo = await api<{ token: string; profile: Account }>(
        '/auth/demo?role=reviewer',
        { method: 'POST' },
      )
      await qc.cancelQueries()
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'config' })
      if (account?.role === 'citizen')
        sessionStorage.setItem('civic-citizen-token', token)
      setToken(demo.token)
      setAccount(demo.profile)
      setSessionError(undefined)
    } catch (e) {
      setSessionError(e)
    }
  }
  async function returnToCitizen() {
    const citizenToken = sessionStorage.getItem('civic-citizen-token')
    if (!config.data?.demo || !citizenToken) return
    const reviewerToken = token
    try {
      await qc.cancelQueries()
      setToken(citizenToken)
      const citizen = await api<Account>('/profile')
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'config' })
      setAccount(citizen)
      setSessionError(undefined)
      sessionStorage.removeItem('civic-citizen-token')
    } catch (error) {
      setToken(reviewerToken)
      setSessionError(error)
    }
  }
  if (config.error)
    return (
      <div className="startup">
        <Failure error={config.error} />
        <button className="btn primary" onClick={() => void config.refetch()}>
          Retry connection
        </button>
      </div>
    )
  if (!config.data || !ready)
    return (
      <div className="startup">
        <Loading />
      </div>
    )
  const currentConfig = config.data
  const unread = notices.data?.filter((n) => !n.read_at).length || 0
  const allowed = (component: ReactNode, role = false, requiresHood = true) =>
    !account ? (
      <Navigate to="/login" replace />
    ) : role && account.role !== 'reviewer' ? (
      <Navigate to="/workspace" replace />
    ) : requiresHood && !neighborhood ? (
      hoods.error ? (
        <Failure error={hoods.error} />
      ) : hoods.isPending ? (
        <Loading />
      ) : (
        <Empty>No neighborhood has been configured.</Empty>
      )
    ) : (
      <Fragment key={requiresHood ? neighborhood?.id : undefined}>
        {component}
      </Fragment>
    )
  return (
    <Portal.Provider
      value={{
        account,
        config: currentConfig,
        neighborhood,
        neighborhoods: hoods.data || [],
        choose: chooseNeighborhood,
        refresh: async () => {
          await qc.invalidateQueries({
            predicate: (q) =>
              !['config', 'evidence-photo'].includes(String(q.queryKey[0])),
          })
        },
        logout,
      }}
    >
      {menuOpen && (
        <button
          className="mobile-backdrop"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        className={
          'sidebar ' +
          (menuOpen ? 'sidebar-open ' : '') +
          (collapsed ? 'sidebar-collapsed' : '')
        }
      >
        <Link className="brand" to={municipal ? '/municipal' : '/'}>
          <span className="brand-icon">
            <Layers3 size={23} />
          </span>
          <span>
            CivicSense <b>AI</b>
            <small>CIVIC INTELLIGENCE</small>
          </span>
        </Link>
        <div className="workspace">
          <span className="workspace-icon">
            <MapPin size={17} />
          </span>
          <div>
            <div className="workspace-heading">
              <label htmlFor="neighborhood">NEIGHBORHOOD</label>
              {account && (
                <Link to="/neighborhoods/new" aria-label="Add a neighborhood">
                  Add
                </Link>
              )}
            </div>
            <select
              id="neighborhood"
              aria-label="Select neighborhood"
              value={neighborhood?.id || ''}
              onChange={(e) => chooseNeighborhood(e.target.value)}
            >
              {!neighborhood && (
                <option value="">No neighborhood selected</option>
              )}
              {hoods.data?.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="nav-label">
          {municipal ? 'MUNICIPAL DEMO' : 'CITIZEN PORTAL'}
        </div>
        <nav
          className="side-nav"
          aria-label={municipal ? 'Municipal' : 'Citizen'}
        >
          {(municipal ? municipalNav : citizenNav).map(
            ({ to, label, Icon }) => (
              <NavLink key={to} to={to} end={to === '/' || to === '/municipal'}>
                <Icon size={18} />
                <span>{label}</span>
                {to === '/notifications' && unread > 0 && (
                  <b className="unread">{unread}</b>
                )}
              </NavLink>
            ),
          )}
        </nav>
        <div className="sidebar-bottom">
          <Link
            className="workspace-link"
            to={municipal ? '/' : '/workspace'}
            onClick={municipal ? () => void returnToCitizen() : undefined}
          >
            {municipal ? <Users size={17} /> : <Building2 size={17} />}{' '}
            {municipal ? 'Citizen portal' : 'Municipal workspace'}
          </Link>
          <div className="user-card">
            <span className="avatar">
              {(account?.display_name || 'Guest').slice(0, 2).toUpperCase()}
            </span>
            <span>
              <strong>{account?.display_name || 'Guest'}</strong>
              <small>
                {municipal
                  ? 'Simulated reviewer'
                  : currentConfig.demo
                    ? 'Competition demo'
                    : 'Community workspace'}
              </small>
            </span>
            {account ? (
              <Link
                to="/login"
                aria-label="Sign out"
                title="Sign out"
                onClick={() => void logout()}
              >
                <LogOut size={17} />
              </Link>
            ) : (
              <Link to="/login">Sign in</Link>
            )}
          </div>
        </div>
      </aside>
      <div className={'main-shell ' + (collapsed ? 'shell-expanded' : '')}>
        <header className="topbar">
          <div>
            <button
              className="menu-toggle"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
            <button
              className="icon-btn desktop-menu"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(!collapsed)}
            >
              <Menu size={19} />
            </button>
            <span className="top-title">
              {municipal ? 'Municipal workspace' : 'Neighborhood dashboard'}
            </span>
          </div>
          <div className="top-actions">
            <button
              className="btn secondary small theme-toggle"
              onClick={() => setDark(!dark)}
            >
              {dark ? 'Light mode' : 'Dark mode'}
            </button>
            {currentConfig.demo && (
              <span className="demo-badge">
                <i /> Demo mode
              </span>
            )}
            <Link
              aria-label="Notifications"
              to="/notifications"
              className="icon-btn"
            >
              <Bell size={19} />
              {unread > 0 && <i />}
            </Link>
          </div>
        </header>
        <main className="page" id="main-content">
          {sessionError !== undefined && <Failure error={sessionError} />}
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Home key={neighborhood?.id} />} />
              <Route
                path="/neighborhoods/new"
                element={allowed(
                  <NeighborhoodSetup onCreated={selectCreatedNeighborhood} />,
                  false,
                  false,
                )}
              />
              <Route path="/login" element={<Login onLogin={setAccount} />} />
              <Route
                path="/register"
                element={<Login onLogin={setAccount} registration />}
              />
              <Route
                path="/about"
                element={
                  <div className="card pad">
                    <h1>About CivicSense AI</h1>
                    <p>
                      Sense the problems. Simulate the solutions. Transform
                      communities.
                    </p>
                    <p>
                      CivicSense brings together citizen reports, local maps and
                      transparent repair planning. Nava Nagar is fictional.
                    </p>
                    <Link className="btn primary" to="/login">
                      Get started
                    </Link>
                  </div>
                }
              />
              <Route
                path="/how-it-works"
                element={
                  <div className="card pad">
                    <h1>How CivicSense works</h1>
                    <p>
                      Upload civic evidence, confirm the category and location,
                      and review possible duplicate reports. Compare
                      hypothetical repairs in the simulator. A reviewer records
                      real resolution decisions after examining the evidence.
                    </p>
                    <Link className="btn primary" to="/map">
                      Explore the map
                    </Link>
                  </div>
                }
              />

              <Route
                path="/report"
                element={allowed(<ReportPage key={neighborhood?.id} />)}
              />
              <Route
                path="/map"
                element={allowed(<IssueBrowser key="map" map />)}
              />
              <Route
                path="/issues"
                element={allowed(<IssueBrowser key="issues" />)}
              />
              <Route
                path="/issues/:id"
                element={allowed(
                  <IssueDetail key={location.pathname} />,
                  false,
                  false,
                )}
              />
              <Route
                path="/reports"
                element={allowed(<MyReports />, false, false)}
              />
              <Route path="/health" element={allowed(<HealthPage />)} />
              <Route path="/simulator" element={allowed(<Simulator />)} />
              <Route
                path="/notifications"
                element={allowed(<Notifications />, false, false)}
              />
              <Route
                path="/profile"
                element={allowed(
                  <Profile onUpdate={setAccount} />,
                  false,
                  false,
                )}
              />
              <Route
                path="/workspace"
                element={
                  !account ? (
                    <Navigate to="/login" replace />
                  ) : account.role === 'reviewer' ? (
                    <Navigate to="/municipal" replace />
                  ) : (
                    <div className="card pad auth-card">
                      <h1>Municipal workspace</h1>
                      <p>
                        A simulated operations workspace for handling issues,
                        prioritizing work and reviewing repairs.
                      </p>
                      {currentConfig.reviewer_demo ? (
                        <button className="btn primary" onClick={demoReviewer}>
                          <Building2 size={17} /> Enter simulated reviewer
                          workspace
                        </button>
                      ) : (
                        <p>
                          This workspace requires a server-assigned reviewer
                          account.
                        </p>
                      )}
                    </div>
                  )
                }
              />
              <Route
                path="/municipal"
                element={allowed(<MunicipalOverview />, true)}
              />
              <Route
                path="/municipal/issues"
                element={allowed(
                  <IssueBrowser key="municipal" municipal />,
                  true,
                )}
              />
              <Route
                path="/municipal/issues/:id"
                element={allowed(
                  <IssueDetail key={location.pathname} municipal />,
                  true,
                  false,
                )}
              />
              <Route
                path="/municipal/health"
                element={allowed(<HealthPage />, true)}
              />
              <Route
                path="/municipal/planner"
                element={allowed(<Planner />, true)}
              />
              <Route
                path="/municipal/simulation"
                element={allowed(<Simulator municipal />, true)}
              />
              <Route
                path="/municipal/verification"
                element={allowed(
                  <IssueBrowser key="verification" municipal verification />,
                  true,
                )}
              />
              <Route
                path="/municipal/verification/:id"
                element={allowed(
                  <IssueDetail
                    key={location.pathname}
                    municipal
                    verification
                  />,
                  true,
                  false,
                )}
              />
              <Route
                path="/municipal/analytics"
                element={allowed(<MunicipalOverview analytics />, true)}
              />
              <Route
                path="*"
                element={
                  <div className="card pad">
                    <h1>Page unavailable</h1>
                    <Link className="btn primary" to="/">
                      Back to dashboard
                    </Link>
                  </div>
                }
              />
            </Routes>
          </Suspense>
        </main>
      </div>
    </Portal.Provider>
  )
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </BrowserRouter>,
)
