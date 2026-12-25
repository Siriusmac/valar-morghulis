// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { observePageMotion } from './pageMotion'

afterEach(() => vi.unstubAllGlobals())

function setup(motion = true) {
  let notify: (entries: { target: Element; isIntersecting: boolean; boundingClientRect: { top: number } }[]) => void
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
  const enter = (...targets: Element[]) => notify(targets.map((target, i) => ({
    target, isIntersecting: true, boundingClientRect: { top: Number(target.getAttribute('data-top') ?? i) },
  })))
  return { root, cleanup, observe, unobserve, disconnect, enter }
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

it('stagger rows by screen position and reveal subsequent rows on scroll only once', async () => {
  const { root, enter, cleanup, unobserve } = setup()
  root.innerHTML = '<div class="directory-grid"><article data-top="20"></article><article data-top="20"></article><article data-top="100"></article><article data-top="900"></article></div>'
  await Promise.resolve()
  const [first, second, third, fourth] = root.querySelectorAll('article')
  enter(third, first, second)
  expect([first, second, third].map(row => row.style.getPropertyValue('--enter-delay'))).toEqual(['0ms', '0ms', '38ms'])
  expect(fourth.getAttribute('data-enter')).toBe('row')
  expect(fourth.hasAttribute('data-waiting')).toBe(true)
  enter(fourth)
  expect(fourth.hasAttribute('data-waiting')).toBe(false)
  expect(unobserve).toHaveBeenCalledWith(fourth)
  enter(third)
  expect(third.style.getPropertyValue('--enter-delay')).toBe('38ms')
  cleanup?.()
})
