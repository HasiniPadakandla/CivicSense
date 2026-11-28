import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  Camera,
  Check,
  Filter,
  Heart,
  MapPin,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  api,
  categories,
  date,
  patch,
  post,
  severities,
  statuses,
  upload,
  type Category,
  type Detail,
  type Evidence,
  type History,
  type Issue,
  type Severity,
  type Status,
} from './api'
import { usePortal } from './context'
import { centerFor, useNeighborhoodData } from './Dashboard'
import NeighborhoodMap from './Map'
import {
  CategoryIcon,
  Empty,
  Failure,
  Heading,
  IssueRow,
  Loading,
  NoticeBox,
  Photo,
  SeverityPill,
  StatusPill,
} from './ui'

export function IssueBrowser({
  map = false,
  municipal = false,
  verification = false,
}: {
  map?: boolean
  municipal?: boolean
  verification?: boolean
}) {
  const { neighborhood } = usePortal()
  const { issues, zones, health, hotspots } = useNeighborhoodData()
  const [showHotspots, setShowHotspots] = useState(true)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [severity, setSeverity] = useState('')
  const [status, setStatus] = useState('')
  const [selection, setSelection] = useState<string>()
  const filtered = (issues.data || []).filter(
    (i) =>
      (!verification || i.status !== 'Resolved' || i.id === 'demo-04') &&
      (!category || i.category === category) &&
      (!severity || i.severity === severity) &&
      (!status ||
        i.status === status ||
        (status === 'Open' && i.status !== 'Resolved')) &&
      (!search ||
        [
          i.title,
          i.landmark,
          zones.data?.find((z) => z.id === i.zone_id)?.name,
          neighborhood?.name,
        ].some((v) => v?.toLowerCase().includes(search.trim().toLowerCase()))),
  )
  const selected = filtered.find((i) => i.id === selection)
  const detail = useQuery({
    queryKey: ['issue', selected?.id],
    queryFn: () => api<Detail>('/issues/' + selected?.id),
    enabled: !!selected,
  })
  const path = (i: Issue) =>
    (verification
      ? '/municipal/verification/'
      : municipal
        ? '/municipal/issues/'
        : '/issues/') + i.id
  return (
    <>
      <Heading
        kicker={municipal ? 'SIMULATED MUNICIPAL WORKSPACE' : 'CITIZEN PORTAL'}
        title={
          verification
            ? 'Resolution verification'
            : municipal
              ? 'Issue management'
              : map
                ? 'Neighborhood map'
                : 'Community issues'
        }
      >
        {verification
          ? 'Choose an issue to compare photographs and record a human review.'
          : 'Search by area or issue, then narrow the results by category, severity and status.'}
      </Heading>
      <section className="card filters" aria-label="Issue filters">
        <label className="search">
          <Search size={16} />
          <input
            aria-label="Search by area or issue"
            placeholder="Search by area or issue"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          <span className="sr-only">Category</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Severity</span>
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            <option value="">All severities</option>
            {severities.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option>Open</option>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button
          className="btn secondary small"
          onClick={() => {
            setSearch('')
            setCategory('')
            setSeverity('')
            setStatus('')
            setSelection(undefined)
          }}
        >
          <Filter size={15} /> Clear filters
        </button>
      </section>
      {map && (
        <section className="card pad">
          <label className="check">
            <input
              type="checkbox"
              checked={showHotspots}
              onChange={(e) => setShowHotspots(e.target.checked)}
            />{' '}
            Show neighborhood hotspots
          </label>
          <p>
            DBSCAN groups nearby distinct unresolved issues. Filtered views show
            only clusters whose member issues are visible.
          </p>
          {hotspots.error && <Failure error={hotspots.error} />}
        </section>
      )}
      {issues.error ? (
        <Failure error={issues.error} />
      ) : issues.isPending ? (
        <Loading />
      ) : (
        <div className={map ? 'issue-map-grid' : ''}>
          {map && (
            <section className="card map-card">
              <div className="card-head">
                <div>
                  <h2>{neighborhood?.name}</h2>
                  <p>Zone labels include their modeled health scores.</p>
                </div>
              </div>
              <NeighborhoodMap
                key={neighborhood?.id}
                schematic={neighborhood?.id === 'nava-nagar'}
                center={centerFor(neighborhood?.boundary)}
                zones={zones.data}
                health={health.data?.zones}
                issues={filtered}
                hotspots={
                  showHotspots
                    ? hotspots.data?.filter(
                        (h) =>
                          (!category || h.category === category) &&
                          h.issue_ids.every((id) =>
                            filtered.some((i) => i.id === id),
                          ),
                      )
                    : []
                }
                onSelect={(i) => setSelection(i.id)}
              />
              {selected && (
                <div className="map-detail">
                  <CategoryIcon category={selected.category} />
                  <div>
                    <h3>{selected.title}</h3>
                    <p>
                      {selected.landmark} · {selected.status}
                    </p>
                  </div>
                  <Link className="btn secondary small" to={path(selected)}>
                    Open issue
                  </Link>
                  {detail.data?.photos[0] && (
                    <div className="map-photos">
                      <Photo
                        path={detail.data.photos[0]}
                        label="Reported evidence"
                      />
                      {detail.data.evidence[0] && (
                        <Photo
                          path={detail.data.evidence[0].after_image_path}
                          label="Repair evidence"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
          <section className="card">
            <div className="card-head">
              <div>
                <h2>
                  {filtered.length} {filtered.length === 1 ? 'issue' : 'issues'}
                </h2>
                <p>{map ? 'Visible on this map' : 'Matching your filters'}</p>
              </div>
            </div>
            <div className="rows">
              {filtered.map((i) => (
                <IssueRow
                  key={i.id}
                  issue={i}
                  to={map ? undefined : path(i)}
                  onClick={() => setSelection(i.id)}
                />
              ))}
              {!filtered.length && (
                <Empty>No issues match these filters.</Empty>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}

const transitions: Record<Status, Status[]> = {
  Reported: ['Under Review', 'Confirmed'],
  'Under Review': ['Confirmed', 'Reported'],
  Confirmed: ['Assigned', 'In Progress'],
  Assigned: ['In Progress', 'Confirmed'],
  'In Progress': ['Awaiting Verification', 'Assigned'],
  'Awaiting Verification': ['In Progress'],
  Resolved: ['Reopened'],
  Reopened: ['Under Review', 'In Progress'],
}

function RepairSwipe({ before, after }: { before: string; after: string }) {
  const [position, setPosition] = useState(50)
  return (
    <details>
      <summary>Compare with slider</summary>
      <div className="comparison-swipe">
        <div className="swipe-layer">
          <Photo path={after} label="After · slider" />
        </div>
        <div
          className="swipe-layer"
          style={{ clipPath: 'inset(0 ' + (100 - position) + '% 0 0)' }}
        >
          <Photo path={before} label="Before · slider" />
        </div>
        <label>
          Before to after
          <input
            type="range"
            min="0"
            max="100"
            value={position}
            onChange={(e) => setPosition(Number(e.target.value))}
          />
        </label>
      </div>
    </details>
  )
}

export function IssueDetail({
  municipal = false,
  verification = false,
}: {
  municipal?: boolean
  verification?: boolean
}) {
  const cache = useQueryClient()
  const { id } = useParams()
  const { refresh } = usePortal()
  const location = useLocation()
  const nav = useNavigate()
  const query = useQuery({
    queryKey: ['issue', id],
    queryFn: () => api<Detail>('/issues/' + id),
    enabled: !!id,
  })
  const history = useQuery({
    queryKey: ['history', id],
    queryFn: () => api<History[]>('/issues/' + id + '/history'),
    enabled: !!id,
  })
  const [error, setError] = useState<unknown>()
  const [notice, setNotice] = useState<string>(location.state?.notice || '')
  const [busy, setBusy] = useState(false)
  const [update, setUpdate] = useState<{
    status: Status
    category: Category
    severity: Severity
  }>()
  const [reason, setReason] = useState('')
  const [reviewReason, setReviewReason] = useState('')
  const [photo, setPhoto] = useState<File>()
  async function action(task: () => Promise<void>) {
    setBusy(true)
    setError(undefined)
    setNotice('')
    try {
      await task()
      await refresh()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  if (query.error) return <Failure error={query.error} />
  if (!query.data) return <Loading />
  const issue = query.data
  const track = (follow: boolean) =>
    action(async () => {
      if (follow && issue.following)
        await api('/issues/' + id + '/follow', { method: 'DELETE' })
      else await post('/issues/' + id + (follow ? '/follow' : '/support'), {})
    })
  return (
    <>
      <Heading
        kicker={
          municipal
            ? 'SIMULATED MUNICIPAL WORKSPACE'
            : issue.synthetic
              ? 'SYNTHETIC DEMO ISSUE'
              : 'COMMUNITY ISSUE'
        }
        title={issue.title}
        action={
          <Link
            className="btn secondary"
            to={
              verification
                ? '/municipal/verification'
                : municipal
                  ? '/municipal/issues'
                  : '/issues'
            }
          >
            Back to issues
          </Link>
        }
      >
        {issue.landmark || 'Pinned location'} · {issue.category}
      </Heading>
      {error !== undefined && <Failure error={error} />}
      {notice && <NoticeBox>{notice}</NoticeBox>}
      <div className="dashboard-grid">
        <section className="card pad">
          <div className="detail-pills">
            <SeverityPill severity={issue.severity} />
            <StatusPill status={issue.status} />
          </div>
          <h2>Reported issue</h2>
          <p>{issue.description}</p>
          <dl className="definitions">
            <div>
              <dt>Reports</dt>
              <dd>{issue.report_count}</dd>
            </div>
            <div>
              <dt>Independent reporters</dt>
              <dd>{issue.independent_reports}</dd>
            </div>
            <div>
              <dt>Community supports</dt>
              <dd>{issue.support_count}</dd>
            </div>
            <div>
              <dt>Reported on</dt>
              <dd>{date(issue.created_at)}</dd>
            </div>
          </dl>
          {!municipal && (
            <div className="actions">
              <button
                className="btn primary"
                disabled={busy || issue.supported}
                onClick={() => track(false)}
              >
                <Heart size={16} />
                {issue.supported ? 'Supported' : 'Support issue'}
              </button>
              <button
                className="btn secondary"
                disabled={busy}
                onClick={() => track(true)}
              >
                <Bell size={16} />
                {issue.following ? 'Unfollow updates' : 'Follow updates'}
              </button>
              <Link
                className="btn secondary"
                to="/report"
                state={{ related: issue }}
              >
                <Camera size={16} /> Add a report with evidence
              </Link>
            </div>
          )}
          {municipal && !verification && (
            <div className="actions">
              <Link
                className="btn secondary"
                to={'/municipal/verification/' + id}
              >
                <ShieldCheck size={16} /> Open verification
              </Link>
            </div>
          )}
        </section>
        <section className="card pad">
          <h2>
            <MapPin size={19} /> Issue location
          </h2>
          <NeighborhoodMap
            center={[issue.latitude, issue.longitude]}
            compact
            schematic={issue.neighborhood_id === 'nava-nagar'}
            point={[issue.latitude, issue.longitude]}
          />
        </section>
      </div>
      {!municipal && issue.status === 'Resolved' && (
        <section className="card pad">
          <h2>Reopen with new evidence</h2>
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              const body = new FormData(e.currentTarget)
              void action(async () => {
                await api('/issues/' + id + '/reopen', { method: 'POST', body })
                setNotice('Issue reopened and evidence recorded.')
              })
            }}
          >
            <label>
              Why is this issue still active?
              <input name="reason" minLength={3} maxLength={500} required />
            </label>
            <label>
              New evidence photo
              <input
                name="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                required
              />
            </label>
            <button className="btn primary" disabled={busy}>
              Reopen issue
            </button>
          </form>
        </section>
      )}
      {municipal && !verification && (
        <section className="card pad">
          <h2>Update issue</h2>
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              void action(async () => {
                await patch('/issues/' + id, {
                  status: update?.status || issue.status,
                  category: update?.category || issue.category,
                  severity: update?.severity || issue.severity,
                  reason,
                })
                setUpdate(undefined)
                setReason('')
                setNotice('Issue changes recorded.')
              })
            }}
          >
            <label>
              Status
              <select
                value={update?.status || issue.status}
                onChange={(e) =>
                  setUpdate({
                    status: e.target.value as Status,
                    category: update?.category || issue.category,
                    severity: update?.severity || issue.severity,
                  })
                }
              >
                {[issue.status, ...transitions[issue.status]].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Category
              <select
                value={update?.category || issue.category}
                onChange={(e) =>
                  setUpdate({
                    status: update?.status || issue.status,
                    category: e.target.value as Category,
                    severity: update?.severity || issue.severity,
                  })
                }
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Severity
              <select
                value={update?.severity || issue.severity}
                onChange={(e) =>
                  setUpdate({
                    status: update?.status || issue.status,
                    category: update?.category || issue.category,
                    severity: e.target.value as Severity,
                  })
                }
              >
                {severities.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Reason
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={3}
                maxLength={2000}
              />
            </label>
            <div className="wide">
              <button className="btn primary" disabled={busy}>
                <Check size={16} /> Record update
              </button>
            </div>
          </form>
        </section>
      )}
      {verification && issue.status !== 'Resolved' && (
        <section className="card pad">
          <h2>Upload after-repair evidence</h2>
          <p>
            Use the same angle and location as the original photo where
            possible.
          </p>
          <label className="standalone-label">
            After-repair photograph
            <input
              aria-label="After-repair photograph"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setPhoto(e.target.files?.[0])}
            />
          </label>
          <div className="actions">
            <button
              className="btn primary"
              disabled={busy || !photo}
              onClick={() =>
                action(async () => {
                  if (!photo) return
                  const evidence = await upload<Evidence>(
                    '/issues/' + id + '/evidence',
                    photo,
                  )
                  cache.setQueryData(['evidence-photo', evidence.after_image_path], photo)
                  setPhoto(undefined)
                  setNotice('Evidence recorded and awaiting human review.')
                })
              }
            >
              <Camera size={16} /> Compare and submit evidence
            </button>
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() =>
                action(async () => {
                  const response = await fetch('/samples/repair.jpg')
                  if (!response.ok)
                    throw new Error('Synthetic repair photo is unavailable.')
                  setPhoto(
                    new File([await response.blob()], 'synthetic-repair.jpg', {
                      type: 'image/jpeg',
                    }),
                  )
                  setNotice('Synthetic repair photograph selected.')
                })
              }
              hidden={!issue.synthetic}
            >
              Use synthetic repair photo
            </button>
          </div>
          {photo && <p className="mini">{photo.name}</p>}
        </section>
      )}
      {issue.evidence.map((item) => (
        <section className="card pad" key={item.id}>
          <div className="card-head inset">
            <div>
              <h2>Repair comparison</h2>
              <p>{date(item.created_at)}</p>
            </div>
            <StatusPill status={item.review_status} />
          </div>
          <div className="photo-grid">
            <Photo path={item.before_image_path} label="Before repair" />
            <Photo path={item.after_image_path} label="After repair" />
          </div>
          {item.before_image_path && (
            <RepairSwipe
              before={item.before_image_path}
              after={item.after_image_path}
            />
          )}
          <p>
            <strong>
              {item.ai_assessment_json.source === 'local'
                ? 'Local image comparison'
                : 'Evidence assessment'}{' '}
              · {item.ai_assessment_json.assessment}
            </strong>
          </p>
          <p>
            {item.ai_assessment_json.visible_changes}{' '}
            {item.ai_assessment_json.uncertainty}
          </p>
          {item.review_reason && (
            <p>Reviewer decision · {item.review_reason}</p>
          )}
          {verification &&
            item.review_status === 'Pending Review' &&
            issue.status === 'Awaiting Verification' && (
              <>
                <label className="standalone-label">
                  Human review reason
                  <textarea
                    value={reviewReason}
                    rows={2}
                    onChange={(e) => setReviewReason(e.target.value)}
                    maxLength={2000}
                  />
                </label>
                <div className="actions">
                  {[true, false].map((resolved) => (
                    <button
                      key={String(resolved)}
                      className={'btn ' + (resolved ? 'primary' : 'secondary')}
                      disabled={
                        busy ||
                        reviewReason.trim().length < 3 ||
                        (resolved && !item.before_image_path)
                      }
                      onClick={() =>
                        action(async () => {
                          await patch(
                            '/issues/' + id + '/evidence/' + item.id,
                            { resolved, reason: reviewReason },
                          )
                          setReviewReason('')
                          setNotice('Human review recorded.')
                        })
                      }
                    >
                      {resolved ? 'Verify repair' : 'Return to in progress'}
                    </button>
                  ))}
                </div>
              </>
            )}
        </section>
      ))}
      {!!issue.photos.length && (
        <section className="card pad">
          <h2>Supporting photographs</h2>
          <div className="photo-grid">
            {issue.photos.map((path, i) => (
              <Photo
                key={path}
                path={path}
                label={'Reported photograph ' + (i + 1)}
              />
            ))}
          </div>
        </section>
      )}
      <section className="card pad">
        <h2>Status history</h2>
        {history.error ? (
          <Failure error={history.error} />
        ) : history.data?.length ? (
          <ol className="timeline">
            {history.data.map((h) => (
              <li key={h.id}>
                <StatusPill status={h.new_status} />
                <small>{date(h.created_at)}</small>
                <p>{h.change_reason}</p>
              </li>
            ))}
          </ol>
        ) : (
          <Empty>No status events to display.</Empty>
        )}
      </section>
      {!municipal && (
        <button className="btn secondary" onClick={() => nav('/map')}>
          View neighborhood map
        </button>
      )}
    </>
  )
}
