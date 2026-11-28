export const categories = [
  'Road Damage',
  'Garbage Accumulation',
  'Streetlight Failure',
  'Water Leakage',
  'Other Infrastructure Issue',
] as const
export const severities = ['Low', 'Medium', 'High', 'Critical'] as const
export const statuses = [
  'Reported',
  'Under Review',
  'Confirmed',
  'Assigned',
  'In Progress',
  'Awaiting Verification',
  'Resolved',
  'Reopened',
] as const
export type Category = (typeof categories)[number]
export type Severity = (typeof severities)[number]
export type Status = (typeof statuses)[number]
export type Language = 'en' | 'te' | 'hi'
export type Point = [number, number]
export type Account = {
  id: string
  display_name: string
  preferred_language: Language
  role: 'citizen' | 'reviewer'
}
export type Config = {
  demo: boolean
  reviewer_demo: boolean
  ai: 'local' | 'manual'
}
export type Zone = { id: string; name: string; boundary: Point[] }
export type Neighborhood = Zone & { description: string }
export type Health = {
  score: number
  covered_issues: number
  coverage: string
  explanation: string
  contributions: Record<string, number>
  category_scores: Record<string, number>
  main_issues: string[]
  open_count: number
  version: string
}
export type HealthData = Health & {
  zones: Record<string, Health>
  history: { score: number; calculated_at: string }[]
}
export type Issue = {
  id: string
  title: string
  description: string
  neighborhood_id: string
  zone_id: string | null
  status: Status
  landmark: string
  latitude: number
  longitude: number
  category: Category
  severity: Severity
  report_count: number
  independent_reports: number
  support_count: number
  cost: number
  synthetic: boolean
  created_at: string
}
export type Evidence = {
  id: string
  before_image_path: string | null
  after_image_path: string
  review_status: string
  review_reason: string | null
  created_at: string
  ai_assessment_json: {
    source: string
    assessment: string
    visible_changes: string
    uncertainty: string
  }
}
export type Detail = Issue & {
  photos: string[]
  evidence: Evidence[]
  supported: boolean
  following: boolean
}
export type History = {
  id: string
  previous_status: Status | null
  new_status: Status
  change_reason: string
  created_at: string
}
export type Priority = {
  id: string
  title: string
  category: Category
  landmark: string
  severity: Severity
  cost: number
  benefit: number
  confidence: string
  reason: string
}
export type Plan = {
  selected: Priority[]
  excluded: Priority[]
  modeled_improvement: number
  total_cost: number
  remaining_budget: number
  benefit: number
  explanation: string
}
export type Simulation = {
  baseline: Health
  simulated: Health
  improvement: number
  selected: { id: string; title: string; category: Category; cost: number }[]
  total_cost: number
  budget: number | null
  remaining_budget: number | null
  feasible: boolean
  resolved_count: number
  category_changes: Record<string, number>
  assumptions: string
}
export type Saved = {
  id: string
  name: string
  baseline_score: number
  simulated_score: number
  assumptions_json: Simulation
}
export type Notice = {
  id: string
  issue_id: string
  message: string
  read_at: string | null
  created_at: string
}
export type MyReport = {
  id: string
  issue_id: string
  title: string
  status: Status
  original_description: string
  image_path: string | null
  created_at: string
}
export type Overview = {
  total: number
  total_reports: number
  critical: number
  average_resolution_days: number | null
  illustrative_resolved_cost: number
  open: number
  resolved: number
  high_priority: number
  grouped_reports: number
  health: Health
  categories: Record<string, number>
  most_reported_categories: Record<string, number>
  statuses: Record<string, number>
  priorities: Priority[]
  resolution_trend?: { date: string; count: number }[]
}
export type Analysis = {
  analysis_id: string
  source: string
  message: string
  result: { category: Category; confidence: number } | null
}
export type Draft = {
  title: string
  description: string
  source: 'template'
  department: string
  suggested_severity: Severity
  severity_factors: string[]
}
export type Hotspot = {
  id: string
  category: Category | null
  latitude: number
  longitude: number
  radius_m: number
  issue_ids: string[]
}
export type Match = {
  id: string
  title: string
  distance_m: number
  similarity: number
  report_count: number
  support_count: number
  explanation: string
}

const configured = import.meta.env.VITE_API_URL
const base =
  configured &&
  /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/.test(configured)
    ? configured.replace(/\/$/, '')
    : ''
export let token = sessionStorage.getItem('civic-token') || ''
export function setToken(value: string) {
  token = value
  if (value) sessionStorage.setItem('civic-token', value)
  else sessionStorage.removeItem('civic-token')
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
async function request(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers)
  if (token) headers.set('Authorization', 'Bearer ' + token)
  if (options.body && !(options.body instanceof FormData))
    headers.set('Content-Type', 'application/json')
  const response = await fetch(base + '/api' + path, { ...options, headers })
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null)
    const detail =
      payload && typeof payload === 'object' && 'detail' in payload
        ? payload.detail
        : null
    throw new ApiError(
      response.status,
      typeof detail === 'string'
        ? detail
        : response.status === 422
          ? 'Check the submitted fields and try again.'
          : 'Request failed. Please try again.',
    )
  }
  return response
}
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await request(path, options)
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>)
}
export async function getBlob(path: string, signal?: AbortSignal) {
  return (
    await request('/images/' + encodeURIComponent(path), { signal })
  ).blob()
}
export const post = <T>(path: string, body: object) =>
  api<T>(path, { method: 'POST', body: JSON.stringify(body) })
export const patch = <T>(path: string, body: object) =>
  api<T>(path, { method: 'PATCH', body: JSON.stringify(body) })
export function upload<T>(path: string, photo: File) {
  const form = new FormData()
  form.append('photo', photo)
  return api<T>(path, { method: 'POST', body: form })
}
export const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)
export const date = (value: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(
    new Date(value),
  )
export function download(text: string, name: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: 'text/plain;charset=utf-8' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
