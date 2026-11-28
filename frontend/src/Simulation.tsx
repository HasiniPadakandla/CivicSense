import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Coins,
  Download,
  FlaskConical,
  RotateCcw,
  Save,
  TrendingUp,
  Wrench,
} from 'lucide-react'
import {
  api,
  categories,
  type Category,
  download,
  money,
  post,
  type Plan,
  type Priority,
  type Saved,
  type Simulation,
} from './api'
import { useHood, usePortal } from './context'
import NeighborhoodMap from './Map'
import { centerFor, useNeighborhoodData } from './Dashboard'
import {
  CategoryIcon,
  Empty,
  Failure,
  Heading,
  Loading,
  Metric,
  NoticeBox,
  Score,
  SeverityPill,
} from './ui'

export function Simulator({ municipal = false }: { municipal?: boolean }) {
  const hood = useHood()
  const { neighborhood } = usePortal()
  const { issues, health, zones } = useNeighborhoodData()
  const saved = useQuery({
    queryKey: ['simulations'],
    queryFn: () => api<Saved[]>('/simulations'),
  })
  const [selected, setSelected] = useState<string[]>([])
  const [budget, setBudget] = useState(100000)
  const [hasBudget, setHasBudget] = useState(true)
  const [result, setResult] = useState<Simulation>()
  const [comparison, setComparison] = useState<Saved>()
  const [name, setName] = useState('')
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    setSelected([])
    setResult(undefined)
    setComparison(undefined)
    setNotice('')
  }, [hood])
  const active = (issues.data || [])
    .filter((i) => i.status !== 'Resolved')
    .sort((a, b) => b.cost - a.cost)
  function change() {
    setResult(undefined)
    setNotice('')
    setError(undefined)
  }
  const body = {
    neighborhood_id: hood,
    selected_issue_ids: selected,
    budget: hasBudget ? budget : null,
  }
  async function run(save = false) {
    setBusy(true)
    setError(undefined)
    setNotice('')
    try {
      if (save) {
        await post<Saved>('/simulations/save', { ...body, name })
        await saved.refetch()
        setNotice('Scenario saved.')
      } else setResult(await post<Simulation>('/simulations/run', body))
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  const total = active
    .filter((i) => selected.includes(i.id))
    .reduce((sum, i) => sum + i.cost, 0)
  return (
    <>
      <Heading
        kicker={
          municipal ? 'SIMULATED MUNICIPAL WORKSPACE' : 'NEIGHBORHOOD TOOL'
        }
        title={municipal ? 'Simulation center' : 'What-if simulator'}
      >
        Explore how selected repairs would change the modeled neighborhood
        health score.
      </Heading>
      {error !== undefined && <Failure error={error} />}
      {notice && <NoticeBox>{notice}</NoticeBox>}
      <div className="simulation-grid">
        <section className="card pad">
          <div className="card-head inset">
            <div>
              <h2>Select repairs</h2>
              <p>
                {selected.length} selected · {money(total)} illustrative cost
              </p>
            </div>
            <button
              className="btn secondary small"
              onClick={() => {
                setSelected([])
                setBudget(100000)
                setHasBudget(true)
                setComparison(undefined)
                setName('')
                change()
              }}
              disabled={busy}
            >
              <RotateCcw size={15} /> Reset
            </button>
          </div>
          {issues.error ? (
            <Failure error={issues.error} />
          ) : issues.isPending ? (
            <Loading />
          ) : active.length ? (
            <div className="selection-list">
              {active.map((i) => (
                <label className="select-row" key={i.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(i.id)}
                    disabled={busy}
                    onChange={() => {
                      setSelected(
                        selected.includes(i.id)
                          ? selected.filter((id) => id !== i.id)
                          : [...selected, i.id],
                      )
                      change()
                    }}
                  />
                  <CategoryIcon category={i.category} />
                  <span>
                    <strong>{i.title}</strong>
                    <small>
                      {i.landmark} · {i.severity}
                    </small>
                  </span>
                  <b>{money(i.cost)}</b>
                </label>
              ))}
            </div>
          ) : (
            <Empty>No unresolved issues in this neighborhood.</Empty>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={hasBudget}
              disabled={busy}
              onChange={(e) => {
                setHasBudget(e.target.checked)
                change()
              }}
            />
            Set an illustrative repair budget
          </label>
          {hasBudget && (
            <div className="budget-control">
              <label htmlFor="simulation-budget">Repair budget</label>
              <strong>{money(budget)}</strong>
              <input
                id="simulation-budget"
                type="range"
                min="0"
                max="300000"
                step="1000"
                value={budget}
                disabled={busy}
                onChange={(e) => {
                  setBudget(Number(e.target.value))
                  change()
                }}
              />
            </div>
          )}
          <button
            className="btn primary"
            onClick={() => run()}
            disabled={!selected.length || busy}
          >
            <FlaskConical size={17} />
            {busy ? 'Working…' : 'Run simulation'}
          </button>
        </section>
        <div className="stack">
          <section className="card pad">
            <h2>Modeled outcome</h2>
            <div className="score-pair">
              {health.data && (
                <Score
                  value={result?.baseline.score ?? health.data.score}
                  label="Current"
                />
              )}
              {result ? (
                <Score value={result.simulated.score} label="Simulated" />
              ) : (
                <div className="score-placeholder">
                  Run a scenario to see a simulated score.
                </div>
              )}
            </div>
            {result && (
              <>
                <div className="notice">
                  <TrendingUp size={18} />
                  <span>
                    <strong>+{result.improvement} modeled points</strong> ·{' '}
                    {result.resolved_count} issues modeled as resolved
                  </span>
                </div>
                <dl className="definitions">
                  <div>
                    <dt>Assumed cost</dt>
                    <dd>{money(result.total_cost)}</dd>
                  </div>
                  {result.remaining_budget !== null && (
                    <div>
                      <dt>
                        {result.feasible ? 'Budget remaining' : 'Over budget'}
                      </dt>
                      <dd>{money(Math.abs(result.remaining_budget))}</dd>
                    </div>
                  )}
                </dl>
                <section
                  aria-label="Category improvement"
                  className="health-lines"
                >
                  {Object.entries(result.category_changes)
                    .filter(([, value]) => value > 0)
                    .map(([category, value]) => (
                      <div key={category}>
                        <span>{category}</span>
                        <strong>{value} points</strong>
                        <div className="progress">
                          <i style={{ width: Math.min(100, value) + '%' }} />
                        </div>
                      </div>
                    ))}
                </section>

                <p>{result.assumptions}</p>
                <label className="standalone-label">
                  Scenario name
                  <input
                    value={name}
                    maxLength={80}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. School route repairs"
                  />
                </label>
                <div className="actions">
                  <button
                    className="btn primary"
                    disabled={busy || !name.trim()}
                    onClick={() => run(true)}
                  >
                    <Save size={15} /> Save scenario
                  </button>
                  <button
                    className="btn secondary"
                    onClick={() =>
                      download(
                        [
                          name || 'CivicSense scenario',
                          'Current score: ' + result.baseline.score,
                          'Simulated score: ' + result.simulated.score,
                          'Improvement: ' + result.improvement,
                          'Assumed cost: ' + money(result.total_cost),
                          'Repair budget: ' +
                            (result.budget === null
                              ? 'None'
                              : money(result.budget)),
                          'Remaining budget: ' +
                            (result.remaining_budget === null
                              ? 'None'
                              : money(result.remaining_budget)),
                          ...result.selected.map(
                            (i) => i.title + ' — ' + money(i.cost),
                          ),
                          result.assumptions,
                        ].join('\n'),
                        'civictwin-scenario.txt',
                      )
                    }
                  >
                    <Download size={15} /> Export summary
                  </button>
                </div>
              </>
            )}
          </section>
          <section className="card pad">
            <h2>Saved comparisons</h2>
            {saved.error ? (
              <Failure error={saved.error} />
            ) : saved.data?.length ? (
              <>
                <div className="saved-list">
                  {saved.data.map((s) => (
                    <button
                      key={s.id}
                      className={
                        'saved-item ' +
                        (comparison?.id === s.id ? 'selected' : '')
                      }
                      onClick={() => setComparison(s)}
                    >
                      <strong>{s.name}</strong>
                      <span>
                        {s.baseline_score} to {s.simulated_score}
                      </span>
                    </button>
                  ))}
                </div>
                {comparison && (
                  <div className="comparison">
                    <h3>{comparison.name}</h3>
                    <p>
                      +{comparison.assumptions_json.improvement} modeled points
                      · {money(comparison.assumptions_json.total_cost)} assumed
                      cost
                    </p>
                    {result && (
                      <p>
                        Current scenario compared with saved:{' '}
                        {(
                          result.improvement -
                          comparison.assumptions_json.improvement
                        ).toFixed(1)}{' '}
                        points difference.
                      </p>
                    )}
                    <ul className="clean-list">
                      {comparison.assumptions_json.selected.map((i) => (
                        <li key={i.id}>{i.title}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <Empty>Saved scenarios will appear here.</Empty>
            )}
          </section>
        </div>
      </div>
      {result && (
        <section className="card pad">
          <h2>Before and after · simulated map</h2>
          <p>
            The simulated map removes the selected issues from the unresolved
            layer.
          </p>
          <div className="photo-grid scenario-maps">
            <div>
              <h3>Current unresolved issues</h3>
              <NeighborhoodMap
                compact
                schematic={hood === 'nava-nagar'}
                center={centerFor(neighborhood?.boundary)}
                zones={zones.data}
                issues={active}
              />
            </div>
            <div>
              <h3>After hypothetical repairs</h3>
              <NeighborhoodMap
                compact
                schematic={hood === 'nava-nagar'}
                center={centerFor(neighborhood?.boundary)}
                zones={zones.data}
                issues={active.filter(
                  (issue) =>
                    !result.selected.some((repair) => repair.id === issue.id),
                )}
              />
            </div>
          </div>
          <h3>Estimated repair cost breakdown</h3>
          <ul className="clean-list">
            {result.selected.map((repair) => (
              <li key={repair.id}>
                {repair.title} · {money(repair.cost)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

export function Planner() {
  const hood = useHood()
  const ranked = useQuery({
    queryKey: ['priorities', hood],
    queryFn: () => api<Priority[]>('/priorities?neighborhood_id=' + hood),
    enabled: !!hood,
  })
  const [budget, setBudget] = useState(100000)
  const [category, setCategory] = useState<Category | ''>('')
  const [mandatory, setMandatory] = useState<string[]>([])
  const [weights, setWeights] = useState({
    severity: 40,
    age: 25,
    reports: 15,
    context: 15,
    evidence: 5,
  })
  const [plan, setPlan] = useState<Plan>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  useEffect(() => {
    setPlan(undefined)
    setMandatory([])
    setCategory('')
  }, [hood])
  const rows = plan?.selected || ranked.data || []
  return (
    <>
      <Heading
        kicker="SIMULATED MUNICIPAL WORKSPACE"
        title="Priority repair planner"
      >
        Rank repairs by evidence and modeled benefit, then find a feasible
        combination within your budget.
      </Heading>
      {error !== undefined && <Failure error={error} />}
      <section className="card pad">
        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError(undefined)
            try {
              setPlan(
                await post<Plan>('/planning/optimize', {
                  neighborhood_id: hood,
                  budget,
                  categories: category ? [category] : [],
                  mandatory_ids: mandatory,
                  weights,
                }),
              )
            } catch (err) {
              setError(err)
            } finally {
              setBusy(false)
            }
          }}
        >
          <label>
            Repair budget (₹)
            <input
              type="number"
              min="0"
              max="10000000"
              step="1"
              required
              value={budget}
              onChange={(e) => {
                setBudget(Number(e.target.value))
                setPlan(undefined)
              }}
              disabled={busy}
            />
          </label>
          <label>
            Repair category
            <select
              value={category}
              disabled={busy}
              onChange={(e) => {
                setCategory(e.target.value as Category | '')
                setMandatory([])
                setPlan(undefined)
              }}
            >
              <option value="">All categories</option>
              {categories.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Mandatory repairs
            <select
              multiple
              size={3}
              value={mandatory}
              disabled={busy}
              onChange={(e) => {
                setMandatory(
                  Array.from(
                    e.target.selectedOptions,
                    (option) => option.value,
                  ),
                )
                setPlan(undefined)
              }}
            >
              {ranked.data
                ?.filter((item) => !category || item.category === category)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
            </select>
          </label>
          <details className="planner-weights">
            <summary>Priority scoring weights</summary>
            <div className="form-grid">
              {(Object.keys(weights) as Array<keyof typeof weights>).map(
                (key) => (
                  <label key={key}>
                    {key[0].toUpperCase() + key.slice(1)}
                    <input
                      type="number"
                      min="0"
                      max="100"
                      required
                      value={weights[key]}
                      onChange={(e) => {
                        setWeights({
                          ...weights,
                          [key]: Number(e.target.value),
                        })
                        setPlan(undefined)
                      }}
                    />
                  </label>
                ),
              )}
            </div>
          </details>
          <button className="btn primary" disabled={!hood || busy}>
            <Wrench size={17} />
            {busy ? 'Optimizing…' : 'Optimize repairs'}
          </button>
          {plan && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => setPlan(undefined)}
            >
              Show all priorities
            </button>
          )}
        </form>
      </section>
      {plan && (
        <>
          <div className="metric-grid">
            <Metric
              label="Repairs selected"
              value={plan.selected.length}
              icon={<Wrench size={17} />}
            />
            <Metric
              label="Illustrative spend"
              value={money(plan.total_cost)}
              icon={<Coins size={17} />}
            />
            <Metric
              label="Remaining budget"
              value={money(plan.remaining_budget)}
              icon={<Coins size={17} />}
            />
            <Metric
              label="Modeled benefit"
              value={plan.benefit}
              icon={<TrendingUp size={17} />}
            />
          </div>
          <NoticeBox>
            {plan.explanation} Modeled health score improvement +
            {plan.modeled_improvement}.
          </NoticeBox>
          {!!plan.excluded.length && (
            <details className="card pad">
              <summary>{plan.excluded.length} excluded repairs</summary>
              <ul className="clean-list">
                {plan.excluded.map((item) => (
                  <li key={item.id}>
                    {item.title} · {money(item.cost)}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      <section className="card pad">
        <h2>
          {plan ? 'Recommended budget portfolio' : 'Ranked unresolved issues'}
        </h2>
        {ranked.error ? (
          <Failure error={ranked.error} />
        ) : ranked.isPending ? (
          <Loading />
        ) : rows.length ? (
          <ol className="priority-list">
            {rows.map((p, index) => (
              <li key={p.id}>
                <span className="rank">{index + 1}</span>
                <CategoryIcon category={p.category} />
                <div>
                  <strong>{p.title}</strong>
                  <p>
                    {p.landmark} · {p.reason}
                  </p>
                  <small>
                    {p.confidence} · {p.benefit} modeled benefit
                  </small>
                </div>
                <SeverityPill severity={p.severity} />
                <b>{money(p.cost)}</b>
              </li>
            ))}
          </ol>
        ) : (
          <Empty>No repairs fit this selection.</Empty>
        )}
      </section>
    </>
  )
}
