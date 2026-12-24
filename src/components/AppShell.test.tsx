// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import type { PageId } from '../types'
import { AccountSettings } from '../features/AccountSettings'
import { AppShell } from './AppShell'
import { users } from '../lib/seed'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function setMobile(matches: boolean) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
}

describe('AppShell sidebar', () => {
  it('apre il dialogo di navigazione mobile e comunica la pagina corrente', () => {
    setMobile(true)
    const { container } = render(<AppShell page="dashboard" user={users[0]} onPageChange={vi.fn()} onAddMovement={vi.fn()} onLogout={vi.fn()}>Contenuto</AppShell>)
    const sidebar = container.querySelector('dialog')!
    const showModal = sidebar.showModal = vi.fn(() => { sidebar.open = true })
    const close = sidebar.close = vi.fn(() => {
      sidebar.open = false
      sidebar.dispatchEvent(new Event('close'))
    })
    const trigger = screen.getByRole('button', { name: 'Apri menu' })
    expect(sidebar.open).toBe(false)
    expect(trigger.getAttribute('aria-controls')).toBe(sidebar.id)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(trigger)
    expect(showModal).toHaveBeenCalledOnce()
    expect(sidebar.open).toBe(true)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    const navigation = screen.getByRole('navigation', { name: 'Navigazione principale' })
    expect(within(navigation).getByRole('button', { name: 'Bacheca' }).getAttribute('aria-current')).toBe('page')
    expect(within(navigation).getByRole('button', { name: 'Movimenti' })).toBeTruthy()
    expect(within(navigation).getByRole('button', { name: 'Ricorrenze e rate' })).toBeTruthy()
    expect(within(navigation).queryByRole('button', { name: 'Spese ed Entrate' })).toBeNull()
    const accounts = within(navigation).getByRole('button', { name: 'Conti' })
    const budgets = within(navigation).getByRole('button', { name: 'Budget' })
    const categories = within(navigation).getByRole('button', { name: 'Categorie' })
    const tags = within(navigation).getByRole('button', { name: 'Tag' })
    const searchReports = within(navigation).getByRole('button', { name: 'Ricerca e report' })
    const beneficiaries = within(navigation).getByRole('button', { name: 'Beneficiari e mittenti' })
    expect(accounts.compareDocumentPosition(budgets) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(budgets.compareDocumentPosition(categories) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(categories.compareDocumentPosition(tags) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(tags.compareDocumentPosition(searchReports) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(searchReports.compareDocumentPosition(beneficiaries) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi menu' }))
    expect(close).toHaveBeenCalledOnce()
    expect(sidebar.open).toBe(false)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('mantiene navigabile la sidebar desktop chiusa', () => {
    setMobile(false)
    const { container } = render(<AppShell page="dashboard" user={users[0]} onPageChange={vi.fn()} onAddMovement={vi.fn()} onLogout={vi.fn()}>Contenuto</AppShell>)
    const sidebar = container.querySelector('aside')!
    expect(sidebar.hasAttribute('inert')).toBe(false)
    expect(sidebar.hasAttribute('aria-hidden')).toBe(false)
  })

  it('mostra sotto il logo il totale aggregato degli utenti iscritti', () => {
    setMobile(false)
    render(<AppShell page="dashboard" user={users[0]} registeredUserCount={27} onPageChange={vi.fn()} onAddMovement={vi.fn()} onLogout={vi.fn()}>Contenuto</AppShell>)

    expect(screen.getByText('27 utenti stanno utilizzando questa app')).toBeTruthy()
  })

  it('mostra lo stato cloud e permette di riprovare un salvataggio fallito', () => {
    setMobile(false)
    const onRetrySync = vi.fn()
    render(<AppShell page="dashboard" user={users[0]} syncStatus="error" onRetrySync={onRetrySync} onPageChange={vi.fn()} onAddMovement={vi.fn()} onLogout={vi.fn()}>Contenuto</AppShell>)

    fireEvent.click(screen.getByRole('button', { name: 'Riprova sincronizzazione' }))
    expect(screen.getByText('Sincronizzazione non riuscita')).toBeTruthy()
    expect(onRetrySync).toHaveBeenCalledOnce()
  })
})

it('personalizza le quattro posizioni, le scambia e le conserva per utente', () => {
  setMobile(true)
  function Profile({ user }: { user: typeof users[number] }) {
    const [prefs, setPrefs] = useState<Record<string, PageId[]>>({})
    return <AppShell page="account" user={user} mobilePages={prefs[user.id]} onMobilePagesChange={ids => setPrefs({ ...prefs, [user.id]: ids })} onPageChange={vi.fn()} onAddMovement={vi.fn()} onLogout={vi.fn()}>
      <AccountSettings user={user} />
    </AppShell>
  }
  const { rerender } = render(<Profile user={users[0]} />)
  const labels = () => within(screen.getByRole('navigation', { name: 'Navigazione mobile' })).getAllByRole('button').map(button => button.textContent)
  const standard = ['Bacheca', 'Movimenti', 'Conti', 'Categorie']
  expect(labels()).toEqual(standard)
  fireEvent.change(screen.getByLabelText('Posizione 1'), { target: { value: 'accounts' } })
  fireEvent.change(screen.getByLabelText('Posizione 4'), { target: { value: 'search-reports' } })
  const custom = ['Conti', 'Movimenti', 'Bacheca', 'Ricerca']
  expect(labels()).toEqual(custom)
  rerender(<Profile user={users[1]} />)
  expect(labels()).toEqual(standard)
  rerender(<Profile user={users[0]} />)
  expect(labels()).toEqual(custom)
  fireEvent.click(screen.getByRole('button', { name: 'Ripristina barra predefinita' }))
  expect(labels()).toEqual(standard)
})
