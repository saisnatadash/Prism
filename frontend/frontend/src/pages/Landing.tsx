import { motion, useScroll, useTransform } from 'framer-motion'
import { Link } from 'react-router-dom'
import { useRef } from 'react'
import Nav from '../components/Nav'
import { ArrowRight, Database, GitBranch, ShieldCheck } from 'lucide-react'

const stats = [
  { n: '16', l: 'Reports and feeds replayed in the demo case' },
  { n: '3', l: 'Languages read: English, Hindi, Odia' },
  { n: '3', l: 'Rival hypotheses tested per case' },
  { n: '0', l: 'Findings the system declares as confirmed' },
]

const steps = [
  {
    icon: Database,
    title: 'Connect the evidence',
    body: 'Citizen reports, CPCB readings, IMD rainfall and India-WRIS gauge levels, linked by place and time into one signal-to-evidence graph instead of separate tabs.',
  },
  {
    icon: GitBranch,
    title: 'Build competing hypotheses',
    body: 'PRISM drafts rival explanations for what the data might mean, each one weighed by what actually supports or contradicts it.',
  },
  {
    icon: ShieldCheck,
    title: 'Challenge before you act',
    body: 'The counterfactual engine asks what would change the conclusion, and tells you exactly what evidence is still missing.',
  },
]

function FeatureCard({ icon: Icon, title, body, i }: { icon: typeof Database; title: string; body: string; i: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.55, delay: i * 0.12, ease: [0.22, 1, 0.36, 1] }}
      className="glass rounded-[8px] p-7 flex-1 min-w-[260px] hover:border-[rgba(15,118,110,0.35)] transition-colors"
    >
      <div className="flex items-center gap-3 mb-5">
        <span className="font-mono text-[11px] text-[var(--color-muted)]">0{i + 1}</span>
        <div className="h-px flex-1 bg-[var(--color-border)]" />
        <Icon size={16} className="text-[var(--color-emerald)]" />
      </div>
      <div className="font-display font-semibold text-[19px] mb-2">{title}</div>
      <p className="text-[13.5px] text-[var(--color-muted)] leading-relaxed">{body}</p>
    </motion.div>
  )
}

export default function Landing() {
  const heroRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] })
  const mapY = useTransform(scrollYProgress, [0, 1], [0, 80])
  const heroOpacity = useTransform(scrollYProgress, [0, 1], [1, 0.3])

  return (
    <div className="min-h-screen grain relative">
      <div className="pointer-events-none fixed inset-0 noise-grid opacity-40 z-0" />
      <Nav />

      <div ref={heroRef} className="relative overflow-hidden">
        {/* ambient drifting glows */}
        <div className="absolute -top-20 -left-20 w-[480px] h-[480px] rounded-full bg-[var(--color-emerald)]/10 blur-[100px] drift pointer-events-none" />
        <div className="absolute top-40 right-0 w-[420px] h-[420px] rounded-full bg-[var(--color-teal)]/10 blur-[100px] drift pointer-events-none" style={{ animationDelay: '3s' }} />

        <div className="max-w-[1180px] mx-auto px-6 md:px-10 pt-16 md:pt-24 pb-10 relative">
          <div className="grid lg:grid-cols-[1fr_440px] gap-10 items-start">
            <motion.div style={{ opacity: heroOpacity }}>
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                className="inline-flex items-center gap-2.5 font-mono text-[11px] text-[var(--color-muted)] mb-7 border border-[var(--color-border)] rounded-[3px] px-2.5 py-1"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-emerald)] glow-dot" />
                CASE FILE &middot; MAHANADI SECTOR 4 &middot; ODISHA
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                className="font-display text-[42px] md:text-[58px] font-semibold leading-[1.08] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Environmental crises rarely begin with{' '}
                <span className="italic font-medium text-[var(--color-emerald)]">a complete picture.</span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.22 }}
                className="text-[16px] text-[var(--color-muted)] mt-6 max-w-[560px] leading-relaxed"
              >
                PRISM connects India's environmental evidence, builds competing explanations for
                what the data might mean, and shows exactly what still needs to be verified before
                anyone acts on it.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.34 }}
                className="flex flex-wrap gap-3.5 mt-9"
              >
                <Link
                  to="/reports"
                  className="group flex items-center gap-2 px-5 py-3 rounded-[4px] font-semibold text-[14px] bg-[var(--color-emerald)] text-[#FFFFFF] hover:bg-[var(--color-teal)] transition-colors"
                >
                  Open field reports
                  <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                </Link>
                <Link
                  to="/monitor"
                  className="px-5 py-3 rounded-[4px] font-semibold text-[14px] border border-[var(--color-border)] hover:bg-black/5 transition"
                >
                  Watch the demo replay
                </Link>
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.5 }}
                className="grid grid-cols-2 md:grid-cols-4 gap-3.5 mt-14"
              >
                {stats.map((s, i) => (
                  <motion.div
                    key={s.l}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.55 + i * 0.08 }}
                    className="glass rounded-[6px] p-4"
                  >
                    <div className="font-display text-[28px] font-medium text-[var(--color-emerald)] tabular-nums">{s.n}</div>
                    <div className="text-[11.5px] text-[var(--color-muted)] mt-1 leading-snug">{s.l}</div>
                  </motion.div>
                ))}
              </motion.div>
            </motion.div>

            {/* brand mark panel */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.9, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="relative rounded-[10px] border border-[var(--color-border)] h-[380px] md:h-[440px] overflow-hidden hidden sm:flex items-center justify-center"
              style={{ y: mapY, background: 'linear-gradient(160deg, #F4F4F2, #ECEEEA)' }}
            >
              <div className="noise-grid absolute inset-0 opacity-30" />
              <img
                src="./prism-mark.png"
                alt="PRISM mark — a river running through a signal-connected landscape"
                className="float-slow relative w-[62%] max-w-[260px] drop-shadow-[0_0_60px_rgba(15,118,110,0.25)]"
              />
              <div className="absolute top-4 left-5 font-mono text-[11px] text-[var(--color-muted)]">
                PRISM &middot; signal map
              </div>
              <div className="absolute bottom-4 right-5 font-mono text-[10px] text-[var(--color-muted)]">
                THE SIGNAL BEFORE THE CRISIS
              </div>
            </motion.div>
          </div>
        </div>
      </div>

      {/* plain-words explainer */}
      <div className="max-w-[1180px] mx-auto px-6 md:px-10 pt-6 pb-4 relative">
        <div className="font-mono text-[11px] text-[var(--color-muted)] mb-3">01 &middot; IN PLAIN WORDS</div>
        <h2 className="font-display text-[28px] md:text-[36px] font-medium leading-tight max-w-[760px] mb-10">
          When a river turns foamy, different offices hold different pieces of the answer. PRISM puts them side by side.
        </h2>
        <div className="grid md:grid-cols-3 gap-5">
          {[
            { h: 'The environmental problem', b: 'River pollution, bad air and crop-killing pests start as small, scattered signs: a smell reported by one person, a sensor spike, a dead fish. They sit in different systems, so officers join them by hand, usually after the harm is visible.' },
            { h: 'What PRISM does', b: 'It reads citizen reports (English, Hindi, Odia) and public readings together, lists the possible explanations, and tests each one against the evidence for and against. It then names the one check that would settle it. It never declares an emergency; a human decides.' },
            { h: 'Where the data comes from', b: 'Citizen reports people send in, real public weather and air readings loaded from Open-Meteo, CSV files from CPCB, OSPCB or India-WRIS that you upload, and sensors that push readings over the web. The Demo replay and sample reports are synthetic and always labelled as such.' },
          ].map((c) => (
            <div key={c.h} className="glass rounded-[8px] p-6">
              <div className="font-display font-semibold text-[18px] mb-2 text-[var(--color-emerald)]">{c.h}</div>
              <p className="text-[13.5px] text-[var(--color-muted)] leading-relaxed">{c.b}</p>
            </div>
          ))}
        </div>
      </div>


      {/* five features */}
      <div className="max-w-[1180px] mx-auto px-6 md:px-10 pt-16 pb-4 relative">
        <div className="font-mono text-[11px] text-[var(--color-muted)] mb-3">WHAT YOU CAN USE TODAY</div>
        <h2 className="font-display text-[28px] md:text-[36px] font-medium leading-tight max-w-[760px] mb-10">
          Five working features, each one a page you can open.
        </h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            { n: '1', h: 'Live report intake', b: 'Anyone can send a short report. It is saved with the area and time.', to: '/reports', cta: 'Send a report' },
            { n: '2', h: 'AI report reading', b: 'An AI model reads English, Hindi or Odia reports and turns each into a sign type, severity and English summary. Falls back to simple rules, and says so.', to: '/reports', cta: 'See it read a report' },
            { n: '3', h: 'Pattern detection', b: 'Counts related reports and sensor breaches per area and shows how unlikely the cluster is by chance, with the next check to run.', to: '/reports', cta: 'See area status' },
            { n: '4', h: 'Real data loading', b: 'Loads real public weather and air data, or your own CPCB-style CSV, and flags unusual readings.', to: '/data', cta: 'Load real data' },
            { n: '5', h: 'Live sensor feed', b: 'Sensors push readings to PRISM. Out-of-range readings count as a warning sign in the pattern check.', to: '/sensors', cta: 'Open sensors' },
            { n: '+', h: 'Evidence workspace', b: 'Competing explanations with evidence for and against, and a counterfactual engine that tests each one.', to: '/investigation', cta: 'Open investigation' },
          ].map((f) => (
            <Link key={f.h} to={f.to} className="glass rounded-[8px] p-6 block hover:border-[rgba(15,118,110,0.5)] transition-colors">
              <div className="font-mono text-[11px] text-[var(--color-emerald)] mb-2">FEATURE {f.n}</div>
              <div className="font-display font-semibold text-[18px] mb-2">{f.h}</div>
              <p className="text-[13.5px] text-[var(--color-muted)] leading-relaxed mb-4">{f.b}</p>
              <div className="font-mono text-[11.5px] text-[var(--color-emerald)]">{f.cta} →</div>
            </Link>
          ))}
        </div>
      </div>

      {/* how it works */}
      <div className="max-w-[1180px] mx-auto px-6 md:px-10 py-20 md:py-28">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mb-12 max-w-[640px]"
        >
          <div className="font-mono text-[11px] text-[var(--color-muted)] mb-3">02 &middot; METHOD</div>
          <h2 className="font-display text-[28px] md:text-[36px] font-medium leading-tight">
            From a raw signal to a defensible conclusion, in three steps.
          </h2>
        </motion.div>
        <div className="flex flex-col md:flex-row gap-5">
          {steps.map((s, i) => (
            <FeatureCard key={s.title} {...s} i={i} />
          ))}
        </div>
      </div>

      {/* closing cta */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="max-w-[1180px] mx-auto px-6 md:px-10 pb-24"
      >
        <div className="glass rounded-[10px] p-10 md:p-14 text-center relative overflow-hidden">
          <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-[var(--color-emerald)]/8 blur-[90px] rounded-full pointer-events-none" />
          <h3 className="font-display text-[26px] md:text-[34px] font-medium max-w-[640px] mx-auto leading-tight relative" style={{ textWrap: 'balance' }}>
            India doesn't need more environmental data. It needs a way to act on what it already has.
          </h3>
          <Link
            to="/reports"
            className="inline-flex items-center gap-2 mt-8 px-6 py-3.5 rounded-[4px] font-semibold text-[14px] bg-[var(--color-emerald)] text-[#FFFFFF] hover:bg-[var(--color-teal)] transition-colors relative"
          >
            Open field reports <ArrowRight size={16} />
          </Link>
        </div>
      </motion.div>

      <footer className="border-t border-[var(--color-border)] py-8 text-center text-[12px] text-[var(--color-muted)]">
        PRISM &middot; Environmental Signal-to-Evidence Engine &middot; All case data on this preview is synthetic demonstration data, clearly labelled
      </footer>
    </div>
  )
}
