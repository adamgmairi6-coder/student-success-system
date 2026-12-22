import React, { useEffect, useRef } from 'react'
import {
  ArrowRight, BarChart3, BookOpen, CalendarDays, ChartColumnIncreasing, Check,
  Circle, CircleCheck, Flame, GraduationCap, LayoutDashboard, Sparkles, Star, Target, Timer
} from 'lucide-react'
import { watchPreview } from './previewMotion.js'

const rail = [
  ['Dashboard', LayoutDashboard], ['Planner', CalendarDays], ['Tasks', CircleCheck],
  ['Grades', ChartColumnIncreasing], ['Focus', Timer]
]

function ProgressRing({ percent }) {
  return (
    <div className="preview-card preview-progress">
      <b>Study progress</b>
      <div className="preview-ring">
        <svg viewBox="0 0 104 104" aria-hidden="true">
          <defs>
            <linearGradient id="preview-arc" x1="0" y1="0" x2="1" y2="1">
              <stop stopColor="#af65ff" />
              <stop offset="1" stopColor="#6929e6" />
            </linearGradient>
          </defs>
          <circle cx="52" cy="52" r="45" fill="none" stroke="#eee6ff" strokeWidth="9" />
          {percent > 0 && <circle cx="52" cy="52" r="45" fill="none" stroke="url(#preview-arc)"
            strokeWidth="9" strokeLinecap="round" pathLength="100" strokeDasharray={percent + ' 100'}
            transform="rotate(-90 52 52)" />}
        </svg>
        <strong>{percent}%</strong>
      </div>
      <small>Task completion</small>
    </div>
  )
}

export default function DashboardPreview({ tasks, percent, go }) {
  const stage = useRef(null)
  const screen = useRef(null)
  useEffect(() => watchPreview(stage.current, screen.current), [])

  return (
    <div className="hero-preview" ref={stage}>
      <div className="preview-shell" ref={screen}>
        <div className="preview-rail">
          <GraduationCap size={28} aria-hidden="true" />
          {rail.map(([label, Icon]) =>
            <button key={label} onClick={() => go(label)}><Icon size={15} />{label}</button>
          )}
          <button className="rail-bottom" onClick={() => go('Pricing')}><Star size={14} />Premium</button>
        </div>
        <div className="preview-main">
          <h3>Good morning, student 👋</h3>
          <p>Let's make today productive.</p>
          <div className="preview-stats">
            <div><CalendarDays />This week<b>{tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}</b></div>
            <div><BarChart3 />Progress<b>{percent}%</b></div>
            <div><Flame />Focus<b>Build a habit</b></div>
          </div>
          <div className="preview-grid">
            <div className="preview-card preview-plan">
              <b>Today's plan</b>
              {tasks.slice(0, 3).map(task => (
                <div className="preview-task" key={task.id}>
                  {task.done ? <Check size={14} /> : <Circle size={14} />}
                  <span title={task.title}>{task.title}</span>
                </div>
              ))}
              {!tasks.length && <small>No tasks here yet.</small>}
              <button onClick={() => go('Tasks')}>Open tasks <ArrowRight size={13} /></button>
            </div>
            <ProgressRing percent={percent} />
            <button className="preview-card preview-copilot" onClick={() => go('AI Copilot')}>
              <Sparkles size={24} /><b>AI Copilot</b>
              <span>Smart study assistance</span>
              <small>Notes to cards <ArrowRight size={12} /></small>
            </button>
          </div>
          <div className="preview-small">
            <button onClick={() => go('Exams')}><BookOpen /><b>Exam preparation</b><small>Build good habits</small></button>
            <button onClick={() => go('Grades')}><Target /><b>Grade calculator</b><small>Set a realistic target</small></button>
          </div>
        </div>
      </div>
    </div>
  )
}
