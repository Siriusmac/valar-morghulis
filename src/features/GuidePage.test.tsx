// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { GuidePage } from './GuidePage'

afterEach(cleanup)

describe('GuidePage', () => {
  it('explains recent actions in their respective chapters', () => {
    const { container } = render(<GuidePage />)
    for (const [chapter, terms] of Object.entries({
      iniziare: ['dodici mesi', 'tema chiaro'],
      famiglia: ['Barra smartphone', 'Ripristina barra predefinita'],
      conti: ['Conto condiviso', 'Aggiungi conto'],
      rimborsi: ['Compensa con un lavoro', '120 €'],
      'ricerca-report': ['Duplica', 'Elimina solo dal report', 'Salva report'],
    })) {
      const content = container.querySelector('#' + chapter)?.textContent
      for (const term of terms) expect(content).toContain(term)
    }
  })

  it('renders an indexed introduction and all guide chapters', () => {
    render(<GuidePage />)

    expect(screen.getByRole('heading', { name: 'Guida', level: 1 })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Indice della guida' })).toBeTruthy()
    expect(screen.getByText(/sKey è l’app che mette insieme finanze personali, conti condivisi, scadenze/)).toBeTruthy()
    expect(screen.getByText((_, element) => element?.tagName === 'P' && Boolean(element.textContent?.includes('suona come SCHEI')))).toBeTruthy()

    const chapterLinks = screen.getAllByRole('link')
    expect(chapterLinks).toHaveLength(11)
    chapterLinks.forEach(link => {
      const chapter = document.querySelector(link.getAttribute('href')!)
      expect(chapter?.querySelector('h2')?.textContent).toBe(link.querySelector('span:last-child')?.textContent)
    })
    expect(chapterLinks[0].getAttribute('href')).toBe('#iniziare')
    expect(chapterLinks[6].getAttribute('href')).toBe('#rimborsi')
    expect(chapterLinks[9].getAttribute('href')).toBe('#famiglia')

    expect(screen.getByRole('heading', { name: 'Primi passi e Bacheca' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Contatti e acquisti per altri' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Categorie, beneficiari, mittenti e tag' })).toBeTruthy()
    expect(screen.getByText(/Esistono molte app per gestire le finanze personali/)).toBeTruthy()
    expect(screen.getByText(/senza creare incoerenze nel saldo del conto o nelle statistiche/)).toBeTruthy()
    expect(screen.getAllByText(/rimborso.*tramite acquisto/i).length).toBeGreaterThan(0)
    expect(screen.getByText((_, element) => element?.tagName === 'LI' && Boolean(element.textContent?.includes('Il conto Wellfare raccoglie tessere e buoni aziendali')))).toBeTruthy()
    expect(screen.getByText((_, element) => element?.tagName === 'LI' && Boolean(element.textContent?.includes('Utilizza conto collegato')))).toBeTruthy()
    expect(screen.getByText((_, element) => element?.tagName === 'LI' && Boolean(element.textContent?.includes('dalla pagina Budget puoi fissare')))).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Account, famiglie e privacy' })).toBeTruthy()
    expect(screen.getByText(/Prima di eliminare definitivamente l’account/)).toBeTruthy()
  })
})
