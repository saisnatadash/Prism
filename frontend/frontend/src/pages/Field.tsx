import { useCallback, useEffect, useState } from 'react'
import { Send, RefreshCw } from 'lucide-react'
import Nav from '../components/Nav'
import Pill from '../components/Pill'
import { fieldApi } from '../lib/api'
import type { Explanation, FieldReport, Patterns, PlacePattern } from '../lib/api'

const PLACES = ['Sector 4', 'Sector 2', 'Ward 12', 'Ward 7', 'Ward 9', 'Kharavela Nagar']

const TYPE_LABEL: Record<string, string> = {
  smell: 'Unusual smell',
  foam_discoloration: 'Foam or discoloured water',
  dead_fish: 'Dead fish',
  livestock_illness: 'Livestock illness',
  noise: 'Routine, no warning sign',
}
const STATE_LABEL: Record<PlacePattern['state'], string> = {
  none: 'No reports',
  normal: 'Normal activity',
  emerging: 'Emerging signal',
  high: 'High confidence',
}
const stateTone = (s: PlacePattern['state']) => (s === 'high' ? 'crit' : s === 'emerging' ? 'warn' : s === 'normal' ? 'ok' : 'muted') as 'crit' | 'warn' | 'ok' | 'muted'

function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  return `${Math.floor(m / 60)} h ${m % 60} min ago`
}

function ExtractBadge({ r }: { r: FieldReport }) {
  return r.extractor === 'openai'
    ? <Pill tone="ok">Read by AI ({r.extractor_note})</Pill>
    : <Pill tone="muted">Read by rules{r.extractor_note ? ` · ${r.extractor_note}` : ''}</Pill>
}

export default function Field() {
  const [reports, setReports] = useState<FieldReport[]>([])
  const [patterns, setPatterns] = useState<Patterns | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [place, setPlace] = useState(PLACES[0])
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState<FieldReport | null>(null)
  const [firstLoad, setFirstLoad] = useState(true)
  const [why, setWhy] = useState<Explanation | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [r, p] = await Promise.all([fieldApi.reports(), fieldApi.patterns()])
      setReports(r)
      setPatterns(p)
      setError(null)
      const leadName = p.lead_place
      if (leadName) fieldApi.explain(leadName).then(setWhy).catch(() => setWhy(null))
      else setWhy(null)
    } catch {
      setError('Cannot reach the PRISM server yet. The free server sleeps when idle and can take up to a minute to wake. It will keep retrying.')
    } finally {
      setFirstLoad(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 5000)
    return () => clearInterval(t)
  }, [refresh])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (text.trim().length < 3 || busy) return
    setBusy(true)
    try {
      const r = await fieldApi.submit(text.trim(), place)
      setLast(r)
      setText('')
      await refresh()
    } catch {
      setError('Could not send the report. The server may be waking up. Try again in a few seconds.')
    } finally {
      setBusy(false)
    }
  }

  async function act(fn: () => Promise<unknown>) {
    setBusy(true)
    try { await fn(); await refresh() } catch { setError('Request failed. Try again.') } finally { setBusy(false) }
  }

  const lead = patterns?.places.find((p) => p.place === patterns.lead_place)

  return (
    <div className="min-h-screen grain relative">
      <Nav />
      <div className="max-w-[1180px] mx-auto px-6 md:px-10 pt-10 pb-20">
        <div className="font-mono text-[11px] text-[var(--color-muted)] mb-2">FIELD REPORTS &middot; LIVE</div>
        <h1 className="font-display text-[30px] md:text-[40px] font-medium leading-tight max-w-[820px]">
          Send a report. PRISM reads it, stores it, and checks whether a pattern is forming.
        </h1>
        <p className="text-[14px] text-[var(--color-muted)] mt-3 max-w-[720px] leading-relaxed">
          Reports can be in English, Hindi or Odia. Everything you send is saved on the server and counted toward the
          pattern check below. Reports marked <span className="text-[var(--color-ink)]">sample</span> are labelled
          examples, not real people.
        </p>

        {error && (
          <div className="mt-6 rounded-[6px] border border-[rgba(180,83,9,0.4)] bg-[rgba(180,83,9,0.07)] px-4 py-3 text-[13px] text-[var(--color-amber)] flex items-center gap-3">
            <RefreshCw size={14} className="animate-spin shrink-0" /> {error}
          </div>
        )}

        {/* pattern banner */}
        <div className={`mt-8 rounded-[8px] border px-5 py-4 ${lead ? 'border-[rgba(185,28,28,0.45)] bg-[rgba(185,28,28,0.06)]' : 'border-[var(--color-border)] glass'}`}>
          <div className="font-mono text-[11px] text-[var(--color-muted)] mb-1">PATTERN CHECK &middot; LAST {patterns?.window_hours ?? 6} HOURS</div>
          <div className="font-display text-[19px]">
            {firstLoad ? 'Connecting to the server…'
              : lead ? `${lead.place}: ${lead.relevant_reports} related signals (reports and sensor breaches), ${lead.signal_types.length} kinds of sign. ${lead.state === 'high' ? 'High-confidence emerging event.' : 'Emerging signal.'}`
              : 'No unusual pattern. Reports so far look like normal background chatter.'}
          </div>
          {lead?.next_check && (
            <div className="text-[13px] text-[var(--color-muted)] mt-2 leading-relaxed">
              <span className="font-mono text-[11px] text-[var(--color-emerald)] mr-2">NEXT BEST CHECK</span>{lead.next_check}
            </div>
          )}
        </div>

        {lead && why && (
          <div className="mt-6 glass rounded-[8px] p-5">
            <div className="flex flex-wrap items-center gap-3 mb-1">
              <div className="font-mono text-[11px] text-[var(--color-muted)]">POSSIBLE CAUSES · {why.place.toUpperCase()}</div>
              {why.drafted_by === 'ai'
                ? <Pill tone="ok">Drafted by AI ({why.model})</Pill>
                : <Pill tone="muted">Drafted by rules · {why.note}</Pill>}
            </div>
            <p className="text-[12.5px] text-[var(--color-muted)] mb-4">
              Ranked from the evidence in this area only ({why.evidence_counts.reports} reports, {why.evidence_counts.sensor_breaches} sensor breaches,
              {' '}{why.evidence_counts.unusual_readings} unusual loaded readings). These are leads to test, not conclusions.
            </p>
            <div className="grid md:grid-cols-2 gap-3">
              {why.hypotheses.map((h) => (
                <div key={h.id} className="rounded-[6px] border border-[var(--color-border)] p-4">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="font-semibold text-[14px] leading-snug">{h.name}</div>
                    <Pill tone={h.likelihood === 'high' ? 'crit' : h.likelihood === 'medium' ? 'warn' : 'muted'}>{h.likelihood}</Pill>
                  </div>
                  <ul className="text-[12.5px] leading-snug text-[var(--color-muted)] space-y-1">
                    {h.supports.map((t, i) => <li key={`s${i}`}><span className="text-[var(--color-emerald)] font-semibold">For · </span>{t}</li>)}
                    {h.against.map((t, i) => <li key={`a${i}`}><span className="text-[var(--color-coral)] font-semibold">Against · </span>{t}</li>)}
                  </ul>
                  <div className="text-[12px] mt-2 pt-2 border-t border-[var(--color-border)]"><span className="font-mono text-[10.5px] text-[var(--color-muted)] mr-1.5">NEXT CHECK</span>{h.next_check}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-[400px_1fr] gap-8 mt-8">
          {/* form */}
          <div>
            <form onSubmit={submit} className="glass rounded-[8px] p-5">
              <div className="font-mono text-[11px] text-[var(--color-muted)] mb-3">NEW REPORT</div>
              <label className="block text-[12px] text-[var(--color-muted)] mb-1">Area</label>
              <select value={place} onChange={(e) => setPlace(e.target.value)}
                className="w-full bg-[var(--color-panel-soft)] border border-[var(--color-border)] rounded-[4px] px-3 py-2 text-[14px] mb-4">
                {PLACES.map((p) => <option key={p}>{p}</option>)}
              </select>
              <label className="block text-[12px] text-[var(--color-muted)] mb-1">What did you see, smell or hear?</label>
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={1000}
                placeholder="e.g. Dead fish floating near the downstream bank"
                className="w-full bg-[var(--color-panel-soft)] border border-[var(--color-border)] rounded-[4px] px-3 py-2 text-[14px] resize-none" />
              <button type="submit" disabled={busy || text.trim().length < 3}
                className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-[4px] font-semibold text-[14px] bg-[var(--color-emerald)] text-[#FFFFFF] hover:bg-[var(--color-teal)] disabled:opacity-40 transition-colors">
                <Send size={14} /> {busy ? 'Reading report…' : 'Send report'}
              </button>
              <p className="text-[11.5px] text-[var(--color-muted)] mt-3 leading-snug">
                Only the area (not exact location) and your text are stored. No name or phone number.
              </p>
            </form>

            {last && (
              <div className="glass rounded-[8px] p-5 mt-5 border-[rgba(15,118,110,0.35)]">
                <div className="font-mono text-[11px] text-[var(--color-emerald)] mb-2">WHAT PRISM UNDERSTOOD</div>
                <div className="text-[14px] mb-2">{last.summary_en}</div>
                <div className="flex flex-wrap gap-2 mb-2">
                  <Pill tone={last.signal_type === 'noise' ? 'muted' : 'warn'}>{TYPE_LABEL[last.signal_type]}</Pill>
                  <Pill>Severity {last.severity} of 3</Pill>
                  <Pill>Language {last.language}</Pill>
                </div>
                <ExtractBadge r={last} />
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button disabled={busy} onClick={() => act(fieldApi.loadSample)}
                className="px-3.5 py-2 rounded-[4px] text-[12.5px] font-semibold border border-[var(--color-border)] hover:bg-black/5 disabled:opacity-40">
                Load 9 sample reports
              </button>
              <button disabled={busy} onClick={() => act(fieldApi.clearSample)}
                className="px-3.5 py-2 rounded-[4px] text-[12.5px] font-semibold border border-[var(--color-border)] hover:bg-black/5 disabled:opacity-40">
                Clear samples
              </button>
            </div>
            <p className="text-[11.5px] text-[var(--color-muted)] mt-2 leading-snug">
              Samples are labelled examples that go through the same reading and pattern code as real reports.
            </p>
          </div>

          {/* right column */}
          <div>
            <div className="font-mono text-[11px] text-[var(--color-muted)] mb-3">AREA STATUS</div>
            <div className="grid sm:grid-cols-2 gap-3">
              {(patterns?.places ?? []).map((p) => (
                <div key={p.place} className="glass rounded-[6px] p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="font-display font-semibold text-[16px]">{p.place}</div>
                    <Pill tone={stateTone(p.state)}>{STATE_LABEL[p.state]}</Pill>
                  </div>
                  <div className="font-mono text-[11px] text-[var(--color-muted)]">
                    {p.total_reports} report{p.total_reports === 1 ? '' : 's'} · {p.relevant_reports} related
                    {p.sensor_breaches > 0 && <> · {p.sensor_breaches} sensor breach{p.sensor_breaches > 1 ? 'es' : ''}</>}
                    {p.relevant_reports > 0 && <> · surprise {p.surprise_score}</>}
                  </div>
                </div>
              ))}
            </div>
            {patterns && (
              <p className="text-[11.5px] text-[var(--color-muted)] mt-3 leading-snug">
                How it works: for each area PRISM counts related reports in the window and works out how unlikely that
                count is if the area normally had only about {patterns.baseline_relevant_per_place_per_day} such reports a day.
                A higher surprise score means a less likely coincidence. {patterns.baseline_note}
              </p>
            )}

            <div className="font-mono text-[11px] text-[var(--color-muted)] mt-8 mb-3 flex items-center gap-3">
              REPORTS &middot; UPDATES EVERY 5 SECONDS
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-emerald)] glow-dot" />
            </div>
            <div className="flex flex-col gap-2.5">
              {reports.length === 0 && !firstLoad && (
                <div className="rounded-[6px] border border-dashed border-[var(--color-border)] p-6 text-[13px] text-[var(--color-muted)]">
                  No reports yet. Send one on the left, or load the sample reports.
                </div>
              )}
              {reports.map((r) => (
                <div key={r.id} className="glass rounded-[6px] p-4">
                  <div className="flex flex-wrap items-center gap-2 mb-2 font-mono text-[11px] text-[var(--color-muted)]">
                    <span>{ago(r.reported_at)}</span><span>·</span><span>{r.place}</span><span>·</span><span>{r.language}</span>
                    {r.source === 'sample' && <Pill tone="muted">sample</Pill>}
                    <span className="ml-auto"><Pill tone={r.signal_type === 'noise' ? 'muted' : r.severity >= 3 ? 'crit' : 'warn'}>{TYPE_LABEL[r.signal_type]}</Pill></span>
                  </div>
                  <div className="text-[14px] leading-snug">{r.text}</div>
                  <div className="text-[12.5px] text-[var(--color-muted)] mt-1.5">{r.summary_en}</div>
                  <div className="mt-2"><ExtractBadge r={r} /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
