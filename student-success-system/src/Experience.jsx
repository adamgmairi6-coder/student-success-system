import React, { useEffect, useState, useRef } from 'react'
import { House, LayoutDashboard, CalendarDays, CircleCheck, Timer, Trophy } from 'lucide-react'
import { animateValue, watchSurfaces } from './interactions.js'

export function usePageEffects(root, view, paused) {
  const [reduced, setReduced] = useState(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const still = reduced || paused
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(media.matches)
    media?.addEventListener?.('change', sync)
    return () => media?.removeEventListener?.('change', sync)
  }, [])
  useEffect(() => {
    if (!still) return watchSurfaces(root.current)
  }, [root, view, still])
  return { reduced, still }
}

const destinations = [
  ['Home', House], ['Dashboard', LayoutDashboard], ['Planner', CalendarDays],
  ['Tasks', CircleCheck], ['Focus', Timer]
]
export function MobileNavigation({ view, go }) {
  return (
    <nav className="mobile-dock" aria-label="Quick navigation">
      {destinations.map(([name, Icon]) =>
        <button key={name} aria-current={view === name ? 'page' : undefined} onClick={() => go(name)}>
          <Icon size={20} aria-hidden="true" />{name}
        </button>
      )}
    </nav>
  )
}

export function ProgressMeter({ percent, still, preview = false }) {
  const animated = !still && !!window.requestAnimationFrame
  const [value, setValue] = useState(animated ? 0 : percent)
  const last = useRef(value)
  useEffect(() => animateValue(last.current, percent, next => {
    last.current = next
    setValue(next)
  }, animated ? window : null), [percent, animated])

  const visible = animated ? value : percent
  const semantics = { role: 'progressbar', 'aria-label': 'Task completion', 'aria-valuenow': percent }
  if (!preview) return (
    <div className="donut" style={{ '--progress': visible + '%' }} {...semantics}>
      <span>{visible}%</span>
    </div>
  )
  return (
    <div className="preview-ring" {...semantics}>
      <svg viewBox="0 0 104 104" aria-hidden="true">
        <defs>
          <linearGradient id="preview-arc" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#af65ff" />
            <stop offset="1" stopColor="#6929e6" />
          </linearGradient>
        </defs>
        <circle cx="52" cy="52" r="45" fill="none" stroke="#eee6ff" strokeWidth="9" />
        {visible > 0 && <circle cx="52" cy="52" r="45" fill="none" stroke="url(#preview-arc)"
          strokeWidth="9" strokeLinecap="round" pathLength="100" strokeDasharray={visible + ' 100'}
          transform="rotate(-90 52 52)" />}
      </svg>
      <strong>{visible}%</strong>
    </div>
  )
}

export function Celebration({ notice, clear }) {
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => clear(null), 3900)
    return () => clearTimeout(timer)
  }, [notice, clear])
  return (
    <div className="completion-region" role="status">
      {notice && <div className="completion-toast">
        <Trophy size={24} aria-hidden="true" />
        <div><b>Amazing work!</b><span>You've completed all your tasks!</span></div>
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: 16 }, (_, i) => <i key={i} style={{ '--i': i }} />)}
        </div>
      </div>}
    </div>
  )
}
