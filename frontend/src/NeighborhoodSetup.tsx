import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LocateFixed } from 'lucide-react'
import { ApiError, post, type Neighborhood, type Point } from './api'
import { usePortal } from './context'
import { centerFor } from './Dashboard'
import { currentPoint } from './location'
import NeighborhoodMap from './Map'
import { Failure, Heading } from './ui'

export default function NeighborhoodSetup({
  onCreated,
}: {
  onCreated: (neighborhood: Neighborhood) => Promise<void>
}) {
  const { neighborhood, account } = usePortal()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [preview, setPreview] = useState<Point>()
  const [busy, setBusy] = useState<'save' | 'locate'>()
  const [error, setError] = useState<unknown>()
  const lat = Number(latitude)
  const lng = Number(longitude)
  const point: Point | undefined =
    latitude.trim() && longitude.trim() &&
    Math.abs(lat) <= 85 && Math.abs(lng) <= 179.99
      ? [lat, lng]
      : undefined
  const center = preview ?? centerFor(neighborhood?.boundary)

  function placePin([lat, lng]: Point) {
    setLatitude(lat.toFixed(3))
    setLongitude(lng.toFixed(3))
  }

  async function locate() {
    setBusy('locate')
    setError(undefined)
    try {
      const position = await currentPoint()
      placePin(position)
      setPreview(position)
    } catch (error) {
      setError(error)
    } finally {
      setBusy(undefined)
    }
  }

  async function save() {
    if (!point || busy) return
    setBusy('save')
    setError(undefined)
    try {
      const created = await post<Neighborhood>('/neighborhoods', {
        name: name.trim(),
        latitude: point[0],
        longitude: point[1],
      })
      await onCreated(created)
      navigate(account?.role === 'reviewer' ? '/municipal' : '/map')
    } catch (error) {
      setError(
        error instanceof ApiError && error.status === 405
          ? new Error('This server cannot save neighborhoods. Restart CivicSense from the updated project and try again.')
          : error,
      )
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <>
      <Heading title="Add a neighborhood">
        Choose a public landmark as the center of the reporting area.
      </Heading>
      <form
        className="card pad form-grid"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <label className="wide">
          Neighborhood name
          <input
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Latitude
          <input
            type="number"
            step="any"
            min={-85}
            max={85}
            required
            value={latitude}
            onChange={(event) => setLatitude(event.target.value)}
          />
        </label>
        <label>
          Longitude
          <input
            type="number"
            step="any"
            min={-179.99}
            max={179.99}
            required
            value={longitude}
            onChange={(event) => setLongitude(event.target.value)}
          />
        </label>
        <div className="wide actions">
          <button
            type="button"
            className="btn secondary small"
            disabled={!!busy}
            onClick={() => void locate()}
          >
            <LocateFixed size={16} />
            {busy === 'locate' ? 'Requesting location…' : 'Use my location'}
          </button>
          <button
            type="button"
            className="btn secondary small"
            disabled={!point || !!busy}
            onClick={() => setPreview(point)}
          >
            Preview coordinates
          </button>
        </div>
        <div className="wide">
          <NeighborhoodMap
            key={center.join(',')}
            center={center}
            compact
            point={point}
            schematic={!preview && neighborhood?.id === 'nava-nagar'}
            onPin={busy ? undefined : placePin}
          />
        </div>
        <p className="wide">
          You can also click the map to move the pin. Saving creates an approximate
          reporting boundary around the pin and shares the area with users on this
          app instance.
        </p>
        {error !== undefined && <div className="wide"><Failure error={error} /></div>}
        <button
          className="btn primary"
          disabled={!!busy || !point || name.trim().length < 2}
        >
          {busy === 'save' ? 'Saving…' : 'Save and select neighborhood'}
        </button>
      </form>
    </>
  )
}
