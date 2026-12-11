import { useCallback, useEffect, useState } from 'react'
import { Radio, Copy, Check } from 'lucide-react'
import Nav from '../components/Nav'
import Pill from '../components/Pill'
import PageHead from '../components/PageHead'
import Sparkline from '../components/Sparkline'
import { sensorApi, API_URL } from '../lib/api'
import type { SensorFeed } from '../lib/api'

const NAMES: Record<string, string> = {
  pH: 'pH', dissolved_oxygen: 'Dissolved oxygen', turbidity: 'Turbidity', conductivity: 'Conductivity', temperature: 'Temperature',
}

const CURL = `curl -X POST ${API_URL}/api/sensors/ingest \\
  -H "Content-Type: application/json" \\
  -d '{"sensor_id":"MY-SENSOR-01","place":"Sector 4","parameter":"pH","value":7.3}'`

function limitText(l: { min: number | null; max: number | null; unit: string } | null) {
  if (!l) return 'no limit set'
  if (l.min !== null && l.max !== null) return `${l.min} to ${l.max} ${l.unit}`
  if (l.min !== null) return `at least ${l.min} ${l.unit}`
  if (l.max !== null) return `at most ${l.max} ${l.unit}`
  return 'no limit set'
}

function ago(iso: string) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return `${s} s ago`
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  return `${Math.floor(s / 3600)} h ago`
}

export default function Sensors() {
  const [feed, setFeed] = useState<SensorFeed | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  const refresh = useCallback(async () => {
    try { setFeed(await sensorApi.latest()); setError(null) }
    catch { setError('Cannot reach the PRISM server yet. The free server can take up to a minute to wake. It keeps retrying.') }
  }, [])

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 3000)
    return () => clearInterval(t)
  }, [refresh])

  async function act(fn: () => Promise<unknown>) {
    setBusy(true)
    try { await fn(); await refresh() } catch { setError('Request failed. Try again.') } finally { setBusy(false) }
  }

  const btn = 'px-3.5 py-2 rounded-[4px] text-[12.5px] font-semibold border border-[var(--color-border)] hover:bg-black/5 disabled:opacity-40'

  return (
    <div className="min-h-screen grain relative">
      <Nav />
      <div className="max-w-[1180px] mx-auto px-6 md:px-10 pt-10 pb-20">
        <PageHead kicker="LIVE SENSORS" title="Sensors send readings in. PRISM checks them against limits and the pattern check.">
          Any water-quality sensor that can send a web request can push readings here. A reading outside its limit is marked
          as a breach, and a breach counts as one more kind of warning sign in the pattern check on the Field reports page.
        </PageHead>

        {error && <div className="mb-6 rounded-[6px] border border-[rgba(180,83,9,0.4)] bg-[rgba(180,83,9,0.07)] px-4 py-3 text-[13px] text-[var(--color-amber)]">{error}</div>}

        <div className="flex flex-wrap gap-2.5 mb-8">
          <button disabled={busy} className={btn} onClick={() => act(() => sensorApi.simulate('normal'))}>Start simulated sensor (normal)</button>
          <button disabled={busy} className={btn} onClick={() => act(() => sensorApi.simulate('spill'))}>Simulate a discharge event</button>
          <button disabled={busy} className={btn} onClick={() => act(sensorApi.clearSim)}>Clear simulated</button>
        </div>

        {feed && feed.sensors.length === 0 && (
          <div className="rounded-[8px] border border-dashed border-[var(--color-border)] p-8 text-[14px] text-[var(--color-muted)] leading-relaxed mb-8">
            No sensor has sent a reading in the last 6 hours. Connect a real sensor using the box below, or press
            “Simulate a discharge event” to see how the page behaves. Simulated sensors are always labelled.
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-5 mb-10">
          {(feed?.sensors ?? []).map((s) => (
            <div key={s.sensor_id} className="glass rounded-[8px] p-5">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <Radio size={15} className={s.online ? 'text-[var(--color-emerald)]' : 'text-[var(--color-muted)]'} />
                <div className="font-display font-semibold text-[17px]">{s.sensor_id}</div>
                <Pill tone={s.online ? 'ok' : 'muted'}>{s.online ? 'online' : 'offline'}</Pill>
                {s.source === 'simulated' && <Pill tone="warn">simulated</Pill>}
              </div>
              <div className="font-mono text-[11px] text-[var(--color-muted)] mb-4">{s.place} · last reading {ago(s.last_seen)}</div>
              <div className="flex flex-col gap-3">
                {s.channels.map((c) => (
                  <div key={c.parameter} className="flex items-center gap-4 border-t border-[var(--color-border)] pt-3">
                    <div className="w-[120px]">
                      <div className="text-[12px] text-[var(--color-muted)]">{NAMES[c.parameter] ?? c.parameter}</div>
                      <div className="font-display text-[22px] leading-tight">{c.value}<span className="text-[12px] text-[var(--color-muted)] ml-1">{c.unit}</span></div>
                    </div>
                    <div className="flex-1 min-w-0"><Sparkline values={c.spark} color={c.status === 'breach' ? '#B91C1C' : '#0F766E'} w={150} /></div>
                    <div className="text-right">
                      <Pill tone={c.status === 'breach' ? 'crit' : 'ok'}>{c.status === 'breach' ? 'out of range' : 'in range'}</Pill>
                      <div className="font-mono text-[10px] text-[var(--color-muted)] mt-1">limit: {limitText(c.limit)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="glass rounded-[8px] p-6">
          <div className="font-mono text-[11px] text-[var(--color-muted)] mb-2">CONNECT YOUR OWN SENSOR</div>
          <p className="text-[13.5px] text-[var(--color-muted)] leading-relaxed mb-4 max-w-[760px]">
            Send one reading per request. Use any area name from the Field reports page so the pattern check can match them. A
            sensor with an ESP32, Arduino with Wi-Fi, or Raspberry Pi can run this call every minute.
            {feed?.ingest_key_required && ' This server needs the X-Sensor-Key header.'}
          </p>
          <pre className="bg-[var(--color-panel-soft)] border border-[var(--color-border)] rounded-[6px] p-4 text-[12px] font-mono overflow-x-auto leading-relaxed">{CURL}</pre>
          <button className={`${btn} mt-3 inline-flex items-center gap-2`} onClick={() => { navigator.clipboard?.writeText(CURL); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>
            {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy command'}
          </button>
        </div>
      </div>
    </div>
  )
}
