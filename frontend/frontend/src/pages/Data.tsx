import { useCallback, useEffect, useRef, useState } from 'react'
import { Upload, Download, CloudDownload } from 'lucide-react'
import Nav from '../components/Nav'
import Pill from '../components/Pill'
import PageHead from '../components/PageHead'
import Sparkline from '../components/Sparkline'
import { dataApi } from '../lib/api'
import type { DataSummary } from '../lib/api'

const LABEL: Record<string, string> = {
  rainfall_mm: 'Rainfall', temperature_c: 'Temperature', pm2_5_modelled: 'PM2.5 (modelled)',
}

export default function Data() {
  const [sum, setSum] = useState<DataSummary | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const refresh = useCallback(async () => {
    try { setSum(await dataApi.summary()) }
    catch { setMsg({ tone: 'err', text: 'Cannot reach the PRISM server yet. The free server can take up to a minute to wake.' }) }
  }, [])
  useEffect(() => { refresh() }, [refresh])

  async function run(label: string, fn: () => Promise<{ inserted?: number; deleted?: number; warnings?: string[] }>) {
    setBusy(true); setMsg({ tone: 'ok', text: `${label}…` })
    try {
      const r = await fn()
      const n = r.inserted ?? r.deleted ?? 0
      setMsg({ tone: 'ok', text: `${label}: ${n} readings.${r.warnings?.length ? ' ' + r.warnings.join(' ') : ''}` })
      await refresh()
    } catch (e) {
      setMsg({ tone: 'err', text: e instanceof Error ? e.message : 'Failed.' })
    } finally { setBusy(false) }
  }

  async function onFile(f: File | undefined) {
    if (!f) return
    const text = await f.text()
    run(`Loaded ${f.name}`, () => dataApi.upload(f.name, text))
    if (fileRef.current) fileRef.current.value = ''
  }

  async function downloadTemplate() {
    const { csv } = await dataApi.template()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = 'prism_data_template.csv'
    a.click()
  }

  const btn = 'inline-flex items-center gap-2 px-3.5 py-2 rounded-[4px] text-[12.5px] font-semibold border border-[var(--color-border)] hover:bg-black/5 disabled:opacity-40'
  const flagged = (sum?.series ?? []).filter((s) => s.anomalies.length > 0)

  return (
    <div className="min-h-screen grain relative">
      <Nav />
      <div className="max-w-[1180px] mx-auto px-6 md:px-10 pt-10 pb-20">
        <PageHead kicker="REAL DATA" title="Load real readings and let PRISM flag what looks unusual.">
          Pull the last 7 days of public weather and air data for four Odisha locations, or upload a file you downloaded
          from CPCB, OSPCB or India-WRIS. PRISM keeps the source with every reading and flags points that are far outside the
          normal range of that series.
        </PageHead>

        <div className="flex flex-wrap gap-2.5 mb-3">
          <button disabled={busy} className={`${btn} !bg-[var(--color-emerald)] !text-[#FFFFFF] !border-transparent`} onClick={() => run('Loaded public data', dataApi.loadReal)}>
            <CloudDownload size={14} /> Load real data (Open-Meteo, last 7 days)
          </button>
          <button disabled={busy} className={btn} onClick={() => fileRef.current?.click()}><Upload size={14} /> Upload CSV file</button>
          <button className={btn} onClick={downloadTemplate}><Download size={14} /> Download CSV template</button>
          <button disabled={busy} className={btn} onClick={() => run('Cleared', dataApi.clear)}>Clear loaded data</button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <p className="text-[11.5px] text-[var(--color-muted)] leading-snug max-w-[760px] mb-6">
          Open-Meteo gives rainfall and temperature from weather analyses and a modelled PM2.5 value, not a ground station reading.
          CSV columns: station, parameter, value, unit, recorded_at.
        </p>

        {msg && <div className={`mb-6 rounded-[6px] border px-4 py-3 text-[13px] ${msg.tone === 'err' ? 'border-[rgba(185,28,28,0.4)] text-[var(--color-coral)] bg-[rgba(185,28,28,0.06)]' : 'border-[var(--color-border)] text-[var(--color-muted)]'}`}>{msg.text}</div>}

        <div className="grid sm:grid-cols-3 gap-3 mb-8">
          {[
            ['Readings loaded', String(sum?.total_readings ?? 0)],
            ['Sources', sum && sum.sources.length ? sum.sources.join(', ') : 'none yet'],
            ['Series flagged', String(flagged.length)],
          ].map(([k, v]) => (
            <div key={k} className="glass rounded-[6px] p-4">
              <div className="font-mono text-[11px] text-[var(--color-muted)] mb-1">{k.toUpperCase()}</div>
              <div className="font-display text-[22px] break-words">{v}</div>
            </div>
          ))}
        </div>

        {sum && sum.series.length === 0 && (
          <div className="rounded-[8px] border border-dashed border-[var(--color-border)] p-8 text-[14px] text-[var(--color-muted)]">
            Nothing loaded yet. Press “Load real data” to fetch live public readings.
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-4">
          {(sum?.series ?? []).map((s) => (
            <div key={`${s.source}-${s.station}-${s.parameter}`} className={`glass rounded-[8px] p-5 ${s.anomalies.length ? 'border-[rgba(180,83,9,0.45)]' : ''}`}>
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <div className="font-display font-semibold text-[16px]">{s.station}</div>
                  <div className="text-[12.5px] text-[var(--color-muted)]">{LABEL[s.parameter] ?? s.parameter}</div>
                </div>
                <Pill tone={s.anomalies.length ? 'warn' : 'ok'}>{s.anomalies.length ? `${s.anomalies.length} unusual` : 'normal range'}</Pill>
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-display text-[24px] leading-tight">{s.last}<span className="text-[12px] text-[var(--color-muted)] ml-1">{s.unit}</span></div>
                  <div className="font-mono text-[10.5px] text-[var(--color-muted)]">min {s.min} · mean {s.mean} · max {s.max} · n {s.n}</div>
                </div>
                <Sparkline values={s.spark} color={s.anomalies.length ? '#B45309' : '#0F766E'} />
              </div>
              {s.anomalies.length > 0 && (
                <div className="mt-3 pt-3 border-t border-[var(--color-border)] text-[12px] text-[var(--color-muted)] leading-snug">
                  Highest: {s.anomalies[s.anomalies.length - 1].value} {s.unit} on {new Date(s.anomalies[s.anomalies.length - 1].at).toLocaleString()} ({s.anomalies[s.anomalies.length - 1].z} standard steps from normal).
                </div>
              )}
              <div className="font-mono text-[10px] text-[var(--color-muted)] mt-3">source: {s.source}</div>
            </div>
          ))}
        </div>
        {sum && sum.series.length > 0 && <p className="text-[11.5px] text-[var(--color-muted)] mt-6 max-w-[760px] leading-snug">{sum.method}</p>}
      </div>
    </div>
  )
}
