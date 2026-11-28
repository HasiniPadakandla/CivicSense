import { divIcon, latLngBounds } from 'leaflet'
import { useMemo, useState } from 'react'
import {
  MapContainer,
  Marker,
  Polygon,
  Popup,
  Circle,
  GeoJSON,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import { renderToStaticMarkup } from 'react-dom/server'
import { type Health, type Issue, type Point, type Zone } from './api'
import type { FeatureCollection } from 'geojson'
import roads from './assets/nava-nagar-roads.json'
import type { Hotspot } from './api'
import { categoryMeta } from './ui'
import 'leaflet/dist/leaflet.css'

function MapEvents({
  onPin,
  onZoom,
}: {
  onPin?: (point: Point) => void
  onZoom: (zoom: number) => void
}) {
  const map = useMapEvents({
    click: (e) => onPin?.([e.latlng.lat, e.latlng.lng]),
    zoomend: () => onZoom(map.getZoom()),
  })
  return null
}
function SelectedPin({ point }: { point: Point }) {
  return (
    <Marker
      position={point}
      icon={divIcon({
        className: 'selected-pin',
        html: '<span></span>',
        iconSize: [25, 25],
        iconAnchor: [12, 23],
      })}
    />
  )
}
function FitCluster({ points }: { points: Point[] }) {
  const map = useMap()
  return (
    <button
      className="btn secondary"
      onClick={() =>
        map.fitBounds(latLngBounds(points), { padding: [28, 28], maxZoom: 19 })
      }
    >
      Zoom to {points.length} issues
    </button>
  )
}
function MarkerLayer({
  issues,
  zoom,
  onSelect,
}: {
  issues: Issue[]
  zoom: number
  onSelect?: (issue: Issue) => void
}) {
  const grouped = useMemo(() => {
    const groups = new Map<string, Issue[]>()
    const grid = 2 ** (zoom - 7)
    for (const issue of issues) {
      const key =
        zoom >= 17
          ? issue.id
          : Math.floor(issue.latitude * grid) +
            ':' +
            Math.floor(issue.longitude * grid)
      const list = groups.get(key) || []
      list.push(issue)
      groups.set(key, list)
    }
    return [...groups.values()]
  }, [issues, zoom])
  return (
    <>
      {grouped.map((group) => {
        const issue = group[0]
        const { Icon, color } = categoryMeta[issue.category]
        const cluster = group.length > 1
        const icon = divIcon({
          className: 'civic-marker',
          iconSize: [34, 34],
          iconAnchor: [17, 17],
          html: cluster
            ? '<span class="cluster-count">' + group.length + '</span>'
            : renderToStaticMarkup(
                <span
                  className={
                    'map-icon severity-' + issue.severity.toLowerCase()
                  }
                  style={{ background: color }}
                >
                  <Icon size={16} />
                </span>,
              ),
        })
        return (
          <Marker
            key={issue.id}
            position={
              cluster
                ? [
                    group.reduce((sum, i) => sum + i.latitude, 0) /
                      group.length,
                    group.reduce((sum, i) => sum + i.longitude, 0) /
                      group.length,
                  ]
                : [issue.latitude, issue.longitude]
            }
            icon={icon}
            eventHandlers={{
              click: () => {
                if (!cluster) onSelect?.(issue)
              },
            }}
          >
            <Popup>
              {cluster ? (
                <FitCluster
                  points={group.map((i) => [i.latitude, i.longitude])}
                />
              ) : (
                <>
                  <strong>{issue.title}</strong>
                  <br />
                  {issue.severity} severity · {issue.status}
                </>
              )}
            </Popup>
          </Marker>
        )
      })}
    </>
  )
}
export default function NeighborhoodMap({
  center,
  zones = [],
  issues = [],
  hotspots = [],
  health,
  point,
  onPin,
  onSelect,
  compact = false,
  schematic = false,
}: {
  center: Point
  zones?: Zone[]
  issues?: Issue[]
  hotspots?: Hotspot[]
  health?: Record<string, Health>
  point?: Point
  onPin?: (point: Point) => void
  onSelect?: (issue: Issue) => void
  compact?: boolean
  schematic?: boolean
}) {
  const [zoom, setZoom] = useState(15)
  return (
    <div className={'map-shell ' + (compact ? 'compact-map' : '')}>
      <MapContainer
        center={center}
        zoom={15}
        attributionControl={false}
        minZoom={12}
        maxZoom={19}
        scrollWheelZoom={!compact}
        aria-label="Neighborhood issue map"
      >
        {schematic && (
          <>
            <GeoJSON
              data={roads as FeatureCollection}
              style={{ color: '#b9cecf', weight: 8 }}
              interactive={false}
            />
            <GeoJSON
              data={roads as FeatureCollection}
              style={{ color: '#fbfdff', weight: 5 }}
              interactive={false}
            />
          </>
        )}
        {hotspots.map((h) => (
          <Circle
            key={h.id}
            center={[h.latitude, h.longitude]}
            radius={h.radius_m}
            pathOptions={{
              color: h.category ? '#d97706' : '#0f9c87',
              fillOpacity: 0.15,
              weight: 2,
            }}
          >
            <Popup>
              {h.category || 'Mixed civic issues'} · {h.issue_ids.length}{' '}
              distinct unresolved issues
            </Popup>
          </Circle>
        ))}
        <MapEvents onPin={onPin} onZoom={setZoom} />
        {zones.map((zone) => (
          <Polygon
            key={zone.id}
            positions={zone.boundary}
            interactive={!onPin}
            pathOptions={{
              color: '#4187d7',
              weight: 1.4,
              dashArray: '6 5',
              fillColor:
                (health?.[zone.id]?.score ?? 100) < 75 ? '#e69a50' : '#52bda9',
              fillOpacity: 0.11,
            }}
          >
            {!onPin && (
              <Tooltip direction="center" permanent className="zone-name">
                {zone.name}
                {health?.[zone.id] ? ' · ' + health[zone.id].score : ''}
              </Tooltip>
            )}
          </Polygon>
        ))}
        <MarkerLayer issues={issues} zoom={zoom} onSelect={onSelect} />
        {point && <SelectedPin point={point} />}
      </MapContainer>
      {schematic && <span className="map-credit">Fictional street layout</span>}
    </div>
  )
}
