import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  ClipboardList,
  RadioTower,
  TriangleAlert,
  Users,
  Wrench,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, date, download, money, type Overview } from './api'
import { useHood } from './context'
import { useNeighborhoodData } from './Dashboard'
import {
  categoryMeta,
  Empty,
  Failure,
  Heading,
  Loading,
  Metric,
  Score,
} from './ui'

export function HealthPage() {
  const { health, zones } = useNeighborhoodData()
  if (health.error) return <Failure error={health.error} />
  if (!health.data) return <Loading />
  const h = health.data
  return (
    <>
      <Heading kicker="NEIGHBORHOOD PULSE" title="Neighborhood health">
        A model-based indicator of the burden of unresolved reports.
      </Heading>
      <div className="dashboard-grid">
        <section className="card pad">
          <h2>Current score</h2>
          <Score value={h.score} />
          <p>{h.explanation}</p>
          <div className="notice">
            <Activity size={16} />
            <span>
              {h.coverage} · {h.covered_issues} issues with reporter evidence.
              Areas with sparse reporting need more evidence.
            </span>
          </div>
        </section>
        <section className="card pad">
          <h2>Burden by category</h2>
          <div className="health-lines">
            {Object.entries(h.contributions).map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <strong>{v}</strong>
                <div className="progress">
                  <i style={{ width: Math.min(100, v * 3) + '%' }} />
                </div>
              </div>
            ))}
          </div>
          <h3>Category condition scores</h3>
          <ul className="clean-list">
            {Object.entries(h.category_scores).map(([category, score]) => (
              <li key={category}>
                {category} · {score}/100
              </li>
            ))}
          </ul>
          <h3>Main unresolved issues</h3>
          <ul className="clean-list">
            {h.main_issues.map((title) => (
              <li key={title}>{title}</li>
            ))}
          </ul>
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="card pad">
          <h2>Recorded score changes</h2>
          <div className="chart">
            <ResponsiveContainer>
              <AreaChart
                data={h.history.map((x) => ({
                  ...x,
                  label: date(x.calculated_at),
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis domain={[0, 100]} />
                <ChartTooltip />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="#0d9488"
                  fill="#c8f0e8"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card pad">
          <h2>Zone coverage</h2>
          <div className="health-lines">
            {Object.entries(h.zones).map(([id, z]) => (
              <div key={id}>
                <span>
                  {zones.data?.find((x) => x.id === id)?.name || id}
                  <small>{z.coverage}</small>
                </span>
                <strong>{z.score}</strong>
                <div className="progress">
                  <i style={{ width: z.score + '%' }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}

export function MunicipalOverview({
  analytics = false,
}: {
  analytics?: boolean
}) {
  const hood = useHood()
  const result = useQuery({
    queryKey: ['overview', hood, analytics],
    queryFn: () =>
      api<Overview>(
        '/dashboard/' +
          (analytics ? 'analytics' : 'overview') +
          '?neighborhood_id=' +
          hood,
      ),
    enabled: !!hood,
  })
  const d = result.data
  return (
    <>
      <Heading
        kicker="SIMULATED MUNICIPAL WORKSPACE"
        title={analytics ? 'Neighborhood analytics' : 'Operations overview'}
        action={
          <Link className="btn primary" to="/municipal/planner">
            <Wrench size={17} /> Open priority planner
          </Link>
        }
      >
        Compare reported issues, repair progress and modeled neighborhood
        health.
      </Heading>
      {result.error ? (
        <Failure error={result.error} />
      ) : !d ? (
        <Loading />
      ) : (
        <>
          {analytics && (
            <button
              className="btn secondary"
              onClick={() =>
                download(
                  [
                    'CivicSense neighborhood report',
                    'Unique issues: ' + d.total,
                    'Citizen reports: ' + d.total_reports,
                    'Active issues: ' + d.open,
                    'Resolved issues: ' + d.resolved,
                    'Current health score: ' + d.health.score,
                    'Coverage: ' + d.health.coverage,
                    'Illustrative resolved cost: ' +
                      money(d.illustrative_resolved_cost),
                    ...Object.entries(d.categories).map(
                      ([category, value]) => category + ': ' + value,
                    ),
                  ].join('\n'),
                  'civicsense-insights.txt',
                )
              }
            >
              Export reports and insights
            </button>
          )}
          <div className="metric-grid">
            <Metric
              label="Citizen reports"
              value={d.total_reports}
              icon={<Users size={17} />}
            />
            <Metric
              label="Critical unresolved"
              value={d.critical}
              icon={<TriangleAlert size={17} />}
            />
            <Metric
              label="Average resolution"
              value={
                d.average_resolution_days === null
                  ? '—'
                  : d.average_resolution_days + ' days'
              }
            />
            <Metric
              label="Illustrative resolved cost"
              value={money(d.illustrative_resolved_cost)}
            />

            <Metric
              label="Total issues"
              value={d.total}
              icon={<ClipboardList size={18} />}
            />
            <Metric
              label="Open issues"
              value={d.open}
              icon={<RadioTower size={18} />}
            />
            <Metric
              label="Resolved issues"
              value={d.resolved}
              icon={<BadgeCheck size={18} />}
            />
            <Metric
              label="High-severity open"
              value={d.high_priority}
              icon={<TriangleAlert size={18} />}
            />
            <Metric
              label="Grouped reports"
              value={d.grouped_reports}
              icon={<Users size={18} />}
            />
            <Metric
              label="Health score"
              value={d.health.score}
              icon={<Activity size={18} />}
            />
          </div>
          <div className="dashboard-grid">
            <section className="card pad">
              <h2>Most reported categories</h2>
              <div className="chart">
                <ResponsiveContainer>
                  <BarChart
                    data={Object.entries(d.most_reported_categories).map(
                      ([name, count]) => ({
                        name: categoryMeta[name as keyof typeof categoryMeta]
                          .short,
                        count,
                      }),
                    )}
                  >
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis allowDecimals={false} />
                    <ChartTooltip />
                    <Bar dataKey="count" fill="#3476eb" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="card pad">
              <h2>
                {analytics ? 'Workflow status' : 'Priority recommendations'}
              </h2>
              {analytics ? (
                <ul className="clean-list">
                  {Object.entries(d.statuses).map(([label, value]) => (
                    <li key={label}>
                      {label} · {value}
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="clean-list">
                  {d.priorities.map((p) => (
                    <li key={p.id}>
                      <Link
                        className="text-link"
                        to={'/municipal/issues/' + p.id}
                      >
                        {p.title}
                        <ArrowUpRight size={14} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          {analytics && (
            <section className="card pad">
              <h2>Resolution trend</h2>
              {d.resolution_trend?.length ? (
                <div className="chart">
                  <ResponsiveContainer>
                    <BarChart data={d.resolution_trend}>
                      <XAxis dataKey="date" />
                      <YAxis allowDecimals={false} />
                      <ChartTooltip />
                      <Bar dataKey="count" fill="#19a897" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <Empty>No resolutions recorded yet.</Empty>
              )}
            </section>
          )}
        </>
      )}
    </>
  )
}
