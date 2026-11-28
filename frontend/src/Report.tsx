import { useEffect, useState } from 'react'
import {
  Camera,
  Check,
  Clipboard,
  Download,
  LocateFixed,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  type Analysis,
  type Draft,
  type Match,
  type Point,
  type Issue,
  categories,
  severities,
  download,
  post,
  upload,
} from './api'
import { usePortal } from './context'
import { centerFor, useNeighborhoodData } from './Dashboard'
import NeighborhoodMap from './Map'
import { Failure, Heading, NoticeBox, StatusPill } from './ui'

const schema = z.object({
  description: z.string().trim().min(3).max(2000),
  landmark: z.string().trim().max(160),
  category: z.enum(categories),
  severity: z.enum(severities),
  observed_extent: z.enum(['unknown', 'limited', 'extensive']),
  access_blocked: z.boolean(),
  language: z.enum(['en', 'te', 'hi']),
})
type Fields = z.infer<typeof schema>
const examplePin: Point = [17.4413, 78.373]

async function samplePhoto() {
  const response = await fetch('/samples/pothole.jpg')
  if (!response.ok)
    throw new Error('The synthetic example photo is unavailable.')
  return new File([await response.blob()], 'synthetic-pothole.jpg', {
    type: 'image/jpeg',
  })
}

export default function ReportPage() {
  const { config, account, neighborhood, refresh } = usePortal()
  const { zones } = useNeighborhoodData()
  const nav = useNavigate()
  const related = (useLocation().state as { related?: Issue } | null)?.related
  const target =
    related?.neighborhood_id === neighborhood?.id ? related : undefined
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: {
      category: target?.category || 'Road Damage',
      severity: target?.severity || 'Medium',
      observed_extent: 'unknown',
      access_blocked: false,
      description: '',
      landmark: target?.landmark || '',
      language: account?.preferred_language || 'en',
    },
  })
  const [photo, setPhoto] = useState<File>()
  const [photoUrl, setPhotoUrl] = useState('')
  const [point, setPoint] = useState<Point | undefined>(
    target ? [target.latitude, target.longitude] : undefined,
  )
  const [approved, setApproved] = useState(false)
  const [analysis, setAnalysis] = useState<Analysis>()
  const [draft, setDraft] = useState<Draft>()
  const [matches, setMatches] = useState<Match[] | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState<unknown>()
  const [notice, setNotice] = useState('')
  const description = watch('description'),
    category = watch('category'),
    severity = watch('severity'),
    extent = watch('observed_extent'),
    accessBlocked = watch('access_blocked'),
    language = watch('language'),
    landmark = watch('landmark')
  useEffect(() => {
    setDraft(undefined)
    setMatches(null)
  }, [
    description,
    category,
    severity,
    extent,
    accessBlocked,
    language,
    landmark,
    point,
    neighborhood?.id,
  ])
  useEffect(() => {
    if (!photo) {
      setPhotoUrl('')
      return
    }
    const url = URL.createObjectURL(photo)
    setPhotoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])
  const acceptPoint = (location: Point) => {
    setPoint(location)
    setApproved(false)
  }
  const changePhoto = (file?: File) => {
    setPhoto(file)
    setAnalysis(undefined)
    setMatches(null)
    setError(undefined)
  }
  async function action(label: string, task: () => Promise<void>) {
    setBusy(label)
    setError(undefined)
    setNotice('')
    try {
      await task()
    } catch (e) {
      setError(e)
    } finally {
      setBusy('')
    }
  }
  const locate = () =>
    action('locate', async () => {
      if (!navigator.geolocation)
        throw new Error('Geolocation is unavailable. Place a pin on the map.')
      const position = await new Promise<GeolocationPosition>(
        (resolve, reject) =>
          navigator.geolocation.getCurrentPosition(
            resolve,
            () =>
              reject(
                new Error('Location access failed. Place a pin on the map.'),
              ),
            { timeout: 9000 },
          ),
      )
      acceptPoint([position.coords.latitude, position.coords.longitude])
    })
  const generate = handleSubmit((fields) =>
    action('draft', async () => {
      setDraft(
        await post<Draft>('/ai/generate-complaint', {
          category: fields.category,
          severity: fields.severity,
          observed_extent: fields.observed_extent,
          access_blocked: fields.access_blocked,
          description: fields.description,
          landmark: fields.landmark,
          language: fields.language,
        }),
      )
      setMatches(null)
    }),
  )
  const locationData = () => {
    if (!point || !approved || !neighborhood)
      throw new Error(
        'Place and approve a pin within the selected neighborhood.',
      )
    return {
      neighborhood_id: neighborhood.id,
      latitude: point[0],
      longitude: point[1],
      category: getValues('category'),
      description: getValues('description').trim(),
    }
  }
  const checkMatches = () =>
    action('duplicates', async () => {
      if (
        !draft?.title.trim() ||
        draft.title.trim().length < 2 ||
        draft.description.trim().length < 3
      )
        throw new Error(
          'Enter a title and complaint description before checking for matches.',
        )
      setMatches(await post<Match[]>('/ai/find-duplicates', locationData()))
    })
  const submit = (join_issue_id?: string) =>
    action('submit', async () => {
      if (!analysis || !draft)
        throw new Error('Upload a photo and review a complaint draft first.')
      const fields = getValues()
      const result = await post<{ issue_id: string }>('/reports', {
        ...locationData(),
        description: draft.description,
        title: draft.title,
        original_description: fields.description,
        landmark: fields.landmark,
        severity: fields.severity,
        analysis_id: analysis.analysis_id,
        join_issue_id,
        location_approved: true,
      })
      await refresh()
      nav('/issues/' + result.issue_id, {
        state: {
          notice: join_issue_id
            ? 'Your report was added to the existing issue.'
            : 'Your issue was reported.',
        },
      })
    })
  return (
    <>
      <Heading kicker="CITIZEN PORTAL" title="Report an issue">
        Upload evidence, approve a location and review the complaint before
        saving.
      </Heading>
      {target && (
        <NoticeBox>
          Adding evidence for {target.title}. Approve its location and confirm
          the match before saving.
        </NoticeBox>
      )}
      {error !== undefined && <Failure error={error} />}
      {notice && <NoticeBox>{notice}</NoticeBox>}
      <div className="report-grid">
        <section className="card pad">
          <h2>
            <Camera size={21} /> Issue photograph
          </h2>
          <p>JPEG, PNG or WebP, up to 6 MB.</p>
          <div className="photo-upload">
            {photoUrl ? (
              <img src={photoUrl} alt="Selected issue photograph" />
            ) : (
              <Camera size={32} />
            )}
            <label className="upload-label">
              Choose photograph
              <input
                aria-label="Issue photograph"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={!!busy}
                onChange={(e) => changePhoto(e.target.files?.[0])}
              />
            </label>
            {photo && <small>{photo.name}</small>}
          </div>
          <div className="actions">
            <button
              className="btn primary"
              disabled={!photo || !!busy}
              onClick={() =>
                action('analysis', async () => {
                  if (!photo) return
                  const result = await upload<Analysis>(
                    '/reports/analyze',
                    photo,
                  )
                  setAnalysis(result)
                  if (result.result) {
                    setValue('category', result.result.category)
                  }
                })
              }
            >
              <Sparkles size={17} />
              {busy === 'analysis' ? 'Reviewing photo…' : 'Analyze photograph'}
            </button>
            {config.demo && neighborhood?.id === 'nava-nagar' && (
              <button
                className="btn secondary"
                disabled={!!busy}
                onClick={() =>
                  action('sample', async () => {
                    changePhoto(await samplePhoto())
                    acceptPoint(examplePin)
                    setValue(
                      'description',
                      'Large pothole near the school entrance by the main school gate.',
                    )
                    setValue('landmark', 'Lakeview school gate')
                    setValue('category', 'Road Damage')
                    setValue('severity', 'High')
                  })
                }
              >
                Use synthetic example
              </button>
            )}
          </div>
          {analysis && (
            <div className="analysis-note">
              <StatusPill
                status={
                  analysis.source === 'local'
                    ? 'Local classifier'
                    : 'Manual review'
                }
              />
              <p>{analysis.message}</p>
              {analysis.result && (
                <p>
                  <strong>{analysis.result.category}</strong> ·{' '}
                  {(analysis.result.confidence * 100).toFixed(0)}% model
                  confidence. Confirm or correct the category below.
                </p>
              )}
            </div>
          )}
        </section>
        <section className="card pad">
          <h2>
            <MapPin size={21} /> Issue location
          </h2>
          <p>
            Click the map to place a pin within{' '}
            {neighborhood?.name || 'the selected neighborhood'}. Choose a public
            location.
          </p>
          <button
            className="btn secondary small location-btn"
            disabled={!!busy}
            onClick={locate}
          >
            <LocateFixed size={16} />
            {busy === 'locate' ? 'Requesting location…' : 'Use my location'}
          </button>
          <NeighborhoodMap
            key={neighborhood?.id}
            compact
            schematic={neighborhood?.id === 'nava-nagar'}
            center={centerFor(neighborhood?.boundary)}
            zones={zones.data}
            point={point}
            onPin={acceptPoint}
          />
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              acceptPoint([
                Number(data.get('latitude')),
                Number(data.get('longitude')),
              ])
            }}
          >
            <label>
              Latitude
              <input
                name="latitude"
                type="number"
                min="-90"
                max="90"
                step="any"
                required
              />
            </label>
            <label>
              Longitude
              <input
                name="longitude"
                type="number"
                min="-180"
                max="180"
                step="any"
                required
              />
            </label>
            <button className="btn secondary wide">Set coordinates</button>
          </form>
          <p className="mini">
            {point
              ? point.map((n) => n.toFixed(4)).join(', ')
              : 'No pin selected'}
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={approved}
              disabled={!point || !!busy}
              onChange={(e) => {
                setApproved(e.target.checked)
                setMatches(null)
              }}
            />
            I approve sharing this issue location
          </label>
        </section>
      </div>
      <section className="card pad report-details">
        <h2>Confirm issue details</h2>
        <form onSubmit={generate} className="form-grid">
          <label>
            Visible extent
            <select {...register('observed_extent')}>
              <option value="unknown">Unknown</option>
              <option value="limited">Limited</option>
              <option value="extensive">Extensive</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" {...register('access_blocked')} />
            Public access is blocked
          </label>
          <label>
            Category
            <select {...register('category')}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Severity
            <select {...register('severity')}>
              {severities.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Landmark or public address
            <input
              {...register('landmark')}
              placeholder="e.g. School entrance"
              maxLength={160}
            />
          </label>
          <label>
            Complaint language
            <select {...register('language')}>
              <option value="en">English</option>
              <option value="te">తెలుగు · Telugu</option>
              <option value="hi">हिन्दी · Hindi</option>
            </select>
          </label>
          <label className="wide">
            Describe what you observed
            <textarea
              {...register('description')}
              rows={3}
              maxLength={2000}
              placeholder="Describe the issue and the visible evidence."
              aria-invalid={!!errors.description}
            />
            {errors.description && (
              <span className="field-error">
                Enter at least three characters.
              </span>
            )}
          </label>
          <div className="actions wide">
            <button
              className="btn primary"
              disabled={!analysis || !approved || !!busy}
            >
              <Sparkles size={17} />
              {busy === 'draft' ? 'Drafting complaint…' : 'Generate complaint'}
            </button>
          </div>
        </form>
      </section>
      {draft && (
        <section className="card pad report-details">
          <h2>Review complaint</h2>
          <StatusPill status="Offline template" />
          <NoticeBox>
            Suggested severity · {draft.suggested_severity}.{' '}
            {draft.severity_factors.join(' ')} Choose the final severity above.
          </NoticeBox>

          <div className="form-grid">
            <label className="wide">
              Complaint title
              <input
                value={draft.title}
                maxLength={140}
                onChange={(e) => {
                  setDraft({ ...draft, title: e.target.value })
                  setMatches(null)
                }}
              />
            </label>
            <label className="wide">
              Complaint text
              <textarea
                rows={5}
                value={draft.description}
                maxLength={2000}
                onChange={(e) => {
                  setDraft({ ...draft, description: e.target.value })
                  setMatches(null)
                }}
              />
            </label>
          </div>
          {language !== 'en' && (
            <p className="mini">
              The template keeps your original observation. Edit it directly to
              use your preferred language throughout.
            </p>
          )}
          <div className="actions">
            <button
              className="btn secondary"
              disabled={!!busy}
              onClick={() =>
                action('copy', async () => {
                  await navigator.clipboard.writeText(
                    draft.title + '\n\n' + draft.description,
                  )
                  setNotice('Complaint copied.')
                })
              }
            >
              <Clipboard size={16} /> Copy
            </button>
            <button
              className="btn secondary"
              onClick={() =>
                download(
                  draft.title + '\n\n' + draft.description,
                  'civic-complaint.txt',
                )
              }
            >
              <Download size={16} /> Download text
            </button>
            <button
              className="btn primary"
              disabled={!!busy || !approved}
              onClick={checkMatches}
            >
              <Search size={16} />
              {busy === 'duplicates'
                ? 'Checking nearby issues…'
                : 'Confirm and check duplicates'}
            </button>
          </div>
        </section>
      )}
      {matches && (
        <section className="card pad report-details">
          <h2>Nearby matches</h2>
          <p>
            {matches.length
              ? 'Review the suggestions and choose whether this is the same physical issue.'
              : 'No likely matches were found near the selected pin.'}
          </p>
          {matches.map((match) => (
            <div key={match.id} className="match">
              <div>
                <strong>{match.title}</strong>
                <p>
                  {match.distance_m} m away · {match.report_count} reports ·{' '}
                  {match.support_count} supports
                </p>
                <small>{match.explanation}</small>
              </div>
              <button
                className="btn primary"
                onClick={() => submit(match.id)}
                disabled={!!busy}
              >
                <Check size={16} /> Join existing issue
              </button>
            </div>
          ))}
          <button
            className="btn secondary"
            disabled={!!busy}
            onClick={() => submit()}
          >
            {busy === 'submit' ? 'Saving…' : 'Create separate issue'}
          </button>
        </section>
      )}
    </>
  )
}
