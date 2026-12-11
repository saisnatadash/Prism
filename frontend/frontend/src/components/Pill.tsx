type Tone = 'ok' | 'warn' | 'crit' | 'muted'

const toneClasses: Record<Tone, string> = {
  ok: 'text-[var(--color-emerald)] border-[rgba(15,118,110,0.32)] bg-[rgba(15,118,110,0.07)]',
  warn: 'text-[var(--color-amber)] border-[rgba(180,83,9,0.32)] bg-[rgba(180,83,9,0.07)]',
  crit: 'text-[var(--color-coral)] border-[rgba(185,28,28,0.32)] bg-[rgba(185,28,28,0.07)]',
  muted: 'text-[var(--color-muted)] border-[var(--color-border)] bg-transparent',
}

export default function Pill({ children, tone = 'muted' }: { children: React.ReactNode; tone?: Tone }) {
  return (
    <span
      className={`inline-flex items-center font-mono text-[10.5px] px-2 py-[3px] rounded-[3px] border whitespace-nowrap ${toneClasses[tone]}`}
    >
      {children}
    </span>
  )
}
