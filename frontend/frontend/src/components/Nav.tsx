import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'

const links = [
  { to: '/reports', label: 'Field reports' },
  { to: '/sensors', label: 'Sensors' },
  { to: '/data', label: 'Real data' },
  { to: '/investigation', label: 'Investigation' },
  { to: '/counterfactual', label: 'Counterfactual' },
  { to: '/monitor', label: 'Demo replay' },
]

export default function Nav() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-[var(--color-border)] z-30 bg-[var(--color-bg)]/90 backdrop-blur-md sticky top-0">
      <div className="flex items-center justify-between px-6 md:px-10 py-3.5">
        <Link to="/" className="flex items-center gap-2.5">
          <img src="./prism-mark.png" alt="" className="w-8 h-8 object-contain" />
          <span className="font-display font-semibold text-[17px] tracking-tight">PRISM</span>
        </Link>
        <div className="hidden lg:flex items-center gap-6 font-mono text-[11.5px] uppercase tracking-wide text-[var(--color-muted)]">
          {links.map((l) => (
            <Link key={l.to} to={l.to}
              className={`py-1 border-b-2 transition-colors hover:text-[var(--color-ink)] ${pathname === l.to ? 'text-[var(--color-emerald)] border-[var(--color-emerald)]' : 'border-transparent'}`}>
              {l.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Link to="/reports" className="hidden sm:block text-[13px] font-semibold px-4 py-2 rounded-[4px] bg-[var(--color-emerald)] text-[#FFFFFF] hover:bg-[var(--color-teal)] transition-colors">
            Open field reports
          </Link>
          <button className="lg:hidden p-2 text-[var(--color-ink)]" aria-label="Menu" onClick={() => setOpen(!open)}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {open && (
        <div className="lg:hidden px-6 pb-4 flex flex-col gap-1 font-mono text-[12.5px] uppercase tracking-wide">
          {links.map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)}
              className={`py-2.5 border-t border-[var(--color-border)] ${pathname === l.to ? 'text-[var(--color-emerald)]' : 'text-[var(--color-muted)]'}`}>
              {l.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
