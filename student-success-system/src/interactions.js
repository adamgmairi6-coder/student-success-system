// Demo clicks only change this local list of IDs. The workspace objects stay untouched.
export function demoProgress(examples, checked) {
  const tasks = examples.map(task => ({ ...task, done: checked.includes(task.id) }))
  const complete = tasks.filter(task => task.done).length
  return { tasks, percent: tasks.length ? Math.round(100 * complete / tasks.length) : 0 }
}

export function isExampleList(tasks, examples) {
  return tasks.length === examples.length && tasks.every((task, index) => {
    const example = examples[index]
    return ['id', 'title', 'category', 'done'].every(key => task[key] === example[key])
  })
}

export function finishesList(tasks, id) {
  return tasks.some(task => task.id === id && !task.done) &&
    tasks.every(task => task.id === id || task.done)
}

// One frame at a time, including when a student checks a second task mid-animation.
export function animateValue(from, to, render, clock) {
  if (!clock || from === to) {
    render(to)
    return
  }
  let start, frame
  function draw(time) {
    start ??= time
    const elapsed = Math.min(1, (time - start) / 620)
    const value = from + (to - from) * (1 - (1 - elapsed) ** 3)
    render(elapsed === 1 ? to : to > from ? Math.floor(value) : Math.ceil(value))
    if (elapsed < 1) frame = clock.requestAnimationFrame(draw)
  }
  frame = clock.requestAnimationFrame(draw)
  return () => clock.cancelAnimationFrame(frame)
}

// All visual effects are optional. Content starts visible if observation is unavailable.
export function watchSurfaces(root) {
  if (!root?.querySelectorAll) return
  let observer
  if (window.IntersectionObserver) {
    observer = new window.IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        target.classList.add('entered')
        observer.unobserve(target)
      }
    }, { threshold: 0.05 })
    root.querySelectorAll('.feature-ribbon, .bottom-sections > div, .price-card, .workspace-top, .stat-grid, .two-cols > .panel')
      .forEach(node => observer.observe(node))
  }

  let frame = null, active = null
  function clear() {
    if (frame !== null) window.cancelAnimationFrame(frame)
    frame = null
    if (!active) return
    active.removeAttribute('data-glow')
    active.style.removeProperty('--glow-x')
    active.style.removeProperty('--glow-y')
    active = null
  }
  function move(event) {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
    const tile = event.target.closest('.stat, .panel, .quick-grid button, .price-card, .preview-card, .preview-stats > div, .preview-small button')
    if (tile !== active) clear()
    if (!tile) return
    active = tile
    const { clientX, clientY } = event
    if (frame !== null) window.cancelAnimationFrame(frame)
    frame = window.requestAnimationFrame(() => {
      frame = null
      const box = tile.getBoundingClientRect()
      tile.style.setProperty('--glow-x', (clientX - box.left) + 'px')
      tile.style.setProperty('--glow-y', (clientY - box.top) + 'px')
      tile.setAttribute('data-glow', '')
    })
  }
  root.addEventListener('pointermove', move, { passive: true })
  root.addEventListener('pointerleave', clear)
  window.addEventListener('scroll', clear, { passive: true })
  return () => {
    observer?.disconnect()
    root.removeEventListener('pointermove', move)
    root.removeEventListener('pointerleave', clear)
    window.removeEventListener('scroll', clear)
    clear()
  }
}
