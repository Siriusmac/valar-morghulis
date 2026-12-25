import { isFamilyAccount } from './accounts'
import { movementAllocations, movementHasSharedPortion } from './calculations'
import { deleteDirectoryData, type DirectoryDeletionKind } from './directories'
import { hydrateData } from './storage'
import type {
  AppData, Beneficiary, Category, FamilyMembershipSnapshot, Movement, ScheduledPayment, Sender, Tag, User, UserId,
} from '../types'

export type SharedRecordType =
  | 'movement'
  | 'scheduled_payment'
  | 'reimbursement'
  | 'loan'
  | 'loan_repayment'
  | 'transfer'
  | 'category'
  | 'beneficiary'
  | 'sender'
  | 'directory_redirect'
  | 'tag'

export interface SharedRecord {
  record_type: SharedRecordType
  record_id: string
  data: unknown
}

interface SharedRecordPayload {
  type: SharedRecordType
  id: string
  data: unknown
}

export interface CloudPersistencePayload {
  privateData: AppData
  familyPrivateData: AppData
  sharedRecords: SharedRecordPayload[]
  ownedKeys: Array<{ type: SharedRecordType; id: string }>
}

const transactionTypes = new Set<SharedRecordType>([
  'movement', 'scheduled_payment', 'reimbursement', 'loan', 'loan_repayment', 'transfer',
])

function mergeById<T extends { id: string }>(preferred: T[], additional: T[]) {
  const ids = new Set(preferred.map((item) => item.id))
  return [...preferred, ...additional.filter((item) => !ids.has(item.id))]
}

function familyCopy<T extends Category | Beneficiary | Sender | Tag>(item: T): T {
  return { ...item, scope: 'family', ownerId: undefined }
}

function sanitizedSharedMovement(data: AppData, movement: Movement): Movement | null {
  if (!movementHasSharedPortion(data, movement)) return null
  if (isFamilyAccount(data, movement.accountId) || !movement.splits?.length) return structuredClone(movement)

  const sharedAllocations = movementAllocations(movement).filter((item) => item.shared)
  if (!sharedAllocations.length) return null
  const [primary, ...partials] = sharedAllocations
  const amount = Math.round(sharedAllocations.reduce((sum, item) => sum + item.amount, 0) * 100) / 100
  return {
    ...structuredClone(movement),
    amount,
    categoryId: primary.categoryId,
    description: primary.description ?? movement.description,
    comments: primary.comments,
    beneficiaryId: primary.beneficiaryId,
    tagId: primary.tagId,
    tagIds: primary.tagIds,
    shared: true,
    splits: partials.map((item, index) => ({
      id: `${movement.id}-shared-${index + 1}`,
      amount: item.amount,
      categoryId: item.categoryId,
      description: item.description,
      comments: item.comments,
      beneficiaryId: item.beneficiaryId,
      tagId: item.tagId,
      tagIds: item.tagIds,
      shared: true,
    })),
    sharedSettlementAmount: movement.sharedSettlementAmount,
    affectsAccountBalance: false,
  }
}

function sanitizedSharedPayment(payment: ScheduledPayment): ScheduledPayment | null {
  if (payment.shared && !payment.splits?.length) return structuredClone(payment)
  const sharedAllocations = movementAllocations(payment).filter((item) => item.shared)
  if (!sharedAllocations.length) return null
  const [primary, ...partials] = sharedAllocations
  return {
    ...structuredClone(payment),
    amount: Math.round(sharedAllocations.reduce((sum, item) => sum + item.amount, 0) * 100) / 100,
    categoryId: primary.categoryId,
    description: primary.description ?? payment.description,
    comments: primary.comments,
    beneficiaryId: primary.beneficiaryId,
    tagId: primary.tagId,
    tagIds: primary.tagIds,
    shared: true,
    splits: partials.map((item, index) => ({
      id: `${payment.id}-shared-${index + 1}`,
      amount: item.amount,
      categoryId: item.categoryId,
      description: item.description,
      comments: item.comments,
      beneficiaryId: item.beneficiaryId,
      tagId: item.tagId,
      tagIds: item.tagIds,
      shared: true,
    })),
    affectsAccountBalance: false,
  }
}

function referencedDirectoryIds(movements: Movement[], scheduledPayments: ScheduledPayment[]) {
  const categoryIds = new Set<string>()
  const beneficiaryIds = new Set<string>()
  const senderIds = new Set<string>()
  const tagIds = new Set<string>()
  for (const movement of movements) {
    for (const allocation of movementAllocations(movement)) {
      categoryIds.add(allocation.categoryId)
      if (allocation.beneficiaryId) beneficiaryIds.add(allocation.beneficiaryId)
    }
    if (movement.senderId) senderIds.add(movement.senderId)
    for (const allocation of movementAllocations(movement)) {
      allocation.tagIds.forEach((tagId) => tagIds.add(tagId))
    }
  }
  for (const payment of scheduledPayments) {
    for (const allocation of movementAllocations(payment)) {
      categoryIds.add(allocation.categoryId)
      if (allocation.beneficiaryId) beneficiaryIds.add(allocation.beneficiaryId)
    }
    for (const allocation of movementAllocations(payment)) {
      allocation.tagIds.forEach((tagId) => tagIds.add(tagId))
    }
  }
  return { categoryIds, beneficiaryIds, senderIds, tagIds }
}

function withMembershipSnapshot<T extends FamilyMembershipSnapshot>(item: T, members: User[]): T {
  if (!members.length || item.familyMemberIds?.length) return item
  return {
    ...item,
    familyMemberIds: members.map((member) => member.id),
    familyMemberNames: Object.fromEntries(members.map((member) => [member.id, member.name])),
  }
}

function applyServerMembershipSnapshots<T extends FamilyMembershipSnapshot & { id: string }>(
  localItems: T[],
  serverItems: T[],
) {
  const serverById = new Map(serverItems.map((item) => [item.id, item]))
  return localItems.map((item) => {
    const server = serverById.get(item.id)
    if (!server?.familyMemberIds?.length) return item
    return {
      ...item,
      familyMemberIds: server.familyMemberIds,
      familyMemberNames: server.familyMemberNames,
    }
  })
}

export function buildCloudPersistence(data: AppData, userId: UserId, members: User[] = []): CloudPersistencePayload {
  const familyAccountIds = new Set(data.accounts.filter((item) => item.scope === 'family').map((item) => item.id))
  for (const id of data.archivedFamilyAccountIds ?? []) {
    if (isFamilyAccount(data, id)) familyAccountIds.add(id)
  }
  const ownMovements = data.movements.filter((item) => item.authorId === userId)
  const ownSharedMovements = ownMovements
    .flatMap((item) => {
      const shared = sanitizedSharedMovement(data, item)
      return shared ? [shared] : []
    })
  const ownScheduledPayments = data.scheduledPayments.filter((item) => item.authorId === userId)
  const ownFamilyPayments = ownScheduledPayments.filter((item) => sanitizedSharedPayment(item) !== null)
  const familyPaymentIds = new Set(ownFamilyPayments.map((item) => item.id))
  const ownRecurringMovements = data.recurringMovements.filter((item) => item.authorId === userId)
  const ownFamilyRecurringMovements = ownRecurringMovements.filter((item) => item.shared || familyAccountIds.has(item.accountId))
  const familyRecurringIds = new Set(ownFamilyRecurringMovements.map((item) => item.id))
  const ownSharedReimbursements = data.reimbursements.filter((item) => item.authorId === userId)
  const ownSharedLoans = data.loans.filter((item) => item.authorId === userId)
  const ownSharedLoanRepayments = data.loanRepayments.filter((item) => item.authorId === userId)
  const ownSharedTransfers = data.transfers.filter((item) => item.authorId === userId && (familyAccountIds.has(item.fromAccountId) || familyAccountIds.has(item.toAccountId)))
  const familyMovementIds = new Set(ownSharedMovements.map((item) => item.id))
  const personalTagIds = new Set(data.tags.filter((item) => item.scope === 'personal' && item.ownerId === userId).map((item) => item.id))
  // Le rate sono un promemoria privato dell'autore. La famiglia riceve subito
  // l'intera quota condivisa tramite il primo movimento, non il piano rateale.
  const referenced = referencedDirectoryIds(ownSharedMovements, [])

  const sharedCategories = data.categories
    .filter((item) => item.scope === 'family' || referenced.categoryIds.has(item.id))
    .map(familyCopy)
  const sharedBeneficiaries = data.beneficiaries
    .filter((item) => item.scope === 'family' || referenced.beneficiaryIds.has(item.id))
    .map(familyCopy)
  const sharedSenders = data.senders
    .filter((item) => item.scope === 'family' || referenced.senderIds.has(item.id))
    .map(familyCopy)
  const sharedTags = data.tags
    .filter((item) => item.scope === 'family' || referenced.tagIds.has(item.id))
    .map(familyCopy)

  const sharedRecords: SharedRecordPayload[] = [
    ...ownSharedMovements.map((item) => ({ type: 'movement' as const, id: item.id, data: withMembershipSnapshot(item, members) })),
    ...ownSharedReimbursements.map((item) => ({ type: 'reimbursement' as const, id: item.id, data: withMembershipSnapshot(item, members) })),
    ...ownSharedTransfers.map((item) => ({ type: 'transfer' as const, id: item.id, data: withMembershipSnapshot(item, members) })),
    ...sharedCategories.map((item) => ({ type: 'category' as const, id: item.id, data: item })),
    ...sharedBeneficiaries.map((item) => ({ type: 'beneficiary' as const, id: item.id, data: item })),
    ...sharedSenders.map((item) => ({ type: 'sender' as const, id: item.id, data: item })),
    ...sharedTags.map((item) => ({ type: 'tag' as const, id: item.id, data: item })),
  ]

  return {
    privateData: {
      ...data,
      archivedFamilyAccountIds: undefined,
      settlementVisibility: data.settlementVisibility?.[userId] ? { [userId]: data.settlementVisibility[userId] } : undefined,
      mobileNavigation: data.mobileNavigation?.[userId] ? { [userId]: data.mobileNavigation[userId] } : undefined,
      accounts: data.accounts.filter((item) => item.scope === 'personal' && item.ownerId === userId),
      categories: data.categories.filter((item) => item.scope === 'personal' && item.ownerId === userId),
      beneficiaries: data.beneficiaries.filter((item) => item.scope === 'personal' && item.ownerId === userId),
      senders: data.senders.filter((item) => item.scope === 'personal' && item.ownerId === userId),
      tags: data.tags.filter((item) => item.scope === 'personal' && item.ownerId === userId),
      tagReportIds: data.tagReportIds.filter((id) => personalTagIds.has(id)),
      searchReports: data.searchReports.filter((report) => report.ownerId === userId),
      movements: ownMovements.filter((item) => !familyMovementIds.has(item.id)),
      scheduledPayments: ownScheduledPayments.filter((item) => !familyPaymentIds.has(item.id)),
      recurringMovements: ownRecurringMovements.filter((item) => !familyRecurringIds.has(item.id)),
      transfers: data.transfers.filter((item) => item.authorId === userId && !familyAccountIds.has(item.fromAccountId) && !familyAccountIds.has(item.toAccountId)),
      reimbursements: [],
      loans: [],
      loanRepayments: [],
    },
    familyPrivateData: {
      version: 3,
      defaultMovementAccountIds: data.defaultMovementAccountIds ?? {},
      accounts: [],
      archivedFamilyAccountIds: data.archivedFamilyAccountIds,
      categories: [],
      beneficiaries: [],
      senders: [],
      tags: [],
      tagReportIds: [],
      searchReports: [],
      movements: ownMovements.filter((item) => familyMovementIds.has(item.id)),
      // Mantieni la rata completa nella copia privata familiare dell'autore.
      scheduledPayments: ownFamilyPayments,
      recurringMovements: ownFamilyRecurringMovements,
      transfers: ownSharedTransfers,
      reimbursements: ownSharedReimbursements,
      loans: ownSharedLoans,
      loanRepayments: ownSharedLoanRepayments,
    },
    sharedRecords,
    ownedKeys: sharedRecords
      .filter((item) => transactionTypes.has(item.type))
      .map((item) => ({ type: item.type, id: item.id })),
  }
}

export function mergePrivateCloudData(
  personalData: Partial<AppData> | null,
  familyData: Partial<AppData> | null,
  userId?: UserId,
): Partial<AppData> | null {
  if (!personalData && !familyData) return null
  const personal = personalData ?? {}
  const family = familyData ?? {}
  return {
    ...personal,
    version: 3,
    defaultMovementAccountIds: { ...(personal.defaultMovementAccountIds ?? {}), ...(family.defaultMovementAccountIds ?? {}) },
    archivedFamilyAccountIds: family.archivedFamilyAccountIds,
    accounts: mergeById(personal.accounts ?? [], family.accounts ?? []),
    categories: mergeById(personal.categories ?? [], family.categories ?? []),
    beneficiaries: mergeById(personal.beneficiaries ?? [], family.beneficiaries ?? []),
    senders: mergeById(personal.senders ?? [], family.senders ?? []),
    tags: mergeById(personal.tags ?? [], family.tags ?? []),
    tagReportIds: [...new Set([...(personal.tagReportIds ?? []), ...(family.tagReportIds ?? [])])],
    searchReports: mergeById(personal.searchReports ?? [], family.searchReports ?? []),
    // Le copie private possono contenere residui di vecchie versioni. Un
    // movimento altrui deve arrivare soltanto dai record condivisi correnti,
    // così una cancellazione dell'autore non viene resuscitata da uno snapshot.
    movements: mergeById(family.movements ?? [], personal.movements ?? [])
      .filter((item) => !userId || item.authorId === userId),
    scheduledPayments: mergeById(family.scheduledPayments ?? [], personal.scheduledPayments ?? [])
      .filter((item) => !userId || item.authorId === userId),
    recurringMovements: mergeById(family.recurringMovements ?? [], personal.recurringMovements ?? [])
      .filter((item) => !userId || item.authorId === userId),
    transfers: mergeById(family.transfers ?? [], personal.transfers ?? [])
      .filter((item) => !userId || item.authorId === userId),
    reimbursements: mergeById(family.reimbursements ?? [], personal.reimbursements ?? [])
      .filter((item) => !userId || item.authorId === userId),
    loans: mergeById(family.loans ?? [], personal.loans ?? [])
      .filter((item) => !userId || item.authorId === userId),
    loanRepayments: mergeById(family.loanRepayments ?? [], personal.loanRepayments ?? [])
      .filter((item) => !userId || item.authorId === userId),
  }
}

export function mergeCloudPersistence(
  privateData: Partial<AppData> | null,
  records: SharedRecord[],
  fallback: AppData,
  archivedFamilyAccountIds?: string[],
) {
  const shared = {
    categories: [] as Category[],
    beneficiaries: [] as Beneficiary[],
    senders: [] as Sender[],
    tags: [] as Tag[],
    movements: [] as Movement[],
    scheduledPayments: [] as ScheduledPayment[],
    transfers: [] as AppData['transfers'],
    reimbursements: [] as AppData['reimbursements'],
    loans: [] as AppData['loans'],
    loanRepayments: [] as AppData['loanRepayments'],
    redirects: [] as Array<{ kind: DirectoryDeletionKind; oldId: string; replacementId?: string }>,
  }
  for (const record of records) {
    if (record.record_type === 'category') shared.categories.push(record.data as Category)
    if (record.record_type === 'beneficiary') shared.beneficiaries.push(record.data as Beneficiary)
    if (record.record_type === 'sender') shared.senders.push(record.data as Sender)
    if (record.record_type === 'directory_redirect') {
      const redirect = record.data as { kind?: DirectoryDeletionKind; oldId?: string; replacementId?: string }
      if ((redirect.kind === 'category' || redirect.kind === 'beneficiary' || redirect.kind === 'sender' || redirect.kind === 'tag') && redirect.oldId) {
        shared.redirects.push({ kind: redirect.kind, oldId: redirect.oldId, replacementId: redirect.replacementId })
      }
    }
    if (record.record_type === 'tag') shared.tags.push(record.data as Tag)
    if (record.record_type === 'movement') shared.movements.push(record.data as Movement)
    if (record.record_type === 'scheduled_payment') shared.scheduledPayments.push(record.data as ScheduledPayment)
    if (record.record_type === 'transfer') shared.transfers.push(record.data as AppData['transfers'][number])
    if (record.record_type === 'reimbursement') shared.reimbursements.push(record.data as AppData['reimbursements'][number])
    if (record.record_type === 'loan') shared.loans.push(record.data as AppData['loans'][number])
    if (record.record_type === 'loan_repayment') shared.loanRepayments.push(record.data as AppData['loanRepayments'][number])
  }
  const personal = privateData ?? {}
  // Per l'autore la copia privata conserva l'intero scontrino, mentre quella
  // condivisa puo contenerne solo la quota familiare. Manteniamo quindi i dati
  // privati completi, importando dal record server soltanto lo snapshot membri.
  const personalMovements = applyServerMembershipSnapshots(personal.movements ?? [], shared.movements)
  const personalPayments = applyServerMembershipSnapshots(personal.scheduledPayments ?? [], shared.scheduledPayments)
  const personalTransfers = applyServerMembershipSnapshots(personal.transfers ?? [], shared.transfers)
  const merged = hydrateData({
    ...personal,
    version: 3,
    archivedFamilyAccountIds: archivedFamilyAccountIds ?? personal.archivedFamilyAccountIds,
    categories: mergeById(personal.categories ?? [], shared.categories),
    beneficiaries: mergeById(personal.beneficiaries ?? [], shared.beneficiaries),
    senders: mergeById(personal.senders ?? [], shared.senders),
    tags: mergeById(personal.tags ?? [], shared.tags),
    movements: mergeById(personalMovements, shared.movements),
    scheduledPayments: mergeById(personalPayments, shared.scheduledPayments),
    transfers: mergeById(personalTransfers, shared.transfers),
    // Lo stato approvato o rifiutato dalla controparte vive nel record familiare:
    // deve prevalere sull'eventuale copia privata ancora ferma a "pending".
    reimbursements: mergeById(shared.reimbursements, personal.reimbursements ?? []),
    loans: mergeById(shared.loans, personal.loans ?? []),
    loanRepayments: mergeById(shared.loanRepayments, personal.loanRepayments ?? []),
  }, fallback)
  const redirectMap = new Map(shared.redirects.map((item) => [`${item.kind}:${item.oldId}`, item]))
  const finalReplacement = (redirect: typeof shared.redirects[number]) => {
    const seen = new Set([redirect.oldId])
    let replacementId = redirect.replacementId
    while (replacementId) {
      const next = redirectMap.get(`${redirect.kind}:${replacementId}`)
      if (!next || seen.has(replacementId)) break
      seen.add(replacementId)
      replacementId = next.replacementId
    }
    return replacementId
  }
  return shared.redirects.reduce(
    (current, redirect) => deleteDirectoryData(current, redirect.kind, redirect.oldId, finalReplacement(redirect)),
    merged,
  )
}
