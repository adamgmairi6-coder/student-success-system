import { test } from 'node:test'
import assert from 'node:assert/strict'
import { previewPose, watchPreview } from '../src/previewMotion.js'

const desktop = { top: 200, left: 540, width: 700, height: 400, bottom: 600 }

test('the screen tilts toward opposite corners and stays within its limits', () => {
  const a = previewPose(desktop, 900, { x: 540, y: 200 })
  const b = previewPose(desktop, 900, { x: 1240, y: 600 })
  assert.ok(a.yaw > 0 && b.yaw < 0)
  assert.ok(a.pitch < 0 && b.pitch > 0)
  assert.notEqual(a.roll, b.roll)
  for (const top of [-400, 0, 500, 900]) {
    for (const x of [-5000, 0, 5000]) {
      const pose = previewPose({ ...desktop, top }, 900, { x, y: x })
      assert.ok(Math.abs(pose.pitch) <= 15 && Math.abs(pose.yaw) <= 14)
    }
  }
})

test('scroll changes perspective without a pointer, with a gentler angle on phones', () => {
  for (const width of [320, 390, 500, 700]) {
    const at = top => previewPose({ ...desktop, width, top }, 800, null)
    assert.ok(at(520).pitch > at(140).pitch)
    assert.ok(at(140).pitch > at(-140).pitch)
    assert.ok(at(520).yaw < at(-140).yaw)
    if (width < 560) assert.ok(Math.abs(at(-180).yaw) < 6)
  }
})

test('frames are coalesced, touch scroll stays native, reduced motion and unmount cancel work', t => {
  const media = Object.assign(new EventTarget(), { matches: true })
  const hero = new EventTarget()
  const screen = { style: {} }
  const stage = { closest: () => hero, getBoundingClientRect: () => desktop }
  let frames = new Map()
  let id = 0
  const tick = () => {
    const work = frames
    frames = new Map()
    for (const fn of work.values()) fn()
    return screen.style.transform
  }
  const move = pointerType => hero.dispatchEvent(Object.assign(new Event('pointermove'),
    { pointerType, clientX: 550, clientY: 300 }))
  globalThis.window = Object.assign(new EventTarget(), {
    matchMedia: () => media,
    innerHeight: 900,
    requestAnimationFrame(fn) { frames.set(++id, fn); return id },
    cancelAnimationFrame(n) { frames.delete(n) }
  })
  t.after(() => { delete globalThis.window })
  const cleanup = watchPreview(stage, screen)
  move('mouse')
  assert.equal(frames.size, 0)
  media.matches = false
  media.dispatchEvent(new Event('change'))
  const rest = tick()
  assert.match(rest, /^rotateX/)
  move('touch')
  assert.equal(frames.size, 0)
  hero.closest = selectors => selectors.includes('.preview-switch') ? hero : null
  move('mouse')
  assert.equal(frames.size, 0, 'the mode control must not move away from a click')
  hero.closest = () => null
  move('mouse')
  move('mouse')
  window.dispatchEvent(new Event('scroll'))
  assert.equal(frames.size, 1)
  assert.notEqual(tick(), rest)
  hero.dispatchEvent(new Event('pointerleave'))
  assert.equal(tick(), rest)
  move('pen')
  media.matches = true
  media.dispatchEvent(new Event('change'))
  assert.equal(frames.size, 0)
  assert.equal(screen.style.transform, '')
  media.matches = false
  media.dispatchEvent(new Event('change'))
  cleanup()
  window.dispatchEvent(new Event('scroll'))
  media.dispatchEvent(new Event('change'))
  move('mouse')
  assert.equal(frames.size, 0)
})
