// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { restoreAppearance, toggleAppearance } from './appearance'

const root = document.documentElement

afterEach(() => {
  delete root.dataset.theme
  vi.unstubAllGlobals()
})

it('segue il sistema fino alla prima scelta e la ripristina al riavvio', () => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: values.get.bind(values), setItem: values.set.bind(values) })
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  restoreAppearance()
  expect(root.dataset.theme).toBeUndefined()
  toggleAppearance()
  expect(root.dataset.theme).toBe('light')
  delete root.dataset.theme
  restoreAppearance()
  expect(root.dataset.theme).toBe('light')
  toggleAppearance()
  expect(root.dataset.theme).toBe('dark')
})

it('consente di cambiare aspetto anche con archiviazione bloccata', () => {
  const blocked = () => { throw new Error('Storage unavailable') }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  restoreAppearance()
  expect(root.dataset.theme).toBeUndefined()
  toggleAppearance()
  expect(root.dataset.theme).toBe('dark')
})
