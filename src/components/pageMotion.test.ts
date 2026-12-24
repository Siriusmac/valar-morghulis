// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { observePageMotion } from './pageMotion'

afterEach(() => vi.unstubAllGlobals())

function setup(motion = true) {
  let notify: (entries: { target: Element; isIntersecting: boolean }[]) => void
  const observe = vi.fn()
  const unobserve = vi.fn()
  const disconnect = vi.fn()
  vi.stubGlobal('matchMedia', () => ({ matches: motion }))
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof notify) { notify = callback }
    observe = observe
    unobserve = unobserve
    disconnect = disconnect
  })
  const root = document.createElement('div')
  root.innerHTML = '<section class="settings-card"></section>'
  const cleanup = observePageMotion(root)
  return { root, cleanup, observe, unobserve, disconnect, enter: (target: Element) => notify([{ target, isIntersecting: true }]) }
}

it('reveals each panel only once and also observes lazy charts', async () => {
  const { root, cleanup, enter, observe, unobserve, disconnect } = setup()
  const card = root.firstElementChild!
  expect(card.hasAttribute('data-waiting')).toBe(true)
  enter(card)
  expect(card.hasAttribute('data-waiting')).toBe(false)
  expect(unobserve).toHaveBeenCalledWith(card)
  const chart = document.createElement('div')
  chart.className = 'donut'
  card.append(chart)
  await Promise.resolve()
  expect(observe).toHaveBeenCalledWith(chart)
  expect(chart.getAttribute('data-enter')).toBe('chart')
  enter(chart)
  card.append(chart)
  await Promise.resolve()
  expect(observe).toHaveBeenCalledTimes(2)
  cleanup?.()
  expect(disconnect).toHaveBeenCalledOnce()
  expect(root.querySelector('[data-enter]')).toBeNull()
})

it('leaves content visible without observers when motion is reduced', () => {
  const { root, observe } = setup(false)
  expect(observe).not.toHaveBeenCalled()
  expect(root.querySelector('[data-waiting]')).toBeNull()
})
