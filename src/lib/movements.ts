import { makeId, todayISO } from './format'
import type { AppData, Beneficiary, Category, Movement, ScheduledPayment, Sender, Tag } from '../types'

export interface MovementAdditions {
  category?: Category
  categories?: Category[]
  beneficiary?: Beneficiary
  beneficiaries?: Beneficiary[]
  sender?: Sender
  tag?: Tag
  tags?: Tag[]
  scheduledPayments?: ScheduledPayment[]
}

export function saveMovementData(current: AppData, movement: Movement, additions: MovementAdditions): AppData {
  // Gli snapshot importati possono contenere lo stesso movimento con ID diversi:
  // autore e istante di creazione ne mantengono stabile l'identità durante l'editing.
  const matchesMovement = (item: Movement) => item.id === movement.id
    || (item.authorId === movement.authorId && item.createdAt === movement.createdAt)
  const previous = current.movements.find(matchesMovement)
  const replacesInstallmentPlan = Boolean(previous?.installmentPlanId && previous.installmentNumber === 1 && additions.scheduledPayments)
  let scheduledPayments = additions.scheduledPayments
    ? replacesInstallmentPlan
      ? [
          ...current.scheduledPayments.filter((payment) => payment.planId !== previous!.installmentPlanId || payment.status === 'paid'),
          ...additions.scheduledPayments.filter((payment) => payment.status === 'scheduled').map((payment) => {
            const previousPayment = current.scheduledPayments.find((item) => item.planId === previous!.installmentPlanId
              && item.authorId === movement.authorId && item.installmentNumber === payment.installmentNumber && item.status === 'scheduled')
            return previousPayment?.accountOverridden
              ? { ...payment, accountId: previousPayment.accountId, accountOverridden: true } : payment
          }),
        ]
      : [...current.scheduledPayments, ...additions.scheduledPayments]
    : current.scheduledPayments

  // Le modifiche anagrafiche alla prima rata restano coerenti anche sulle rate non ancora scadute.
  if (previous?.installmentPlanId && previous.installmentNumber === 1) {
    const description = stripInstallmentSuffix(movement.description)
    scheduledPayments = scheduledPayments.map((payment) => payment.planId === previous.installmentPlanId && payment.status === 'scheduled'
      ? {
          ...payment,
          description,
          categoryId: movement.categoryId,
          beneficiaryId: movement.beneficiaryId,
          accountId: payment.accountOverridden ? payment.accountId : movement.accountId,
          tagId: movement.tagId,
          tagIds: movement.tagIds,
          comments: movement.comments,
          shared: movement.shared,
          splits: movement.splits ? payment.splits?.map((split, index) => ({
            ...split,
            categoryId: movement.splits?.[index]?.categoryId ?? split.categoryId,
            beneficiaryId: movement.splits?.[index]?.beneficiaryId,
            tagId: movement.splits?.[index]?.tagId,
            tagIds: movement.splits?.[index]?.tagIds,
            shared: movement.splits?.[index]?.shared ?? split.shared,
          })) : undefined,
        }
      : payment)
  }

  return {
    ...current,
    categories: appendUnique(current.categories, [additions.category, ...(additions.categories ?? [])]),
    beneficiaries: appendUnique(current.beneficiaries, [additions.beneficiary, ...(additions.beneficiaries ?? [])]),
    senders: additions.sender ? [...current.senders, additions.sender] : current.senders,
    tags: appendUnique(current.tags, [additions.tag, ...(additions.tags ?? [])]),
    scheduledPayments,
    movements: previous
      ? replaceMovementAndRemoveDuplicates(current.movements, movement, matchesMovement)
      : [movement, ...current.movements],
  }
}

function appendUnique<T extends { id: string }>(current: T[], additions: Array<T | undefined>) {
  const existing = new Set(current.map((item) => item.id))
  const defined = additions.filter((item): item is T => item !== undefined)
  return [...current, ...defined.filter((item) => {
    if (existing.has(item.id)) return false
    existing.add(item.id)
    return true
  })]
}

export function deleteMovementData(current: AppData, movementId: string): AppData {
  const target = current.movements.find((item) => item.id === movementId)
  if (!target) return current

  const deletesWholePlan = Boolean(target.installmentPlanId && target.installmentNumber === 1)
  const movements = deletesWholePlan
    ? current.movements.filter((item) => item.installmentPlanId !== target.installmentPlanId)
    : current.movements.filter((item) => item.id !== movementId)
  const scheduledPayments = deletesWholePlan
    ? current.scheduledPayments.filter((payment) => payment.planId !== target.installmentPlanId)
    : current.scheduledPayments.filter((payment) => payment.paidMovementId !== movementId)

  return { ...current, movements, scheduledPayments }
}

function stripInstallmentSuffix(description: string) {
  return description.replace(/\s*·\s*rata\s+\d+\/\d+\s*$/i, '').trim()
}

function replaceMovementAndRemoveDuplicates(
  movements: Movement[],
  replacement: Movement,
  matches: (movement: Movement) => boolean,
) {
  let replaced = false
  return movements.flatMap((movement) => {
    if (!matches(movement)) return [movement]
    if (replaced) return []
    replaced = true
    return [replacement]
  })
}


/** A new editable draft, without any link to the original settlement or plan. */
export function repeatMovementDraft(source: Movement): Movement {
  return {
    id: makeId('movement'),
    type: source.type,
    authorId: source.authorId,
    memberId: source.memberId,
    amount: source.amount,
    date: todayISO(),
    description: source.installmentPlanId ? stripInstallmentSuffix(source.description) : source.description,
    categoryId: source.categoryId,
    beneficiaryId: source.beneficiaryId,
    senderId: source.senderId,
    accountId: source.accountId,
    welfareAccountId: source.welfareAccountId,
    welfareAmount: source.welfareAmount,
    welfarePrimary: source.welfarePrimary,
    bankFeeAmount: source.bankFeeAmount,
    bankFeeCategoryId: source.bankFeeCategoryId,
    bankingOperationType: source.bankingOperationType,
    tagId: source.tagId,
    tagIds: source.tagIds ? [...source.tagIds] : undefined,
    comments: source.comments,
    shared: source.shared,
    affectsAccountBalance: source.affectsAccountBalance,
    splits: source.splits?.map((split) => ({
      id: makeId('split'), amount: split.amount, categoryId: split.categoryId,
      description: split.description, comments: split.comments,
      beneficiaryId: split.beneficiaryId, tagId: split.tagId,
      tagIds: split.tagIds ? [...split.tagIds] : undefined, shared: split.shared,
    })),
    createdAt: new Date().toISOString(),
  }
}
