// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultData, users } from '../lib/seed'
import { MovementsPage } from './MovementsPage'

afterEach(() => { cleanup(); vi.useRealTimers() })

function renderPage() {
  render(<MovementsPage data={structuredClone(defaultData)} user={users[0]} onEdit={vi.fn()} onDelete={vi.fn()} onEditTransfer={vi.fn()} onDeleteTransfer={vi.fn()} />)
  return screen.getByLabelText('Mese') as HTMLSelectElement
}

describe('MovementsPage', () => {
  it('ordina le righe filtrate per data, importo e categoria in entrambi i versi', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 6, 31))
    const data = structuredClone(defaultData)
    data.movements = [data.movements[0], data.movements[2], data.movements[4]]
    render(<MovementsPage data={data} user={users[0]} onEdit={vi.fn()} onDelete={vi.fn()} onEditTransfer={vi.fn()} onDeleteTransfer={vi.fn()} />)
    const order = screen.getByLabelText('Ordina movimenti')
    const names = () => screen.getAllByRole('article').map(row => row.querySelector('strong')?.textContent)
    const [food, light, hotel] = data.movements.map(item => item.description)
    expect(names()).toEqual([food, light, hotel])
    for (const [value, expected] of Object.entries({
      'date-asc': [hotel, light, food], 'date-desc': [food, light, hotel],
      'category-asc': [hotel, food, light], 'category-desc': [light, food, hotel],
      'amount-desc': [hotel, light, food], 'amount-asc': [food, light, hotel],
    })) {
      fireEvent.change(order, { target: { value } })
      expect(names()).toEqual(expected)
    }
    fireEvent.change(screen.getByLabelText('Cerca nei movimenti del mese'), { target: { value: 'Parigi' } })
    expect(names()).toEqual([hotel])
    fireEvent.click(screen.getByRole('button', { name: 'Giro fondi' }))
    expect(within(order).queryByText(/Categoria/)).toBeNull()
  })

  it('inizializza il filtro sul mese locale corrente', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 6, 31, 23, 30))
    expect(renderPage().value).toBe('2026-07')
  })

  it('gestisce il cambio di anno', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2027, 0, 1, 0, 5))
    expect(renderPage().value).toBe('2027-01')
  })

  it('usa un menu non editabile e mantiene il mese nelle tre sezioni', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 6, 31))
    const select = renderPage()
    expect(select.tagName).toBe('SELECT')
    expect(select.options.length).toBe(12)
    fireEvent.change(screen.getByLabelText('Anno'), { target: { value: '2025' } })
    expect(select.value).toBe('2025-07')
    fireEvent.change(select, { target: { value: '2025-12' } })
    expect(select.value).toBe('2025-12')

    for (const section of ['Entrate', 'Condivise', 'Giro fondi', 'Spese']) {
      fireEvent.click(screen.getByRole('button', { name: section }))
      expect((screen.getByLabelText('Mese') as HTMLSelectElement).value).toBe('2025-12')
    }
  })

  it('mostra i giri fondi registrati con conto di origine e destinazione', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 6, 31))
    const data = structuredClone(defaultData)
    data.transfers.push({
      id: 'transfer-visible', authorId: users[0].id,
      fromAccountId: 'simone-bank', toAccountId: 'simone-card',
      amount: 42.5, feeAmount: 0.8, date: '2026-07-31', description: 'Ricarica carta',
    })
    const onEditTransfer = vi.fn()
    const onDeleteTransfer = vi.fn()
    render(<MovementsPage data={data} user={users[0]} onEdit={vi.fn()} onDelete={vi.fn()} onEditTransfer={onEditTransfer} onDeleteTransfer={onDeleteTransfer} />)

    fireEvent.click(screen.getByRole('button', { name: 'Giro fondi' }))

    expect(screen.getByText('Ricarica carta')).toBeTruthy()
    expect(screen.getByText('Conto corrente')).toBeTruthy()
    expect(screen.getByText('Carta di credito')).toBeTruthy()
    expect(screen.getAllByText('42,50 €').length).toBeGreaterThan(0)
    expect(screen.getByText(/spese 0,80 €/)).toBeTruthy()
    const row = screen.getByText('Ricarica carta').closest('article')!
    fireEvent.click(within(row).getByRole('button', { name: 'Azioni per Ricarica carta' }))
    fireEvent.click(within(row).getByRole('menuitem', { name: 'Modifica' }))
    expect(onEditTransfer).toHaveBeenCalledWith(expect.objectContaining({ id: 'transfer-visible' }))
  })
})
