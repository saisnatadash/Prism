// Thin API client. If VITE_API_URL is set and reachable, PRISM talks to the
// live FastAPI backend. Otherwise it falls back to the bundled demo dataset
// so the UI is always inspectable even as a backend-less static deploy.

import { DATASETS, INVESTIGATION, GRAPH_NODES, GRAPH_EDGES } from '../data/demo'
import type { SourceDataset, Investigation, GraphNode, GraphEdge } from '../data/types'

export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) || 'https://prism-backend-ntwj.onrender.com').replace(/\/$/, '')

async function tryFetch<T>(path: string): Promise<T | null> {
  if (!API_URL) return null
  try {
    const res = await fetch(`${API_URL}${path}`, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

export async function getDatasets(): Promise<{ data: SourceDataset[]; live: boolean }> {
  const live = await tryFetch<SourceDataset[]>('/api/datasets')
  return live ? { data: live, live: true } : { data: DATASETS, live: false }
}

export async function getInvestigation(id: string): Promise<{ data: Investigation; live: boolean }> {
  const live = await tryFetch<Investigation>(`/api/investigations/${id}`)
  return live ? { data: live, live: true } : { data: INVESTIGATION, live: false }
}

export async function getGraph(id: string): Promise<{ nodes: GraphNode[]; edges: GraphEdge[]; live: boolean }> {
  const live = await tryFetch<{ nodes: GraphNode[]; edges: GraphEdge[] }>(`/api/investigations/${id}/graph`)
  return live ? { ...live, live: true } : { nodes: GRAPH_NODES, edges: GRAPH_EDGES, live: false }
}

export async function challengeHypothesis(investigationId: string, hypothesisId: string) {
  const live = await tryFetch(`/api/investigations/${investigationId}/hypotheses/${hypothesisId}/challenge`)
  return live
}


// ---- Field reports (real backend only, no demo fallback) ----
export interface FieldReport {
  id: number
  text: string
  place: string
  source: 'citizen' | 'sample'
  reported_at: string
  language: 'EN' | 'HI' | 'OR' | 'OTHER'
  signal_type: 'smell' | 'foam_discoloration' | 'dead_fish' | 'livestock_illness' | 'noise'
  severity: number
  summary_en: string
  extractor: 'openai' | 'rules'
  extractor_note: string
}

export interface PlacePattern {
  place: string
  total_reports: number
  relevant_reports: number
  signal_types: string[]
  sensor_breaches: number
  normal_rate_per_day: number
  chance_probability: number
  surprise_score: number
  state: 'none' | 'normal' | 'emerging' | 'high'
  next_check: string | null
}

export interface Patterns {
  window_hours: number
  baseline_relevant_per_place_per_day: number
  baseline_note: string
  baseline_kind: 'measured' | 'assumed'
  method: string
  lead_place: string | null
  places: PlacePattern[]
  extractor_available: { openai: boolean }
}

export interface Hypothesis {
  id: string
  name: string
  likelihood: 'high' | 'medium' | 'low'
  supports: string[]
  against: string[]
  next_check: string
}
export interface Explanation {
  place: string
  drafted_by: 'ai' | 'rules'
  model?: string
  note?: string
  hypotheses: Hypothesis[]
  evidence_counts: { reports: number; sensor_breaches: number; unusual_readings: number }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { ...init, signal: AbortSignal.timeout(65000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as T
}

export const fieldApi = {
  reports: () => call<FieldReport[]>('/api/field/reports?limit=40'),
  patterns: () => call<Patterns>('/api/field/patterns'),
  explain: (place: string) => call<Explanation>(`/api/field/explain?place=${encodeURIComponent(place)}`),
  submit: (text: string, place: string) =>
    call<FieldReport>('/api/field/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, place }),
    }),
  loadSample: () => call<{ inserted: number }>('/api/field/sample', { method: 'POST' }),
  clearSample: () => call<{ deleted: number }>('/api/field/sample', { method: 'DELETE' }),
}


// ---- Real data loading ----
export interface DataSeries {
  source: string
  station: string
  parameter: string
  unit: string
  n: number
  min: number
  max: number
  mean: number
  last: number
  last_at: string
  anomalies: { at: string; value: number; z: number }[]
  spark: number[]
}
export interface DataSummary {
  total_readings: number
  sources: string[]
  series: DataSeries[]
  method: string
}

async function callErr<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { ...init, signal: AbortSignal.timeout(65000) })
  if (!res.ok) {
    let msg = `HTTP ${res.status}`
    try { msg = (await res.json()).detail ?? msg } catch { /* keep default */ }
    throw new Error(msg)
  }
  return (await res.json()) as T
}

export const dataApi = {
  summary: () => callErr<DataSummary>('/api/data/summary'),
  loadReal: () => callErr<{ inserted: number }>('/api/data/load-real', { method: 'POST' }),
  upload: (name: string, csv: string) =>
    callErr<{ inserted: number; warnings: string[] }>('/api/data/upload', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, csv }),
    }),
  template: () => callErr<{ csv: string }>('/api/data/template'),
  clear: () => callErr<{ deleted: number }>('/api/data', { method: 'DELETE' }),
}

// ---- Live sensors ----
export interface SensorChannel {
  parameter: string
  unit: string
  value: number
  status: 'ok' | 'breach'
  limit: { min: number | null; max: number | null; unit: string } | null
  spark: number[]
  breaches_6h: number
}
export interface Sensor {
  sensor_id: string
  place: string
  source: 'live' | 'simulated'
  last_seen: string
  online: boolean
  channels: SensorChannel[]
}
export interface SensorFeed {
  sensors: Sensor[]
  ingest_key_required: boolean
}

export const sensorApi = {
  latest: () => callErr<SensorFeed>('/api/sensors/latest'),
  simulate: (mode: 'normal' | 'spill') => callErr<{ inserted: number }>(`/api/sensors/simulate?mode=${mode}`, { method: 'POST' }),
  clearSim: () => callErr<{ deleted: number }>('/api/sensors/simulated', { method: 'DELETE' }),
}
