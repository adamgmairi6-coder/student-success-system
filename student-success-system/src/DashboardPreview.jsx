import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, BarChart3, BookOpen, CalendarDays, ChartColumnIncreasing, Check,
  Circle, CircleCheck, Flame, GraduationCap, LayoutDashboard, Sparkles, Star, Target, Timer
} from 'lucide-react'
import { watchPreview } from './previewMotion.js'
import { ProgressMeter } from './Experience.jsx'
import { demoProgress, isExampleList } from './interactions.js'

const rail = [
  ['Dashboard', LayoutDashboard], ['Planner', CalendarDays], ['Tasks', CircleCheck],
  ['Grades', ChartColumnIncreasing], ['Focus', Timer]
]

export default function DashboardPreview({ tasks: ownTasks, percent: ownPercent, examples, signedIn, go, still, notify }) {
  const stage = useRef(null)
  const screen = useRef(null)
  const [demo, setDemo] = useState(() => !signedIn && isExampleList(ownTasks, examples))
  const initialChecks = () => examples.filter(t => t.done).map(t => t.id)
  const [checked, setChecked] = useState(initialChecks)
  const { tasks, percent } = demo ? demoProgress(examples, checked) : { tasks: ownTasks, percent: ownPercent }

  useEffect(() => {
    if (!still) return watchPreview(stage.current, screen.current)
  }, [still])

  function toggle(id) {
    const next = checked.includes(id) ? checked.filter(x => x !== id) : [...checked, id]
    setChecked(next)
    notify(next.length === examples.length ? 'demo' : null)
  }
  function switchMode(value) {
    if (value === demo) return
    notify(null)
    setDemo(value)
  }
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
          <div className="preview-heading">
            <div>
              <h3>Good morning, student 👋</h3>
              <p>{demo ? 'Check off a demo task to try it.' : "Let's make today productive."}</p>
            </div>
            <div className="preview-switch" role="group" aria-label="Dashboard preview">
              <button aria-pressed={demo} onClick={() => switchMode(true)}>Demo</button>
              <button aria-pressed={!demo} onClick={() => switchMode(false)}>My tasks</button>
            </div>
          </div>
          <div className="preview-stats">
            <div><CalendarDays />This week<b>{tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}</b></div>
            <div><BarChart3 />Progress<b>{percent}%</b></div>
            <div><Flame />Focus<b>Build a habit</b></div>
          </div>
          <div className="preview-grid">
            <div className="preview-card preview-plan">
              <b>Today's plan</b>
              {tasks.slice(0, 3).map(task => demo ? (
                <label className="preview-task try-task" key={'demo-' + task.id}>
                  <input type="checkbox" checked={task.done} onChange={() => toggle(task.id)} />
                  <span>{task.title}</span>
                </label>
              ) : (
                <div className="preview-task" key={task.id}>
                  {task.done ? <Check size={14} /> : <Circle size={14} />}
                  <span title={task.title}>{task.title}</span>
                </div>
              ))}
              {!tasks.length && <small>No tasks here yet.</small>}
              <div className="preview-links">
                <button onClick={() => go('Tasks')}>Open tasks <ArrowRight size={13} /></button>
                {demo && percent === 100 && <button onClick={() => { setChecked(initialChecks()); notify(null) }}>Reset</button>}
              </div>
            </div>
            <div className="preview-card preview-progress">
              <b>Study progress</b>
              <ProgressMeter preview percent={percent} still={still} />
              <small aria-live="polite">{demo ? checked.length + ' of ' + tasks.length + ' complete' : 'Task completion'}</small>
            </div>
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
