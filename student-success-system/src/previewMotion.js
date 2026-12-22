// Measure the stationary stage. Measuring the tilted screen would move the
// pointer's reference point with every frame and cause feedback near the edges.
const clamp = (v, limit = 1) => Math.max(-limit, Math.min(limit, v))
export function previewPose({ top, left, width, height }, viewportHeight, pointer) {
  const compact = width < 560
  const travel = clamp((top + height / 2 - viewportHeight * 0.44) /
    Math.max(360, Math.min(viewportHeight, height * 1.15)))
  const x = pointer ? clamp((pointer.x - left) * 2 / width - 1) : 0
  const y = pointer ? clamp((pointer.y - top) * 2 / height - 1) : 0
  const pitch = compact ? 2 + travel * 12 + y * 3 : clamp(4 + travel * 18 + y * 7, 15)
  const yaw = compact ? -2 - travel * 5 - x * 4 : clamp((pointer ? -3 : -7) - travel * 12 - x * 10, 14)
  const roll = compact ? -0.6 - x * 0.6 : -1.2 - x * 1.5 - travel * 1.5
  return { pitch, yaw, roll }
}

export function watchPreview(stage, screen) {
  if (!window.matchMedia || !window.requestAnimationFrame) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const hero = stage.closest('.hero') || stage
  let pointer = null
  let frame = null

  function update() {
    frame = null
    const box = stage.getBoundingClientRect()
    if (!box.width || !box.height || box.top > window.innerHeight || box.bottom < 0) return
    const { pitch, yaw, roll } = previewPose(box, window.innerHeight, pointer)
    screen.style.transform = 'rotateX(' + pitch.toFixed(2) + 'deg) rotateY(' +
      yaw.toFixed(2) + 'deg) rotateZ(' + roll.toFixed(2) + 'deg)'
  }
  function schedule() {
    if (frame === null) frame = window.requestAnimationFrame(update)
  }
  function move(event) {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
    // Keep small click targets under the pointer instead of tilting them away.
    if (event.target.closest?.('.preview-switch, .preview-links, .try-task, .preview-rail button')) return
    pointer = { x: event.clientX, y: event.clientY }
    schedule()
  }
  function reset() {
    pointer = null
    schedule()
  }
  function stop() {
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', reset)
    window.removeEventListener('blur', reset)
    hero.removeEventListener('pointermove', move)
    hero.removeEventListener('pointerleave', reset)
    hero.removeEventListener('pointercancel', reset)
    if (frame !== null) window.cancelAnimationFrame(frame)
    frame = null
    pointer = null
    screen.style.transform = ''
  }
  function sync() {
    if (reduced.matches) return stop()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', reset)
    window.addEventListener('blur', reset)
    hero.addEventListener('pointermove', move, { passive: true })
    hero.addEventListener('pointerleave', reset)
    hero.addEventListener('pointercancel', reset)
    schedule()
  }
  sync()
  reduced.addEventListener?.('change', sync)
  return () => {
    reduced.removeEventListener?.('change', sync)
    stop()
  }
}
