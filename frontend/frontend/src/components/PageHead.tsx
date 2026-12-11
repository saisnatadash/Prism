export default function PageHead({ kicker, title, children }: { kicker: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <div className="font-mono text-[11px] text-[var(--color-muted)] mb-2 tracking-wide">{kicker}</div>
      <h1 className="font-display text-[30px] md:text-[40px] font-medium leading-tight max-w-[820px]">{title}</h1>
      {children && <p className="text-[14px] text-[var(--color-muted)] mt-3 max-w-[740px] leading-relaxed">{children}</p>}
    </div>
  )
}
