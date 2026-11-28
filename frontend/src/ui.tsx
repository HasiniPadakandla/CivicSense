import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Construction,
  Droplets,
  Lightbulb,
  MapPin,
  Trash2,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  type Category,
  type Issue,
  type Severity,
  ApiError,
  getBlob,
} from './api'

export const categoryMeta = {
  'Road Damage': {
    Icon: Construction,
    color: '#ef775d',
    tint: '#fdf0ec',
    short: 'Road damage',
  },
  'Garbage Accumulation': {
    Icon: Trash2,
    color: '#9366e8',
    tint: '#f1eafd',
    short: 'Waste',
  },
  'Streetlight Failure': {
    Icon: Lightbulb,
    color: '#e6a538',
    tint: '#fff5dd',
    short: 'Streetlights',
  },
  'Water Leakage': {
    Icon: Droplets,
    color: '#418ceb',
    tint: '#e8f3ff',
    short: 'Water leaks',
  },
  'Other Infrastructure Issue': {
    Icon: CircleHelp,
    color: '#0d9488',
    tint: '#e5f6f2',
    short: 'Infrastructure',
  },
}
export function CategoryIcon({ category }: { category: Category }) {
  const { Icon, color, tint } = categoryMeta[category]
  return (
    <span className="category-icon" style={{ color, background: tint }}>
      <Icon size={18} />
    </span>
  )
}
export function SeverityPill({ severity }: { severity: Severity }) {
  return (
    <span className={'pill severity-' + severity.toLowerCase()}>
      <i />
      {severity}
    </span>
  )
}
export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={
        'pill ' +
        (status === 'Resolved' || status === 'Verified by Reviewer'
          ? 'good'
          : 'neutral')
      }
    >
      <i />
      {status}
    </span>
  )
}
export function Heading({
  kicker,
  title,
  children,
  action,
}: {
  kicker?: string
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="page-heading">
      <div>
        {kicker && <div className="eyebrow">{kicker}</div>}
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {action}
    </div>
  )
}
export function NoticeBox({
  children,
  error = false,
}: {
  children: ReactNode
  error?: boolean
}) {
  return (
    <div
      className={'notice ' + (error ? 'error' : '')}
      role={error ? 'alert' : 'status'}
    >
      {error ? <AlertTriangle size={18} /> : <Activity size={18} />}
      <span>{children}</span>
    </div>
  )
}
export function Failure({ error }: { error: unknown }) {
  return (
    <NoticeBox error>
      {error instanceof Error ? error.message : 'Something went wrong.'}
    </NoticeBox>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <span className="category-icon">
        <CheckCircle2 size={20} />
      </span>
      <p>{children}</p>
    </div>
  )
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <span />
      Loading neighborhood data…
    </div>
  )
}
export function IssueRow({
  issue,
  to,
  onClick,
}: {
  issue: Issue
  to?: string
  onClick?: () => void
}) {
  const children = (
    <>
      <CategoryIcon category={issue.category} />
      <span className="item-text">
        <strong>{issue.title}</strong>
        <small>
          <MapPin size={12} />
          {issue.landmark || 'Pinned location'} · {issue.report_count}{' '}
          {issue.report_count === 1 ? 'report' : 'reports'}
        </small>
      </span>
      <SeverityPill severity={issue.severity} />
      <ChevronRight className="row-chevron" size={16} />
    </>
  )
  return to ? (
    <Link className="issue-row" to={to}>
      {children}
    </Link>
  ) : (
    <button className="issue-row" type="button" onClick={onClick}>
      {children}
    </button>
  )
}
export function Score({
  value,
  label = 'Modeled score',
}: {
  value: number
  label?: string
}) {
  return (
    <div
      className="score-ring"
      style={{
        background: 'conic-gradient(#20b9a5 ' + value + '%, #e4f2f1 0)',
      }}
    >
      <div>
        <strong>{value}</strong>
        <small>{label}</small>
      </div>
    </div>
  )
}
export function Metric({
  label,
  value,
  detail,
  icon,
}: {
  label: string
  value: ReactNode
  detail?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="card metric">
      <div className="metric-top">
        <span>{label}</span>
        {icon && <span className="category-icon">{icon}</span>}
      </div>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  )
}
export function Photo({ path, label }: { path: string | null; label: string }) {
  const sample =
    path === 'seed-before.jpg'
      ? '/samples/pothole.jpg'
      : path === 'seed-after.jpg'
        ? '/samples/repair.jpg'
        : null
  const evidence = useQuery({
    queryKey: ['evidence-photo', path],
    enabled: !!path && !sample,
    queryFn: ({ signal }) => getBlob(path!, signal),
    staleTime: 300_000,
    retry: (attempt, error) =>
      attempt < 3 && (!(error instanceof ApiError) || error.status >= 500),
    retryDelay: (attempt) => 250 * (attempt + 1),
  })
  const [preview, setPreview] = useState<{ blob: Blob; url: string }>()
  useEffect(() => {
    if (!evidence.data) return
    const url = URL.createObjectURL(evidence.data)
    setPreview({ blob: evidence.data, url })
    return () => URL.revokeObjectURL(url)
  }, [evidence.data])
  const source =
    sample || (preview?.blob === evidence.data ? preview?.url : undefined)
  return (
    <figure className="photo">
      <figcaption>{label}</figcaption>
      {source ? (
        <img src={source} alt={label} />
      ) : (
        <div className="no-photo">
          {!path ? (
            'No photo available'
          ) : evidence.isError ? (
            <button
              className="btn secondary small"
              onClick={() => void evidence.refetch()}
            >
              Retry loading photo
            </button>
          ) : (
            'Loading photo…'
          )}
        </div>
      )}
    </figure>
  )
}

export function TextLink({
  to,
  children,
}: {
  to: string
  children: ReactNode
}) {
  return (
    <Link className="text-link" to={to}>
      {children}
      <ArrowUpRight size={15} />
    </Link>
  )
}
