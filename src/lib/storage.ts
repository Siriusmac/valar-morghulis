import { defaultData } from './seed'
import { materializeDuePayments } from './scheduled'
import { todayISO } from './format'
import type { AppData, Reimbursement, UserId } from '../types'

const STORAGE_KEY = 'skey:v3'
const VERSION_2_KEY = 'skey:v2'
const LEGACY_KEY = 'skey:v1'
const PREVIOUS_STORAGE_KEYS = ['valar-morghulis:v3', 'valar-morghulis:v2', 'valar-morghulis:v1'] as const

interface LegacyExpense {
  id: string
  authorId: UserId
  payerId: UserId
  amount: number
  date: string
  description: string
  categoryId: string
  beneficiaryId: string
  accountId: string
  shared: boolean
  createdAt: string
}

interface LegacyData {
  accounts?: Array<Omit<AppData['accounts'][number], 'scope'> & { scope?: 'family' | 'personal' }>
  categories?: Array<Omit<AppData['categories'][number], 'movementType'> & { movementType?: 'expense' | 'income' }>
  beneficiaries?: AppData['beneficiaries']
  senders?: AppData['senders']
  expenses?: LegacyExpense[]
  reimbursements?: Array<Omit<Reimbursement, 'fromAccountId' | 'toAccountId'> & { fromAccountId?: string; toAccountId?: string }>
}

export function loadData(storageKey = STORAGE_KEY, fallbackData: AppData = defaultData): AppData {
  try {
    const raw = localStorage.getItem(storageKey)
      ?? (storageKey === STORAGE_KEY ? localStorage.getItem(PREVIOUS_STORAGE_KEYS[0]) : null)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppData>
      if (parsed.version === 3) return hydrateData(parsed, fallbackData)
    }
    if (storageKey !== STORAGE_KEY) return structuredClone(fallbackData)
    const version2Raw = localStorage.getItem(VERSION_2_KEY) ?? localStorage.getItem(PREVIOUS_STORAGE_KEYS[1])
    if (version2Raw) return hydrateData(JSON.parse(version2Raw) as Partial<AppData>, fallbackData)
    const legacyRaw = localStorage.getItem(LEGACY_KEY) ?? localStorage.getItem(PREVIOUS_STORAGE_KEYS[2])
    if (!legacyRaw) return structuredClone(fallbackData)
    return hydrateData(migrateLegacy(JSON.parse(legacyRaw) as LegacyData), fallbackData)
  } catch {
    return structuredClone(fallbackData)
  }
}

function mergeMissingById<T extends { id: string }>(current: T[] | undefined, defaults: T[]) {
  const items = current ?? []
  const ids = new Set(items.map((item) => item.id))
  return [...items, ...defaults.filter((item) => !ids.has(item.id))]
}

export function hydrateData(data: Partial<AppData>, fallbackData: AppData = defaultData): AppData {
  return materializeDuePayments(normalizeData(data, fallbackData), todayISO())
}

function normalizeData(data: Partial<AppData>, fallbackData: AppData = defaultData): AppData {
  const base = structuredClone(fallbackData)
  const archivedFamilyAccountIds = data.archivedFamilyAccountIds?.length
    ? [...new Set(data.archivedFamilyAccountIds)].sort()
    : undefined
  const accounts = mergeMissingById(data.accounts, base.accounts)
    .filter((account) => account.scope !== 'family' || !archivedFamilyAccountIds?.includes(account.id))
  const deletedTagIds = data.deletedTagIds ?? []
  const deletedCategoryIds = data.deletedCategoryIds ?? []
  const deletedBeneficiaryIds = data.deletedBeneficiaryIds ?? []
  const deletedSenderIds = data.deletedSenderIds ?? []
  const fallbackAccount = (userId: UserId) => accounts.find((item) => item.scope === 'personal' && item.ownerId === userId)?.id ?? ''
  return {
    ...data,
    version: 3,
    defaultMovementAccountIds: data.defaultMovementAccountIds ?? {},
    accounts,
    archivedFamilyAccountIds,
    categories: mergeMissingById(data.categories, base.categories).filter((item) => !deletedCategoryIds.includes(item.id)),
    deletedCategoryIds,
    beneficiaries: mergeMissingById(data.beneficiaries, base.beneficiaries).filter((item) => !deletedBeneficiaryIds.includes(item.id)),
    senders: mergeMissingById(data.senders, base.senders).filter((item) => !deletedSenderIds.includes(item.id)),
    deletedBeneficiaryIds,
    deletedSenderIds,
    tags: mergeMissingById(data.tags, base.tags).filter((item) => !deletedTagIds.includes(item.id)),
    deletedTagIds,
    tagReportIds: (data.tagReportIds ?? base.tagReportIds).filter((id) => !deletedTagIds.includes(id)),
    searchReports: data.searchReports ?? base.searchReports,
    movements: data.movements ?? [],
    scheduledPayments: data.scheduledPayments ?? [],
    recurringMovements: data.recurringMovements ?? [],
    transfers: data.transfers ?? [],
    loans: data.loans ?? [],
    loanRepayments: data.loanRepayments ?? [],
    reimbursements: (data.reimbursements ?? []).map((item) => ({
      ...item,
      fromAccountId: item.fromAccountId || fallbackAccount(item.fromId),
      toAccountId: item.toAccountId || fallbackAccount(item.toId),
    })),
  }
}

export function hasMeaningfulUserData(data: AppData, userId: UserId) {
  const personalAccounts = data.accounts.filter((account) => account.scope === 'personal' && account.ownerId === userId)
  return data.movements.length > 0
    || data.scheduledPayments.length > 0
    || data.recurringMovements.length > 0
    || data.transfers.length > 0
    || data.reimbursements.length > 0
    || data.loans.length > 0
    || data.loanRepayments.length > 0
    || data.beneficiaries.length > 0
    || data.senders.length > 0
    || data.tags.length > 0
    || data.searchReports.length > 0
    || personalAccounts.some((account) => account.type !== 'cash' || account.openingBalance !== 0)
}

export function mergeAppData(remote: Partial<AppData>, local: AppData, fallbackData: AppData): AppData {
  const remoteData = hydrateData(remote, fallbackData)
  return hydrateData({
    ...remoteData,
    settlementVisibility: { ...remoteData.settlementVisibility, ...local.settlementVisibility },
    mobileNavigation: { ...remoteData.mobileNavigation, ...local.mobileNavigation },
    defaultMovementAccountIds: { ...(remoteData.defaultMovementAccountIds ?? {}), ...(local.defaultMovementAccountIds ?? {}) },
    archivedFamilyAccountIds: [...new Set([...(remoteData.archivedFamilyAccountIds ?? []), ...(local.archivedFamilyAccountIds ?? [])])],
    accounts: mergePreferredById(local.accounts, remoteData.accounts),
    categories: mergePreferredById(local.categories, remoteData.categories),
    deletedCategoryIds: [...new Set([...(local.deletedCategoryIds ?? []), ...(remoteData.deletedCategoryIds ?? [])])],
    beneficiaries: mergePreferredById(local.beneficiaries, remoteData.beneficiaries),
    senders: mergePreferredById(local.senders, remoteData.senders),
    deletedBeneficiaryIds: [...new Set([...(local.deletedBeneficiaryIds ?? []), ...(remoteData.deletedBeneficiaryIds ?? [])])],
    deletedSenderIds: [...new Set([...(local.deletedSenderIds ?? []), ...(remoteData.deletedSenderIds ?? [])])],
    tags: mergePreferredById(local.tags, remoteData.tags),
    deletedTagIds: [...new Set([...(local.deletedTagIds ?? []), ...(remoteData.deletedTagIds ?? [])])],
    tagReportIds: [...new Set([...local.tagReportIds, ...remoteData.tagReportIds])],
    searchReports: mergePreferredById(local.searchReports, remoteData.searchReports),
    movements: mergePreferredById(local.movements, remoteData.movements),
    scheduledPayments: mergePreferredById(local.scheduledPayments, remoteData.scheduledPayments),
    recurringMovements: mergePreferredById(local.recurringMovements, remoteData.recurringMovements),
    transfers: mergePreferredById(local.transfers, remoteData.transfers),
    reimbursements: mergePreferredById(remoteData.reimbursements, local.reimbursements),
    loans: mergePreferredById(remoteData.loans, local.loans),
    loanRepayments: mergePreferredById(remoteData.loanRepayments, local.loanRepayments),
  }, fallbackData)
}

export function mergePendingAppData(remote: Partial<AppData>, local: AppData, fallbackData: AppData, userId: UserId): AppData {
  const remoteData = hydrateData(remote, fallbackData)
  const merged = mergeAppData(remoteData, local, fallbackData)
  const preserveLocalAuthoredState = <T extends { authorId: UserId }>(localItems: T[], remoteItems: T[]) => [
    ...localItems.filter((item) => item.authorId === userId),
    ...remoteItems.filter((item) => item.authorId !== userId),
  ]
  return hydrateData({
    ...merged,
    // Se esiste un salvataggio locale pendente, l'elenco dell'autore è
    // autorevole anche per le cancellazioni. I record degli altri membri
    // continuano invece ad arrivare dal database.
    movements: preserveLocalAuthoredState(local.movements, remoteData.movements),
    scheduledPayments: preserveLocalAuthoredState(local.scheduledPayments, remoteData.scheduledPayments),
    recurringMovements: preserveLocalAuthoredState(local.recurringMovements, remoteData.recurringMovements),
    transfers: preserveLocalAuthoredState(local.transfers, remoteData.transfers),
  }, fallbackData)
}

export function mergeConcurrentPendingAppData(
  remote: Partial<AppData>,
  local: AppData,
  baseline: Pick<AppData, 'movements' | 'scheduledPayments' | 'recurringMovements' | 'transfers'>,
  fallbackData: AppData,
  userId: UserId,
): AppData {
  const remoteData = hydrateData(remote, fallbackData)
  const merged = mergeAppData(remoteData, local, fallbackData)
  const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right)
  const mergeAuthored = <T extends { id: string; authorId: UserId }>(localItems: T[], remoteItems: T[], baseItems: T[]) => {
    const localById = new Map(localItems.filter((item) => item.authorId === userId).map((item) => [item.id, item]))
    const remoteById = new Map(remoteItems.filter((item) => item.authorId === userId).map((item) => [item.id, item]))
    const baseById = new Map(baseItems.filter((item) => item.authorId === userId).map((item) => [item.id, item]))
    const authoredIds = new Set([...baseById.keys(), ...localById.keys(), ...remoteById.keys()])
    const authored: T[] = []
    for (const id of authoredIds) {
      const localItem = localById.get(id)
      const baseItem = baseById.get(id)
      const remoteItem = remoteById.get(id)
      const localChanged = !same(localItem, baseItem)
      const resolved = localChanged ? localItem : remoteItem
      if (resolved) authored.push(resolved)
    }
    return [...authored, ...remoteItems.filter((item) => item.authorId !== userId)]
  }
  return hydrateData({
    ...merged,
    movements: mergeAuthored(local.movements, remoteData.movements, baseline.movements),
    scheduledPayments: mergeAuthored(local.scheduledPayments, remoteData.scheduledPayments, baseline.scheduledPayments),
    recurringMovements: mergeAuthored(local.recurringMovements, remoteData.recurringMovements, baseline.recurringMovements),
    transfers: mergeAuthored(local.transfers, remoteData.transfers, baseline.transfers),
  }, fallbackData)
}

function mergePreferredById<T extends { id: string }>(preferred: T[], existing: T[]) {
  const preferredIds = new Set(preferred.map((item) => item.id))
  return [...preferred, ...existing.filter((item) => !preferredIds.has(item.id))]
}

function migrateLegacy(legacy: LegacyData): AppData {
  const base = structuredClone(defaultData)
  const accounts = legacy.accounts?.map((item) => ({ ...item, scope: item.scope ?? 'personal' as const })) ?? base.accounts
  const fallbackAccount = (userId: UserId) => accounts.find((item) => item.ownerId === userId)?.id ?? base.accounts.find((item) => item.ownerId === userId)!.id
  return {
    version: 3,
    defaultMovementAccountIds: {},
    accounts,
    categories: legacy.categories?.map((item) => ({ ...item, movementType: item.movementType ?? 'expense' as const })) ?? base.categories,
    beneficiaries: legacy.beneficiaries ?? base.beneficiaries,
    senders: legacy.senders ?? base.senders,
    tags: base.tags,
    tagReportIds: base.tagReportIds,
    searchReports: base.searchReports,
    movements: legacy.expenses?.map(({ payerId, ...item }) => ({ ...item, type: 'expense' as const, memberId: payerId })) ?? base.movements,
    transfers: [],
    scheduledPayments: [],
    recurringMovements: [],
    reimbursements: legacy.reimbursements?.map((item) => ({
      ...item,
      fromAccountId: item.fromAccountId ?? fallbackAccount(item.fromId),
      toAccountId: item.toAccountId ?? fallbackAccount(item.toId),
    })) ?? [],
    loans: [],
    loanRepayments: [],
  }
}

export function saveData(data: AppData, storageKey = STORAGE_KEY) {
  localStorage.setItem(storageKey, JSON.stringify(data))
}

export function resetData() {
  localStorage.removeItem(STORAGE_KEY)
  localStorage.removeItem(VERSION_2_KEY)
  localStorage.removeItem(LEGACY_KEY)
  return structuredClone(defaultData)
}
