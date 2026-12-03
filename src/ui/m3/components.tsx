import { useEffect, useRef, useState, type ReactNode } from 'react'
import { t } from '../../i18n'
import { Icon, type IconName } from './Icon'

/** Small top app bar (64 dp); surface container tint once the page scrolls (OnScroll). */
export function TopBar({ title, onBack, backLabel, actions, large = false }: { title: ReactNode; onBack?: () => void; backLabel?: string; actions?: ReactNode; large?: boolean }) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return (
    <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
      <div className="row">
        {onBack && <button className="icon-btn" aria-label={backLabel ?? t('common.back')} onClick={onBack}><Icon name="arrow_back" /></button>}
        <h1 className={large ? 'headline-m emph' : 'title-l'}>{title}</h1>
        {actions}
      </div>
    </header>
  )
}

export function NavBar({ current, onNavigate }: { current: 'today' | 'notebook'; onNavigate: (t: 'today' | 'notebook') => void }) {
  const items: Array<{ id: 'today' | 'notebook'; label: string; icon: IconName; iconOn: IconName }> = [
    { id: 'today', label: t('nav.today'), icon: 'home', iconOn: 'home-fill' },
    { id: 'notebook', label: t('nav.notebook'), icon: 'book', iconOn: 'book-fill' },
  ]
  return (
    <nav className="navbar" aria-label={t('nav.main')}>
      <div className="items">
        {items.map((it) => (
          <button key={it.id} aria-current={current === it.id ? 'page' : undefined} onClick={() => onNavigate(it.id)}>
            <span className="indicator"><Icon name={current === it.id ? it.iconOn : it.icon} /></span>
            <span className="label-m">{it.label}</span>
          </button>
        ))}
      </div>
    </nav>
  )
}

/** M3 dialog (native <dialog>: focus trapped, Escape / back closes). */
export function Dialog({ open, onClose, icon, title, children, actions }: { open: boolean; onClose: () => void; icon?: IconName; title: string; children?: ReactNode; actions: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className="m3-dialog" onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose() }} aria-labelledby="dlg-title">
      {open && (
        <>
          {icon && <div className="dialog-icon"><Icon name={icon} /></div>}
          <h2 id="dlg-title" className="headline-s">{title}</h2>
          {children && <div className="body body-m">{children}</div>}
          <div className="actions">{actions}</div>
        </>
      )}
    </dialog>
  )
}

/** Linear indicator (track + stop indicator). */
export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <span className="active" style={{ width: `${pct}%` }} />
      {pct < 100 && <span className="track" />}
    </div>
  )
}
