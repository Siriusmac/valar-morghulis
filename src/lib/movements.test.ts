import { describe, expect, it } from 'vitest'
import { accountBalance, sharedBalance } from './calculations'
import { deleteMovementData, repeatMovementDraft, saveMovementData } from './movements'
import { todayISO } from './format'
import { defaultData } from './seed'

describe('movement mutations', () => {
  it('recalculates account and shared balances after editing a movement', () => {
    const data = structuredClone(defaultData)
    const original = data.movements.find((movement) => movement.id === 'seed-1')!
    data.movements = [original]
    data.transfers = []
    data.reimbursements = []
    data.scheduledPayments = []

    const updated = saveMovementData(data, { ...original, amount: 50, accountId: 'simone-cash' }, {})

    expect(accountBalance(updated, 'simone-bank')).toBe(2450)
    expect(accountBalance(updated, 'simone-cash')).toBe(130)
    expect(sharedBalance(updated, 'simone')).toBe(25)
  })

  it('updates an imported movement by stable identity and removes stale copies', () => {
    const data = structuredClone(defaultData)
    const original = data.movements.find((movement) => movement.id === 'seed-1')!
    data.movements = [
      original,
      { ...original, id: 'legacy-copy' },
    ]

    const updated = saveMovementData(data, {
      ...original,
      id: 'snapshot-copy',
      description: 'Spesa corretta',
      amount: 42,
    }, {})

    expect(updated.movements.filter((movement) => movement.createdAt === original.createdAt)).toEqual([
      expect.objectContaining({
        id: 'snapshot-copy',
        description: 'Spesa corretta',
        amount: 42,
      }),
    ])
  })

  it('restores dependent balances after deleting a movement', () => {
    const data = structuredClone(defaultData)
    const original = data.movements.find((movement) => movement.id === 'seed-1')!
    data.movements = [original]
    data.transfers = []
    data.reimbursements = []
    data.scheduledPayments = []

    const updated = deleteMovementData(data, original.id)

    expect(accountBalance(updated, 'simone-bank')).toBe(2450)
    expect(sharedBalance(updated, 'simone')).toBe(0)
  })

  it('removes an installment plan when its first movement is deleted', () => {
    const data = structuredClone(defaultData)
    const updated = deleteMovementData(data, 'seed-installment-1')

    expect(updated.movements.some((movement) => movement.installmentPlanId === 'seed-plan')).toBe(false)
    expect(updated.scheduledPayments.some((payment) => payment.planId === 'seed-plan')).toBe(false)
  })

  it('propagates edits from the first installment to unpaid scheduled payments', () => {
    const data = structuredClone(defaultData)
    const original = data.movements.find((movement) => movement.id === 'seed-installment-1')!
    const updated = saveMovementData(data, {
      ...original,
      description: 'Nuovi accessori · rata 1/3',
      categoryId: 'alimentari',
      beneficiaryId: 'lidl',
      accountId: 'simone-bank',
      comments: 'Corretto',
      shared: true,
    }, {})

    expect(updated.scheduledPayments.filter((payment) => payment.planId === 'seed-plan')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          description: 'Nuovi accessori',
          categoryId: 'alimentari',
          beneficiaryId: 'lidl',
          accountId: 'simone-bank',
          comments: 'Corretto',
          shared: true,
        }),
      ]),
    )
  })
})


describe('repeat movement drafts', () => {
  it('copies expense and income data with today’s date and independent identities', () => {
    for (const source of [defaultData.movements[0], defaultData.movements.find((item) => item.type === 'income')!]) {
      const draft = repeatMovementDraft(source)
      expect(draft).toMatchObject({ amount: source.amount, type: source.type, accountId: source.accountId, description: source.description, categoryId: source.categoryId, beneficiaryId: source.beneficiaryId, senderId: source.senderId, shared: source.shared, date: todayISO() })
      expect(draft.id).not.toBe(source.id)
      expect(draft.createdAt).not.toBe(source.createdAt)
      const updated = saveMovementData(structuredClone(defaultData), draft, {})
      expect(updated.movements).toHaveLength(defaultData.movements.length + 1)
      expect(updated.movements.find((item) => item.id === source.id)).toEqual(source)
    }
  })

  it('does not reuse a plan, membership, purchase or split identity', () => {
    const source = { ...defaultData.movements[0], installmentPlanId: 'old-plan', installmentNumber: 1, installmentCount: 3, sharedSettlementAmount: 90, familyMemberIds: ['old-member'], commissionedPurchaseId: 'old-purchase', paidByUserId: 'other', excludeFromReports: true, tagIds: ['one', 'two'], welfareAccountId: 'welfare', welfareAmount: 5, bankFeeAmount: 1, comments: 'Nota', splits: [{ id: 'old-split', amount: 30, categoryId: 'alimentari', shared: true, commissionedPurchaseId: 'old-split-purchase', tagIds: ['one'] }] }
    const draft = repeatMovementDraft(source)
    expect(draft).toMatchObject({ comments: 'Nota', welfareAmount: 5, bankFeeAmount: 1, tagIds: ['one', 'two'] })
    for (const key of ['installmentPlanId', 'installmentNumber', 'installmentCount', 'sharedSettlementAmount', 'commissionedPurchaseId', 'paidByUserId', 'familyMemberIds', 'excludeFromReports']) expect(draft).not.toHaveProperty(key)
    expect(draft.splits![0].id).not.toBe('old-split')
    expect(draft.splits![0]).not.toHaveProperty('commissionedPurchaseId')
    draft.tagIds!.push('three')
    draft.splits![0].tagIds!.push('two')
    expect(source.tagIds).toEqual(['one', 'two'])
    expect(source.splits[0].tagIds).toEqual(['one'])
  })
})
