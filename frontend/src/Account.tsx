import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bell, ClipboardList, LogIn, ShieldCheck } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import {
  api,
  date,
  patch,
  setToken,
  post,
  type Account,
  type Language,
  type MyReport,
  type Notice,
} from './api'
import { usePortal } from './context'
import { Empty, Failure, Heading, Loading, NoticeBox, StatusPill } from './ui'

export function Login({
  onLogin,
  registration = false,
}: {
  onLogin: (a: Account) => void
  registration?: boolean
}) {
  const { config, account } = usePortal()
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  async function auth(kind: 'citizen' | 'reviewer' | 'local') {
    setBusy(true)
    setError(undefined)
    try {
      const session =
        kind === 'local'
          ? await post<{ token: string; profile: Account }>(
              registration ? '/auth/register' : '/auth/login',
              registration ? { name, email, password } : { email, password },
            )
          : await api<{ token: string; profile: Account }>(
              '/auth/demo?role=' + kind,
              { method: 'POST' },
            )
      setToken(session.token)
      onLogin(session.profile)
      nav(session.profile.role === 'reviewer' ? '/municipal' : '/', {
        replace: true,
      })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  if (account)
    return (
      <Navigate to={account.role === 'reviewer' ? '/municipal' : '/'} replace />
    )
  return (
    <>
      <Heading
        kicker="CIVICSENSE AI"
        title={registration ? 'Create a local account' : 'Sign in'}
      >
        Your account and reports are stored on this installation.
      </Heading>
      <section className="card pad auth-card">
        {error !== undefined && <Failure error={error} />}
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault()
            void auth('local')
          }}
        >
          {registration && (
            <label className="wide">
              Display name
              <input
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={100}
                required
              />
            </label>
          )}
          <label className="wide">
            Email
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={254}
              required
            />
          </label>
          <label className="wide">
            Password
            <input
              type="password"
              autoComplete={registration ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={registration ? 10 : 1}
              maxLength={128}
              required
            />
          </label>
          <div className="actions wide">
            <button className="btn primary" disabled={busy}>
              <LogIn size={17} />
              {registration ? 'Create account' : 'Sign in'}
            </button>
            <Link
              className="btn secondary"
              to={registration ? '/login' : '/register'}
            >
              {registration ? 'Back to sign in' : 'Create an account'}
            </Link>
          </div>
        </form>
        {config.demo && !registration && (
          <div className="actions">
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() => void auth('citizen')}
            >
              Enter citizen demo
            </button>
            {config.reviewer_demo && (
              <button
                className="btn secondary"
                disabled={busy}
                onClick={() => void auth('reviewer')}
              >
                <ShieldCheck size={17} /> Enter reviewer demo
              </button>
            )}
          </div>
        )}
      </section>
    </>
  )
}

export function MyReports() {
  const result = useQuery({
    queryKey: ['my-reports'],
    queryFn: () => api<MyReport[]>('/reports/my'),
  })
  return (
    <>
      <Heading
        kicker="CITIZEN PORTAL"
        title="My reports"
        action={
          <Link className="btn primary" to="/report">
            <ClipboardList size={17} /> Report an issue
          </Link>
        }
      >
        Track the evidence you have submitted and its current status.
      </Heading>
      <section className="card pad">
        {result.error ? (
          <Failure error={result.error} />
        ) : result.isPending ? (
          <Loading />
        ) : result.data?.length ? (
          <ul className="record-list">
            {result.data.map((r) => (
              <li key={r.id}>
                <div>
                  <Link to={'/issues/' + r.issue_id}>
                    <strong>{r.title}</strong>
                  </Link>
                  <p>{r.original_description}</p>
                  <small>{date(r.created_at)}</small>
                </div>
                <StatusPill status={r.status} />
              </li>
            ))}
          </ul>
        ) : (
          <Empty>You have no reports yet.</Empty>
        )}
      </section>
    </>
  )
}

export function Notifications() {
  const { refresh } = usePortal()
  const q = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<Notice[]>('/notifications'),
  })
  const [error, setError] = useState<unknown>()
  return (
    <>
      <Heading kicker="CITIZEN PORTAL" title="Notifications">
        Issue updates from the reports and neighborhoods you follow.
      </Heading>
      <section className="card pad">
        {error !== undefined && <Failure error={error} />}
        {q.error ? (
          <Failure error={q.error} />
        ) : q.isPending ? (
          <Loading />
        ) : q.data?.length ? (
          <ul className="record-list">
            {q.data.map((n) => (
              <li key={n.id}>
                <Bell size={17} />
                <div>
                  <Link to={'/issues/' + n.issue_id}>{n.message}</Link>
                  <p>{date(n.created_at)}</p>
                </div>
                {!n.read_at && (
                  <button
                    className="btn secondary small"
                    onClick={async () => {
                      try {
                        await patch('/notifications/' + n.id + '/read', {})
                        await refresh()
                      } catch (e) {
                        setError(e)
                      }
                    }}
                  >
                    Mark read
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No notifications yet.</Empty>
        )}
      </section>
    </>
  )
}

export function Profile({ onUpdate }: { onUpdate: (a: Account) => void }) {
  const { account, logout } = usePortal()
  const [name, setName] = useState(account?.display_name || '')
  const [language, setLanguage] = useState<Language>(
    account?.preferred_language || 'en',
  )
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState<unknown>()
  async function action(task: () => Promise<void>) {
    setBusy(true)
    setError(undefined)
    setNotice('')
    try {
      await task()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Heading kicker="WORKSPACE SETTINGS" title="Profile">
        Manage your civic account and complaint language.
      </Heading>
      {error !== undefined && <Failure error={error} />}{' '}
      {notice && <NoticeBox>{notice}</NoticeBox>}
      <section className="card pad auth-card">
        <h2>Account preferences</h2>
        <StatusPill
          status={
            account?.role === 'reviewer'
              ? 'Simulated municipal reviewer'
              : 'Citizen'
          }
        />
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault()
            void action(async () => {
              onUpdate(
                await patch<Account>('/profile', {
                  display_name: name,
                  preferred_language: language,
                }),
              )
              setNotice('Preferences saved.')
            })
          }}
        >
          <label className="wide">
            Display name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength={2}
              maxLength={100}
              required
            />
          </label>
          <label className="wide">
            Preferred complaint language
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
            >
              <option value="en">English</option>
              <option value="te">Telugu</option>
              <option value="hi">Hindi</option>
            </select>
          </label>
          <div className="actions wide">
            <button className="btn primary" disabled={busy}>
              Save preferences
            </button>
            <button
              type="button"
              className="btn secondary"
              disabled={busy}
              onClick={() => action(logout)}
            >
              Sign out
            </button>
          </div>
        </form>
      </section>
      <section className="card pad auth-card">
        <h2>Delete account</h2>
        <p>
          Your report attachments and account details are removed. Shared issue
          summaries and audit events are retained.
        </p>
        <button
          className="btn danger"
          disabled={busy}
          onClick={() => setConfirm(!confirm)}
        >
          {confirm ? 'Cancel deletion' : 'Delete account'}
        </button>
        {confirm && (
          <button
            className="btn danger"
            disabled={busy}
            onClick={() =>
              action(async () => {
                await api('/profile', { method: 'DELETE' })
                await logout()
              })
            }
          >
            Confirm permanent deletion
          </button>
        )}
      </section>
    </>
  )
}
