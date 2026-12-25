import { movementAllocations, reimbursementIsConfirmed, visibleMovements } from './calculations'
import type { AppData, CommissionedPurchase, Movement, SearchReportFilters, User, UserId } from '../types'

export function validReportDate(value: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function reportDateError({ dateFrom, dateTo }: Pick<SearchReportFilters, 'dateFrom' | 'dateTo'>) {
  if (!validReportDate(dateFrom) || !validReportDate(dateTo)) return 'Inserisci date valide nei campi Dal e Al.'
  return dateFrom > dateTo ? 'La data iniziale deve precedere la data finale.' : ''
}

export function compatibleCounterparty(movementType: SearchReportFilters['movementType'], type: SearchReportFilters['counterpartyType']) {
  return movementType === 'all' || type === (movementType === 'expense' ? 'beneficiary' : 'sender')
}

const normalizeSearch = (value: string) => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('it-IT')
  .trim()

function allocationMatchesFilters(movement: Movement, filters: SearchReportFilters) {
  return movementAllocations(movement).filter((allocation) => {
    if (filters.categoryId && allocation.categoryId !== filters.categoryId) return false
    if (filters.tagId && !allocation.tagIds.includes(filters.tagId)) return false
    if (filters.counterpartyType === 'beneficiary' && filters.counterpartyId && allocation.beneficiaryId !== filters.counterpartyId) return false
    return true
  })
}

export function searchReportMovementAmount(movement: Movement, filters: SearchReportFilters) {
  return allocationMatchesFilters(movement, filters)
    .reduce((sum, allocation) => sum + allocation.amount, 0)
}

export function searchMovements(data: AppData, userId: UserId, filters: SearchReportFilters) {
  const query = normalizeSearch(filters.query)
  return visibleMovements(data, userId)
    .filter((movement) => !filters.dateFrom || movement.date >= filters.dateFrom)
    .filter((movement) => !filters.dateTo || movement.date <= filters.dateTo)
    .filter((movement) => filters.movementType === 'all' || movement.type === filters.movementType)
    .filter((movement) => {
      if (!filters.counterpartyId) return true
      if (filters.counterpartyType === 'sender') return movement.type === 'income' && movement.senderId === filters.counterpartyId
      return movement.type === 'expense' && allocationMatchesFilters(movement, filters).length > 0
    })
    .filter((movement) => !filters.categoryId || allocationMatchesFilters(movement, filters).length > 0)
    .filter((movement) => !filters.tagId || allocationMatchesFilters(movement, filters).length > 0)
    .filter((movement) => {
      if (!query) return true
      const searchable = [
        movement.description,
        movement.comments ?? '',
        ...movementAllocations(movement).flatMap((allocation) => [allocation.description ?? '', allocation.comments ?? '']),
      ].join(' ')
      return normalizeSearch(searchable).includes(query)
    })
    .toSorted((left, right) => right.date.localeCompare(left.date))
}

function monthsBetween(dateFrom: string, dateTo: string) {
  if (reportDateError({ dateFrom, dateTo })) return []
  const [startYear, startMonth] = dateFrom.slice(0, 7).split('-').map(Number)
  const [endYear, endMonth] = dateTo.slice(0, 7).split('-').map(Number)
  const months: string[] = []
  let year = startYear
  let month = startMonth
  while (year < endYear || (year === endYear && month <= endMonth)) {
    months.push(`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`)
    month += 1
    if (month === 13) { year += 1; month = 1 }
  }
  return months
}

export function monthlyExpenseReport(data: AppData, movements: Movement[], filters: SearchReportFilters) {
  const totals = new Map(monthsBetween(filters.dateFrom, filters.dateTo).map((month) => [month, 0]))
  for (const movement of movements) {
    if (movement.type !== 'expense' || movement.excludeFromReports) continue
    const amount = allocationMatchesFilters(movement, filters)
      .filter((allocation) => !allocation.excludeFromReports)
      .reduce((sum, allocation) => sum + allocation.amount, 0)
    const month = movement.date.slice(0, 7)
    totals.set(month, Math.round(((totals.get(month) ?? 0) + amount) * 100) / 100)
  }
  return [...totals.entries()].map(([month, total]) => ({ month, total }))
}


// Reciprocal operations are kept apart from expenses to avoid double counting.
export interface SettlementEntry {
  key: string
  label: string
  date: string
  amount: number
  outgoing: boolean
  reimbursementId?: string
  pendingChange?: boolean
}

export function settlementHistory(data: AppData, userId: UserId, members: User[], purchases: CommissionedPurchase[]) {
  const visibility = data.settlementVisibility?.[userId] ?? {}
  const entries: SettlementEntry[] = []
  const names = new Map(members.map((member) => [member.id, member.name]))
  for (const item of data.reimbursements) {
    if (!reimbursementIsConfirmed(item) || ![item.fromId, item.toId].includes(userId)) continue
    const outgoing = item.fromId === userId
    const other = names.get(outgoing ? item.toId : item.fromId)
    entries.push({
      key: 'reimbursement:' + item.id, reimbursementId: item.id, pendingChange: Boolean(item.changeRequest),
      label: ['Rimborso', other, item.workDescription, item.commissionedPurchaseId && purchases.find((p) => p.id === item.commissionedPurchaseId)?.description].filter(Boolean).join(' · '),
      date: item.date, amount: item.amount, outgoing,
    })
  }
  for (const item of data.loans) {
    if (item.status !== 'confirmed' || ![item.lenderId, item.borrowerId].includes(userId)) continue
    const key = 'loan:' + item.id
    if (visibility[key] !== 'archived') continue
    const outgoing = item.lenderId === userId
    entries.push({ key, label: ['Prestito', item.description, names.get(outgoing ? item.borrowerId : item.lenderId)].filter(Boolean).join(' · '), date: item.date, amount: item.amount, outgoing })
  }
  for (const item of purchases) {
    const key = 'purchase:' + item.id
    if (visibility[key] !== 'archived' || item.reimbursementId || item.reimbursementStatus !== 'confirmed'
      || (item.payerId !== userId && item.recipientId !== userId)) continue
    const outgoing = item.recipientId === userId
    const timestamp = outgoing ? item.reimbursementIssuedAt : item.reimbursementConfirmedAt
    entries.push({ key, label: 'Rimborso · ' + item.description, date: timestamp?.slice(0, 10) || item.purchaseDate, amount: item.amount, outgoing })
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date))
}

export function searchSettlements(entries: SettlementEntry[], filters: SearchReportFilters) {
  if (filters.categoryId || filters.tagId || filters.counterpartyId) return []
  const query = normalizeSearch(filters.query)
  return entries.filter((item) => (!filters.dateFrom || item.date >= filters.dateFrom)
    && (!filters.dateTo || item.date <= filters.dateTo)
    && (filters.movementType === 'all' || filters.movementType === (item.outgoing ? 'expense' : 'income'))
    && normalizeSearch(item.label).includes(query))
}
