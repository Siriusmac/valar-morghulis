import { describe, expect, it } from 'vitest'
import { deleteAccountData } from './accounts'
import { sharedBalance, sharedExpensesByMember } from './calculations'
import { buildCloudPersistence, mergeCloudPersistence, mergePrivateCloudData } from './cloudData'
import { createStarterData, defaultData } from './seed'
import { hydrateData, mergeAppData } from './storage'
import type { AppData } from '../types'

const members = ['simone', 'anna']
const familyAccounts = defaultData.accounts.filter((account) => account.scope === 'family')
const balances = (data: AppData) => members.map((id) => sharedBalance(data, id, members))

describe('conto condiviso eliminato conservando lo storico', () => {
  it.each([
    ['rimborso', 50], ['versamento', 50], ['prelievo', -50], ['spesa', 0],
  ] as const)('mantiene le quote per entrambi anche dopo sync – %s', (kind, credit) => {
    const data = createStarterData('simone', familyAccounts)
    const common = { id: 'storico', amount: 100, authorId: 'simone', date: '2026-12-25', description: kind }
    if (kind === 'rimborso') {
      data.reimbursements.push({ ...common, fromId: 'simone', toId: 'anna', fromAccountId: 'simone-cash', toAccountId: 'family-bank', status: 'confirmed' })
    } else if (kind === 'spesa') {
      data.movements.push({ ...defaultData.movements[0], ...common, accountId: 'family-bank', shared: true })
    } else {
      data.transfers.push({
        ...common,
        fromAccountId: kind === 'prelievo' ? 'family-bank' : 'simone-cash',
        toAccountId: kind === 'prelievo' ? 'simone-cash' : 'family-bank',
      })
    }
    const expected = [credit, credit ? -credit : 0]
    expect(balances(data)).toEqual(expected)
    const deleted = deleteAccountData(data, 'family-bank', 'keep')
    expect(balances(deleted)).toEqual(expected)
    const saved = buildCloudPersistence(deleted, 'simone')
    expect(saved.privateData.archivedFamilyAccountIds).toBeUndefined()
    expect(saved.privateData.transfers).toEqual([])
    expect(saved.ownedKeys.map(({ id }) => id)).toContain('storico')
    const records = saved.sharedRecords.map(({ type, id, data }) => ({ record_type: type, record_id: id, data }))
    for (const id of members) {
      const own = id === 'simone' ? mergePrivateCloudData(saved.privateData, saved.familyPrivateData) : null
      const fallback = createStarterData(id, familyAccounts)
      const synced = mergeCloudPersistence(own, records, fallback, ['family-bank'])
      for (const restored of [synced, hydrateData(synced, fallback), mergeAppData(synced, fallback, fallback)]) {
        expect(restored.accounts.some((account) => account.id === 'family-bank')).toBe(false)
        expect(balances(restored)).toEqual(expected)
        expect(sharedExpensesByMember(restored, members, '2026-12').map((item) => item.total)).toEqual([0, 0])
      }
    }
  })

  it('conserva la visibilità delle spese del conto comune senza condividere quelle personali', () => {
    const data = createStarterData('simone', familyAccounts)
    data.movements = ['family-bank', 'simone-cash'].map((accountId) => ({
      ...defaultData.movements[0], id: accountId, accountId, shared: false,
    }))
    const deleted = deleteAccountData(deleteAccountData(data, 'family-bank', 'keep'), 'simone-cash', 'keep')
    const saved = buildCloudPersistence(deleted, 'simone')
    expect(deleted.archivedFamilyAccountIds).toEqual(['family-bank'])
    expect(saved.sharedRecords.filter((row) => row.type === 'movement').map((row) => row.id)).toEqual(['family-bank'])
    expect(saved.privateData.movements.map((item) => item.id)).toEqual(['simone-cash'])
  })
})
