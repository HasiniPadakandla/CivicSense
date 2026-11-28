import {
  Activity,
  BadgeCheck,
  Camera,
  Crosshair,
  FlaskConical,
  Layers3,
  MapPin,
  Plus,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  api,
  type HealthData,
  type Hotspot,
  type Issue,
  type Point,
  type Zone,
  type Simulation,
  post,
  money,
} from './api'
import { useHood, usePortal } from './context'
import NeighborhoodMap from './Map'
import {
  categoryMeta,
  Empty,
  Failure,
  IssueRow,
  Loading,
  Metric,
  Photo,
  Score,
  TextLink,
} from './ui'

export const initialCenter: Point = [17.44, 78.38]
export function centerFor(boundary: Point[] | undefined): Point {
  if (!boundary?.length) return initialCenter
  return [
    boundary.reduce((a, b) => a + b[0], 0) / boundary.length,
    boundary.reduce((a, b) => a + b[1], 0) / boundary.length,
  ]
}
export function useNeighborhoodData() {
  const hood = useHood()
  const issues = useQuery({
    queryKey: ['issues', hood],
    queryFn: () => api<Issue[]>('/issues?neighborhood_id=' + hood),
    enabled: !!hood,
  })
  const zones = useQuery({
    queryKey: ['zones', hood],
    queryFn: () => api<Zone[]>('/neighborhoods/' + hood + '/zones'),
    enabled: !!hood,
  })
  const health = useQuery({
    queryKey: ['health', hood],
    queryFn: () => api<HealthData>('/neighborhoods/' + hood + '/health'),
    enabled: !!hood,
  })
  const hotspots = useQuery({
    queryKey: ['hotspots', hood],
    queryFn: () => api<Hotspot[]>('/neighborhoods/' + hood + '/hotspots'),
    enabled: !!hood,
  })
  return { issues, zones, health, hotspots }
}
export function Home() {
  const { neighborhood, config, account } = usePortal()
  const { issues, zones, health, hotspots } = useNeighborhoodData()
  const data = issues.data || [],
    score = health.data
  const active = data.filter((i) => i.status !== 'Resolved')
  const sorted = [...active].sort(
    (a, b) =>
      Number(b.severity === 'High') - Number(a.severity === 'High') ||
      b.report_count - a.report_count,
  )
  const coverage = score?.coverage || 'Loading'
  const [previewId, setPreviewId] = useState('')
  const previewIssue = sorted.slice(0, 4).find((i) => i.id === previewId)
  const preview = useQuery({
    queryKey: ['scenario-preview', neighborhood?.id, previewIssue?.id],
    enabled: !!previewIssue && !!neighborhood,
    queryFn: () =>
      post<Simulation>('/simulations/run', {
        neighborhood_id: neighborhood?.id,
        selected_issue_ids: [previewIssue?.id],
      }),
  })
  return (
    <div className="dashboard">
      <section className="hero">
        <div className="hero-art" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-orbit orbit-three" />
          <span className="hero-pin pin-one">
            <MapPin size={27} />
          </span>
          <span className="hero-pin pin-two">
            <Activity size={24} />
          </span>
          <span className="hero-pin pin-three">
            <Layers3 size={24} />
          </span>
          <span className="hero-dot dot-one" />
          <span className="hero-dot dot-two" />
        </div>
        <div className="hero-content">
          <div className="hero-label">
            <span />{' '}
            {config.demo
              ? 'FICTIONAL NEIGHBORHOOD'
              : 'NEIGHBORHOOD DIGITAL TWIN'}
          </div>
          <h1>
            Better neighborhoods
            <br />
            start here<span>.</span>
          </h1>
          <p>
            Sense the problems. Simulate the solutions.
            <br className="desktop-br" /> Transform communities.
          </p>
          <div className="hero-actions">
            <Link className="btn white" to={account ? '/report' : '/login'}>
              <Plus size={18} /> Report an issue
            </Link>
            <Link className="btn glass" to={account ? '/simulator' : '/login'}>
              <FlaskConical size={17} /> Run a simulation
            </Link>
          </div>
        </div>
      </section>
      {!neighborhood && account ? (
        <Empty>No neighborhood is configured for this workspace.</Empty>
      ) : (
        <>
          <div className="section-heading">
            <div>
              <div className="eyebrow">NEIGHBORHOOD PULSE</div>
              <h2>{neighborhood?.name || 'Nava Nagar'} at a glance</h2>
            </div>
            <span className="little-label">
              <MapPin size={14} />{' '}
              {config.demo ? 'Synthetic data' : 'Community reports'}
            </span>
          </div>
          {issues.error || health.error ? (
            <Failure error={issues.error || health.error} />
          ) : (
            <div className="metric-grid">
              <Metric
                label="Health score"
                value={
                  score ? (
                    <>
                      {score.score}
                      <small> / 100</small>
                    </>
                  ) : (
                    '–'
                  )
                }
                detail={account ? coverage : 'Sign in to view'}
                icon={<Activity size={18} />}
              />
              <Metric
                label="Open issues"
                value={issues.data ? active.length : '–'}
                detail="Across neighborhood zones"
                icon={<Layers3 size={18} />}
              />
              <Metric
                label="High or critical"
                value={
                  issues.data
                    ? active.filter((i) =>
                        ['High', 'Critical'].includes(i.severity),
                      ).length
                    : '–'
                }
                detail="Unresolved issues"
                icon={<TriangleAlert size={18} />}
              />
              <Metric
                label="Resolved issues"
                value={issues.data ? data.length - active.length : '–'}
                detail="Recorded resolutions"
                icon={<BadgeCheck size={18} />}
              />
            </div>
          )}
          <div className="dashboard-grid">
            <section className="card map-card">
              <div className="card-head">
                <div>
                  <h2>Neighborhood map</h2>
                  <p>Explore issues and scores by zone.</p>
                </div>
                <Link
                  className="btn secondary small"
                  to={account ? '/map' : '/login'}
                >
                  <Crosshair size={16} /> Open map
                </Link>
              </div>
              <NeighborhoodMap
                key={neighborhood?.id}
                compact
                schematic={neighborhood?.id === 'nava-nagar'}
                center={centerFor(neighborhood?.boundary)}
                issues={data}
                zones={zones.data}
                health={score?.zones}
                hotspots={hotspots.data}
              />
              <div className="map-legend">
                {Object.entries(categoryMeta)
                  .slice(0, 4)
                  .map(([key, m]) => (
                    <span key={key}>
                      <i style={{ background: m.color }} />
                      {m.short}
                    </span>
                  ))}
              </div>
            </section>
            <section className="card health-card">
              <div className="card-head">
                <div>
                  <h2>Neighborhood health</h2>
                  <p>Model-based indicator</p>
                </div>
                <span className="category-icon teal">
                  <Activity size={19} />
                </span>
              </div>
              {score ? (
                <>
                  <Score value={score.score} />
                  <div className="health-lines">
                    {Object.entries(score.zones).map(([id, h]) => (
                      <div key={id}>
                        <span>
                          {zones.data?.find((z) => z.id === id)?.name || id}
                        </span>
                        <strong>{h.score}</strong>
                        <div className="progress">
                          <i style={{ width: h.score + '%' }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  <TextLink to="/health">View score breakdown</TextLink>
                </>
              ) : account ? (
                <Loading />
              ) : (
                <Empty>Sign in to explore the modeled score.</Empty>
              )}
            </section>
          </div>
          <div className="dashboard-grid bottom-grid">
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>Issues that need attention</h2>
                  <p>Unresolved neighborhood reports</p>
                </div>
                <TextLink to="/issues">All issues</TextLink>
              </div>
              <div className="rows">
                {sorted.slice(0, 4).map((i) => (
                  <IssueRow key={i.id} issue={i} to={'/issues/' + i.id} />
                ))}
                {!sorted.length && (
                  <Empty>No unresolved issues to display.</Empty>
                )}
              </div>
            </section>
            <section className="card callout">
              <span className="category-icon teal">
                <FlaskConical size={23} />
              </span>
              <h2>What if we fixed it?</h2>
              <p>Choose a repair to preview its effect on the modeled score.</p>
              {sorted.length > 0 && (
                <label className="standalone-label">
                  Preview a repair
                  <select
                    value={previewIssue?.id || ''}
                    onChange={(e) => setPreviewId(e.target.value)}
                  >
                    <option value="">Choose an unresolved issue</option>
                    {sorted.slice(0, 4).map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {previewIssue && preview.error && (
                <Failure error={preview.error} />
              )}{' '}
              {previewIssue && preview.data && (
                <p role="status">
                  <strong>+{preview.data.improvement} modeled points</strong> ·{' '}
                  {money(preview.data.total_cost)} estimated
                </p>
              )}
              <Link className="btn primary" to="/simulator">
                <FlaskConical size={16} /> Try the simulator
              </Link>
            </section>
          </div>
          <section className="section-heading">
            <div>
              <div className="eyebrow">HOW CIVICSENSE WORKS</div>
              <h2>From report to repair</h2>
            </div>
          </section>
          <div className="steps-grid">
            {[
              {
                Icon: Camera,
                title: 'Capture the problem',
                copy: 'Add a photograph and approve a map pin.',
              },
              {
                Icon: Sparkles,
                title: 'Review and group reports',
                copy: 'Review suggested evidence and join nearby matches.',
              },
              {
                Icon: FlaskConical,
                title: 'Compare repair scenarios',
                copy: 'Estimate how repairs change the modeled score.',
              },
              {
                Icon: BadgeCheck,
                title: 'Verify the repair',
                copy: 'Compare photographs and record a human decision.',
              },
            ].map(({ Icon, title, copy }) => (
              <article className="card step-card" key={title}>
                <span className="category-icon">
                  <Icon size={20} />
                </span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
          {config.demo && (
            <section className="card sample-pair">
              <div className="card-head">
                <div>
                  <h2>Before and after a repair</h2>
                  <p>Synthetic comparison photographs</p>
                </div>
              </div>
              <div className="photo-grid">
                <Photo path="seed-before.jpg" label="Before repair" />
                <Photo path="seed-after.jpg" label="After repair" />
              </div>
            </section>
          )}
        </>
      )}
      <footer>
        <Link to="/about">About</Link>
        <Link to="/how-it-works">How it works</Link>
        <Link to={account ? '/map' : '/login'}>
          {config.demo ? 'Explore demo' : 'Get started'}
        </Link>
        <strong>CivicSense AI</strong>
        <span>Citizen-powered neighborhood intelligence</span>
        <span>{config.demo ? 'Competition demo' : 'Community workspace'}</span>
      </footer>
    </div>
  )
}
