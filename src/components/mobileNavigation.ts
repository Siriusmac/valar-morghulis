import { createContext } from 'react'
import type { PageId } from '../types'

export const defaults: PageId[] = ['dashboard', 'movements', 'accounts', 'categories']
export const MobileNavigation = createContext<{
  choices: { id: PageId; label: string }[]
  selected: PageId[]
  save: (ids: PageId[]) => void
} | null>(null)

export function validBar(ids: PageId[] | undefined, choices: { id: PageId }[]): PageId[] {
  return Array.isArray(ids) && ids.length === defaults.length && new Set(ids).size === ids.length
    && ids.every(id => choices.some(item => item.id === id)) ? ids : defaults
}
