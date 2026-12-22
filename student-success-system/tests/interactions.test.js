import { test } from 'node:test'
import assert from 'node:assert/strict'
import { animateValue, demoProgress, isExampleList, finishesList, watchSurfaces } from '../src/interactions.js'

const examples = Object.freeze(['Reading', 'Essay', 'Quiz'].map((title, i) =>
  Object.freeze({ title, id: String(i), done: i === 2, category: 'English' })))

test('the interactive sample reaches 33, 67 and 100 percent without changing the originals', () => {
  const checked = ['2']
  assert.equal(demoProgress(examples, checked).percent, 33)
  checked.push('1')
  assert.equal(demoProgress(examples, checked).percent, 67)
  checked.push('0')
  const result = demoProgress(examples, checked)
  assert.equal(result.percent, 100)
  assert.notEqual(result.tasks[0], examples[0])
  assert.deepEqual(examples.map(t => t.done), [false,false,true])
  assert.equal(demoProgress(examples, []).percent, 0)
  assert.equal(demoProgress([], []).percent, 0)
})

test('returning visitors with their own tasks see the saved preview', () => {
  assert.ok(isExampleList(examples.map(t=>({...t})), examples))
  assert.equal(isExampleList(examples.slice(1), examples), false)
  for (const change of [{ id:'new' }, { title:'My task' }, { done:true }, { category:'Art' }]) {
    assert.equal(isExampleList([{...examples[0],...change}, ...examples.slice(1)], examples), false)
  }
})

test('only completing the last outstanding item earns the celebration', () => {
  assert.equal(finishesList([], '0'), false)
  assert.equal(finishesList(examples, '1'), false)
  const nearly = demoProgress(examples, ['1', '2']).tasks
  assert.equal(finishesList(nearly, '0'), true)
  assert.equal(finishesList(nearly, '2'), false)
  assert.equal(finishesList(nearly, 'missing'), false)
  assert.equal(finishesList(nearly.slice(1), '2'), false)
})

function fakeClock() {
  const queue = new Map()
  let id = 0
  return {
    requestAnimationFrame(fn) { queue.set(++id, fn); return id },
    cancelAnimationFrame(n) { queue.delete(n) },
    pending: () => queue.size,
    tick(ts) {
      const list = [...queue.values()]
      queue.clear()
      list.forEach(fn => fn(ts))
    }
  }
}
test('the animated meter can reverse, cancel and jump to its target without motion', () => {
  const clock = fakeClock()
  const numbers = []
  const stop = animateValue(0, 33, n=>numbers.push(n), clock)
  clock.tick(0)
  clock.tick(150)
  const current = numbers.at(-1)
  assert.ok(current > 0 && current < 33)
  stop()
  assert.equal(clock.pending(), 0)
  animateValue(current, 0, n=>numbers.push(n), clock)
  clock.tick(180)
  clock.tick(280)
  assert.ok(numbers.at(-1) > 0 && numbers.at(-1) < current)
  clock.tick(810)
  assert.equal(numbers.at(-1), 0)
  assert.equal(clock.pending(), 0)
  animateValue(0, 100, n=>numbers.push(n), null)
  assert.equal(numbers.at(-1), 100)
  assert.equal(clock.pending(), 0)
})

test('glow ignores touches, tracks a mouse locally and cleans up on scroll and exit', t => {
  globalThis.window = Object.assign(new EventTarget(), fakeClock())
  t.after(() => { delete globalThis.window })
  const root = new EventTarget()
  const props = new Map()
  const tile = {
    style: { setProperty:(k,v)=>props.set(k,v), removeProperty:k=>props.delete(k) },
    setAttribute:(k,v)=>props.set(k,v), removeAttribute:k=>props.delete(k),
    getBoundingClientRect:()=>({ left:42, top:38 })
  }
  root.closest = () => tile
  root.querySelectorAll = () => []
  const move = pointerType => root.dispatchEvent(Object.assign(new Event('pointermove'), {
    pointerType, clientX:100, clientY:100
  }))
  const stop = watchSurfaces(root)
  move('touch')
  assert.equal(window.pending(),0)
  move('mouse')
  move('mouse')
  assert.equal(window.pending(),1)
  window.tick(0)
  assert.equal(props.get('--glow-x'),'58px')
  assert.equal(props.get('--glow-y'),'62px')
  window.dispatchEvent(new Event('scroll'))
  assert.equal(props.size,0)
  move('mouse')
  stop()
  move('mouse')
  assert.equal(window.pending(),0)
  assert.equal(props.size,0)
})

test('scroll reveal observes only until a section enters, and disconnects on navigation', t => {
  const events = []
  const section = { classList:{ add:key=>events.push(key) } }
  let intersect
  class Observer {
    constructor(callback) { intersect=callback }
    observe(node) { assert.equal(node,section);events.push('observed') }
    unobserve(node) { assert.equal(node,section);events.push('unobserved') }
    disconnect() { events.push('disconnected') }
  }
  globalThis.window = Object.assign(new EventTarget(), {IntersectionObserver:Observer})
  t.after(() => { delete globalThis.window })
  const root = new EventTarget()
  root.querySelectorAll = () => [section]
  const stop = watchSurfaces(root)
  intersect([{target:section,isIntersecting:false}])
  assert.deepEqual(events,['observed'])
  intersect([{target:section,isIntersecting:true}])
  stop()
  assert.deepEqual(events,['observed','entered','unobserved','disconnected'])
})
