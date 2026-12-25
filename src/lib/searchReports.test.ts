import { describe, expect, it } from 'vitest'
import { defaultData } from './seed'
import { reconcileConfirmedCommissionedIncomes } from './commissioned'
import { settlementHistory, searchSettlements, monthlyExpenseReport, searchMovements, searchReportMovementAmount } from './searchReports'
import type { SearchReportFilters } from '../types'

const baseFilters: SearchReportFilters = {
  query: '',
  dateFrom: '2026-07-01',
  dateTo: '2026-08-31',
  movementType: 'all',
}

describe('searchMovements', () => {
  it('searches descriptions and comments, including split content', () => {
    const data = structuredClone(defaultData)
    data.movements[0].comments = 'Pagata durante la vacanza'
    data.movements[1].splits = [{ id: 'split-note', amount: 10, categoryId: 'alimentari', description: 'Pane speciale', comments: 'Senza glutine', shared: true }]

    expect(searchMovements(data, 'simone', { ...baseFilters, query: 'VACANZA' }).map((item) => item.id)).toEqual(['seed-1'])
    expect(searchMovements(data, 'simone', { ...baseFilters, query: 'glutine' }).map((item) => item.id)).toEqual(['seed-2'])
  })

  it('combines type, counterparty, category and tag filters', () => {
    const filters: SearchReportFilters = {
      ...baseFilters,
      movementType: 'expense',
      counterpartyType: 'beneficiary',
      counterpartyId: 'hotel-paris',
      categoryId: 'ristorante',
      tagId: 'vacanza-parigi',
    }
    expect(searchMovements(defaultData, 'simone', filters).map((item) => item.id)).toEqual(['seed-6'])
  })
})

describe('monthlyExpenseReport', () => {
  it('includes zero months and sums only allocations matching the active filters', () => {
    const filters = { ...baseFilters, movementType: 'expense' as const, categoryId: 'alimentari' }
    const results = searchMovements(defaultData, 'simone', filters)
    expect(monthlyExpenseReport(defaultData, results, filters)).toEqual([
      { month: '2026-07', total: 80 },
      { month: '2026-08', total: 0 },
    ])
  })

  it('calculates the filtered amount displayed in the report movement list', () => {
    const movement = structuredClone(defaultData.movements[1])
    movement.splits = [
      { id: 'split-food', amount: 20, categoryId: 'alimentari', tagIds: ['vacanza-parigi'], shared: true },
      { id: 'split-other', amount: 30, categoryId: 'ristorante', tagIds: [], shared: true },
    ]
    expect(searchReportMovementAmount(movement, { ...baseFilters, categoryId: 'alimentari', tagId: 'vacanza-parigi' })).toBe(20)
  })
})

it.each([
  ['destinatario', '2026-12-31', '2027'],
  ['pagante', '2027-01-02', '2026'],
])('allinea storico e movimento di %s tra due anni', (userId, date, otherYear) => {
  const purchase = {
    id: 'uno', payerId: 'pagante', recipientId: 'destinatario', payerMovementId: 'anticipo',
    amount: 40, description: 'Regalo', purchaseDate: '2026-12-15', createdAt: '2026-12-15',
    status: 'confirmed' as const, reimbursementStatus: 'confirmed' as const,
    recipientMovementId: 'uscita', recipientCategoryId: 'regali',
    reimbursementSourceAccountId: 'origine', reimbursementDestinationAccountId: 'destinazione',
    reimbursementIssuedAt: '2026-12-31T12:00:00Z', reimbursementConfirmedAt: '2027-01-02T09:00:00Z',
  }
  const data = structuredClone(defaultData)
  data.movements = []
  data.reimbursements = []
  data.settlementVisibility = { [userId]: { 'purchase:uno': 'archived' } }
  const synced = reconcileConfirmedCommissionedIncomes(data, [purchase], userId, [])
  const history = settlementHistory(synced, userId, [], [purchase])
  const annual = (year: string) => ({ ...baseFilters, dateFrom: year + '-01-01', dateTo: year + '-12-31' })
  expect(searchSettlements(history, annual(date.slice(0, 4)))).toMatchObject([{ date, amount: 40 }])
  expect(searchSettlements(history, annual(otherYear))).toEqual([])
  expect(synced.movements).toMatchObject([{ date, amount: 40 }])
})
