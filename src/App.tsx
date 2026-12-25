import { ArrowRight, CheckCircle2, LoaderCircle, Scale } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AppShell } from './components/AppShell'
import { BankInstitutionPrompt } from './components/BankInstitutionPrompt'
import { Login } from './components/Login'
import { Modal } from './components/Modal'
import { CloudAccess, type FamilySession } from './features/CloudAccess'
import { accountBalance, reimbursementPlan, sharedBalance, visibleMovements } from './lib/calculations'
import { formatDate, formatMoney, makeId, todayISO } from './lib/format'
import { createPersonalStarterData, createStarterData, users } from './lib/seed'
import { hasMeaningfulUserData, hydrateData, loadData, saveData } from './lib/storage'
import { deleteMovementData, repeatMovementDraft, saveMovementData, type MovementAdditions } from './lib/movements'
import { changeInstallmentAccount } from './lib/scheduled'
import { bindCloudSaveSnapshot, blockCloudSave, clearCloudSavePending, cloudSaveRetryDelay, cloudSnapshotsEqual, createCloudWorkspace, createCloudWriteQueue, isCloudRevisionConflict, markCloudSavePending, preserveCloudRecovery, readLatestCloudRecovery, readPendingCloudSave, recordCloudSaveFailure, type CloudSyncStatus } from './lib/cloudSync'
import { captureLocalRecoveryArchive, clearArchivedWorkspaceCopies, persistLocalRecoveryArchive, readLocalRecoveryArchives, type LocalRecoveryArchive } from './lib/localRecoveryArchive'
import { SyncProtection } from './components/SyncProtection'
import { deleteDirectoryData, type DirectoryDeletionKind } from './lib/directories'
import { deleteAccountData, type AccountDeletionMode } from './lib/accounts'
import { deleteTransferData, saveTransferData } from './lib/transfers'
import { resolveBankFeeCategory } from './lib/bankFees'
import { advanceRecurringMovement, recurringMovementDraft } from './lib/recurring'
import { createCommissionedPurchase, familyContacts, inviteContact, issueCommissionedPurchaseReimbursement, loadContactData, removeContact, respondToCommissionedPurchase, respondToCommissionedPurchaseReimbursement, withdrawContactInvitation, type ContactData } from './lib/contacts'
import { debtCompensationAccountId, isPurchaseReimbursement, reconcileConfirmedCommissionedIncomes } from './lib/commissioned'
import { reconcileConfirmedLoanPurchases } from './lib/loans'
import { cloudAuthEnabled } from './lib/supabase'
import type { Account, AppData, Beneficiary, Category, CommissionedPurchase, Contact, Loan, LoanRepayment, Movement, MovementType, PageId, RecurringMovement, Reimbursement, ReimbursementAccountReference, Sender, Transfer, User, UserId } from './types'
import type { CommissionedPurchaseDraft } from './features/MovementForm'
import type { LoanDraft, LoanRepaymentDraft } from './features/ReimbursementsPage'
import type { ComposerType } from './components/MovementTypeSelector'

const MovementList = lazy(() => import('./components/MovementList').then((module) => ({ default: module.MovementList })))
const Dashboard = lazy(() => import('./features/Dashboard').then((module) => ({ default: module.Dashboard })))
const GuidePage = lazy(() => import('./features/GuidePage').then((module) => ({ default: module.GuidePage })))
const MovementForm = lazy(() => import('./features/MovementForm').then((module) => ({ default: module.MovementForm })))
const MovementsPage = lazy(() => import('./features/MovementsPage').then((module) => ({ default: module.MovementsPage })))
const AccountsPage = lazy(() => import('./features/ManagementPages').then((module) => ({ default: module.AccountsPage })))
const BudgetPage = lazy(() => import('./features/BudgetPage').then((module) => ({ default: module.BudgetPage })))
const BeneficiariesPage = lazy(() => import('./features/ManagementPages').then((module) => ({ default: module.BeneficiariesPage })))
const CategoriesPage = lazy(() => import('./features/ManagementPages').then((module) => ({ default: module.CategoriesPage })))
const TagsPage = lazy(() => import('./features/ManagementPages').then((module) => ({ default: module.TagsPage })))
const SearchReportsPage = lazy(() => import('./features/SearchReportsPage').then((module) => ({ default: module.SearchReportsPage })))
const ScheduledPaymentsPage = lazy(() => import('./features/ScheduledPaymentsPage').then((module) => ({ default: module.ScheduledPaymentsPage })))
const TransferForm = lazy(() => import('./features/TransferForm').then((module) => ({ default: module.TransferForm })))
const AccountSettings = lazy(() => import('./features/AccountSettings').then((module) => ({ default: module.AccountSettings })))
const ContactsPage = lazy(() => import('./features/ContactsPage').then((module) => ({ default: module.ContactsPage })))
const ReimbursementsPage = lazy(() => import('./features/ReimbursementsPage').then((module) => ({ default: module.ReimbursementsPage })))

type DetailsModalState = {
  type: 'details'
  title: string
  filter: (movement: Movement) => boolean
  amount?: (movement: Movement) => number
  accountId?: string
  transferFilter?: (transfer: Transfer) => boolean
  transferAmount?: (transfer: Transfer) => number
}

type ModalState =
  | { type: 'movement'; movement?: Movement; repeat?: Movement; initialType?: MovementType; initialComposerType?: ComposerType; recurringId?: string; returnTo?: DetailsModalState }
  | { type: 'reimburse' }
  | { type: 'transfer'; transfer?: Transfer; returnTo?: DetailsModalState }
  | DetailsModalState
  | null

type BankInstitutionRequest = {
  account: Account
  resolve: (account?: Account) => void
}

type SettlementMethod = NonNullable<Reimbursement['settlementMethod']> | 'work'

interface ReimbursementSubmission {
  amount: number
  fromAccountId?: string
  toAccountId?: string
  counterpartId: string
  settlementMethod: SettlementMethod
  description?: string
}

interface MultiReimbursementSelection {
  selected: boolean
  amount: string
  toAccountId: string
  settlementMethod: SettlementMethod
  description: string
}

const emptyContactData: ContactData = { friends: [], invitations: [], purchases: [] }

export default function App() {
  if (cloudAuthEnabled) return <CloudAccess>{(context) => <FinanceApp key={`${context.familyId}:${context.user.id}`} cloud={context} />}</CloudAccess>
  return <FinanceApp />
}

function FinanceApp({ cloud }: { cloud?: FamilySession }) {
  const cloudEnabled = Boolean(cloud)
  const appUsers = cloud?.members ?? users
  const baseStorageKey = cloud ? `skey:family:${cloud.familyId}:user:${cloud.user.id}:v3` : undefined
  const [workspace] = useState(() => {
    if (!cloud) return undefined
    const base = `skey:family:${cloud.familyId}:user:${cloud.user.id}:v3`
    let previous = base
    try {
      previous = sessionStorage.getItem(`${base}:workspace`) ?? base
      migrateBrowserStorageKey(`valar-morghulis:family:${cloud.familyId}:user:${cloud.user.id}:v3`, base)
      const navigation = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined
      return { key: createCloudWorkspace(base, navigation?.type === 'reload'), initialKey: undefined, failed: false }
    } catch {
      return { key: `${base}:tab:${crypto.randomUUID()}`, initialKey: previous, failed: true }
    }
  })
  const storageKey = workspace?.key
  const starterData = cloud ? (cloud.personalMode ? createPersonalStarterData(cloud.user.id) : createStarterData(cloud.user.id, cloud.sharedAccounts)) : undefined
  const initialUserId = (() => {
    if (cloud) return cloud.user.id
    const demoUser = new URLSearchParams(window.location.search).get('demo')
    if (demoUser === 'simone' || demoUser === 'anna') return demoUser
    return (sessionStorage.getItem('skey:user') ?? sessionStorage.getItem('vm:user')) as UserId | null
  })()
  const [data, setData] = useState<AppData>(() => {
    const loaded = cloud ? loadData(workspace?.initialKey ?? storageKey, starterData!) : loadData()
    return initialUserId ? reconcileConfirmedLoanPurchases(loaded, initialUserId, appUsers) : loaded
  })
  const [userId, setUserId] = useState<UserId | null>(initialUserId)
  const [page, setPage] = useState<PageId>(() => {
    const requested = new URLSearchParams(window.location.search).get('page')
    return ['dashboard', 'movements', 'scheduled', 'reimbursements', 'accounts', 'budgets', 'categories', 'beneficiaries', 'tags', 'search-reports', 'contacts', 'guide', 'account'].includes(requested ?? '') ? requested as PageId : 'dashboard'
  })
  const [modal, setModal] = useState<ModalState>(null)
  const [bankInstitutionRequest, setBankInstitutionRequest] = useState<BankInstitutionRequest | null>(null)
  const [toast, setToast] = useState('')
  const [contactData, setContactData] = useState<ContactData>(emptyContactData)
  const [cloudDataReady, setCloudDataReady] = useState(!cloud)
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>(cloud ? 'pending' : 'synced')
  const [checkingRemote, setCheckingRemote] = useState(Boolean(cloud))
  const [recoveryError, setRecoveryError] = useState('')
  const [storageIssue, setStorageIssue] = useState(Boolean(workspace?.failed))
  const [localArchives, setLocalArchives] = useState<LocalRecoveryArchive[]>([])
  const [recoveryCopy, setRecoveryCopy] = useState<AppData | undefined>(() => baseStorageKey ? readLatestCloudRecovery(baseStorageKey) : undefined)
  const [viewGeneration, setViewGeneration] = useState(0)
  useEffect(() => {
    if (!baseStorageKey) return
    let cancelled = false
    void readLocalRecoveryArchives(baseStorageKey).then((records) => {
      if (!cancelled) setLocalArchives((current) => [...new Map([...records, ...current].map((record) => [record.id, record])).values()])
    }).catch(() => { /* Normal use does not require the optional repair archive. */ })
    return () => { cancelled = true }
  }, [baseStorageKey])
  const blocked = useRef(Boolean(workspace?.failed || (storageKey && readPendingCloudSave(storageKey)?.blocked)))
  const storageRecovered = useRef(false)
  const inputDirty = useRef(false)
  const inputEpoch = useRef(0)
  useLayoutEffect(() => { if (!modal) inputDirty.current = false }, [modal])
  const currentData = useRef(data)
  useLayoutEffect(() => { currentData.current = data }, [data])
  const protectConflict = useCallback(() => {
    blocked.current = true
    setCloudSyncStatus('conflict')
    if (storageKey) { try { blockCloudSave(storageKey) } catch { /* Keep the in-memory copy blocked even if storage is full. */ } }
  }, [storageKey])
  const [runCloudWrite] = useState(() => {
    const queue = createCloudWriteQueue()
    return async <T,>(operation: () => Promise<T>): Promise<T> => {
      try { return await queue(operation) }
      catch (reason) { if (isCloudRevisionConflict(reason)) protectConflict(); throw reason }
    }
  })
  const cloudSaveRunning = useRef(false)
  const reimbursementSubmitting = useRef(false)
  const cloudRefreshRunning = useRef(false)
  const cloudInitialized = useRef(false)
  const lastPersistedData = useRef(data)
  const cloudRetryTimer = useRef<number | undefined>(undefined)
  const flushCloudSave = useRef<() => Promise<void>>(async () => undefined)
  const refreshRemoteData = useRef<() => Promise<void>>(async () => undefined)
  const remoteRefreshPending = useRef(false)
  const [refreshGeneration, setRefreshGeneration] = useState(0)
  const skipNextCloudSave = useRef<AppData | null>(null)
  const sharedRefreshTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!cloud || !storageKey) return
    const fallback = () => cloud.personalMode ? createPersonalStarterData(cloud.user.id) : createStarterData(cloud.user.id, cloud.sharedAccounts)
    const scheduleRetry = (delay: number) => {
      window.clearTimeout(cloudRetryTimer.current)
      cloudRetryTimer.current = window.setTimeout(() => { void flushCloudSave.current() }, delay)
    }
    refreshRemoteData.current = async () => {
      if (!cloudInitialized.current || blocked.current) return
      if (cloudSaveRunning.current || cloudRefreshRunning.current || readPendingCloudSave(storageKey)) {
        remoteRefreshPending.current = true
        return
      }
      remoteRefreshPending.current = false
      cloudRefreshRunning.current = true
      const beforeLoad = currentData.current
      try {
        await runCloudWrite(async () => {
          const remoteData = await cloud.loadAppData()
          if (blocked.current) return
          if (!remoteData) {
            // A missing snapshot is not permission to upload a cached archive.
            if (hasMeaningfulUserData(beforeLoad, cloud.user.id)) protectConflict()
            else setCloudSyncStatus('synced')
            return
          }
          const remote = hydrateData(remoteData, fallback())
          const pendingAfterLoad = readPendingCloudSave(storageKey)
          const remoteChanged = !cloudSnapshotsEqual(remote, beforeLoad)
          const localChanged = Boolean(pendingAfterLoad || inputDirty.current || !cloudSnapshotsEqual(currentData.current, beforeLoad))
          if (remoteChanged && localChanged) {
            protectConflict()
            return
          }
          // An unchanged response must not replace work entered during the request.
          if (!remoteChanged) {
            setCloudSyncStatus(pendingAfterLoad ? 'pending' : 'synced')
            return
          }
          skipNextCloudSave.current = remote
          setData(remote)
          setCloudSyncStatus('synced')
        })
      } catch (reason) {
        // Keep the last acknowledged revision: the server still rejects stale writes.
        // A temporary read failure is not evidence of another session or a conflict.
        if (!blocked.current) setCloudSyncStatus(browserIsOffline() ? 'offline' : 'error')
        throw reason
      } finally {
        cloudRefreshRunning.current = false
        if (remoteRefreshPending.current && !blocked.current) {
          // Wait for React to commit this snapshot before comparing the next one.
          setRefreshGeneration((generation) => generation + 1)
        }
      }
    }
    flushCloudSave.current = async () => {
      if (blocked.current) return
      if (cloudSaveRunning.current) return
      const pending = readPendingCloudSave(storageKey)
      if (!pending) {
        setCloudSyncStatus('synced')
        return
      }
      if (navigator.onLine === false) {
        setCloudSyncStatus('offline')
        return
      }
      cloudSaveRunning.current = true
      window.clearTimeout(cloudRetryTimer.current)
      setCloudSyncStatus('syncing')
      let retryImmediately = false
      let refreshAfterSave = false
      try {
        const bound = bindCloudSaveSnapshot(storageKey, pending.mutationId, currentData.current)
        if (!bound?.snapshot) { retryImmediately = true; return }
        const dataToSave = bound.snapshot
        const inputAtSave = inputEpoch.current
        await runCloudWrite(() => {
          if (blocked.current) throw new Error('app_data_revision_conflict')
          return cloud.saveAppData(dataToSave, pending.mutationId)
        })
        if (blocked.current) return
        const latest = currentData.current
        const sameSnapshot = JSON.stringify(latest) === JSON.stringify(dataToSave)
        if (!sameSnapshot && readPendingCloudSave(storageKey)?.mutationId === pending.mutationId) {
          markCloudSavePending(storageKey)
        }
        const cleared = sameSnapshot && clearCloudSavePending(storageKey, pending.mutationId)
        if (cleared) {
          if (inputEpoch.current === inputAtSave) inputDirty.current = false
          setCloudSyncStatus('synced')
          refreshAfterSave = remoteRefreshPending.current
          remoteRefreshPending.current = false
        } else {
          setCloudSyncStatus('pending')
          retryImmediately = true
        }
      } catch (reason) {
        if (isCloudRevisionConflict(reason)) {
          protectConflict()
        } else {
          const failed = recordCloudSaveFailure(storageKey, pending.mutationId)
          setCloudSyncStatus(browserIsOffline() ? 'offline' : 'error')
          scheduleRetry(cloudSaveRetryDelay(failed?.attempts ?? 1))
        }
      } finally {
        cloudSaveRunning.current = false
        if (retryImmediately) scheduleRetry(0)
        else if (refreshAfterSave) void refreshRemoteData.current().catch(() => {
          remoteRefreshPending.current = true
        })
      }
    }
    return () => window.clearTimeout(cloudRetryTimer.current)
  }, [cloud, runCloudWrite, storageKey, protectConflict])
  useEffect(() => {
    if (!refreshGeneration || !remoteRefreshPending.current || cloudRefreshRunning.current) return
    void refreshRemoteData.current().catch(() => { remoteRefreshPending.current = true })
  }, [refreshGeneration])
  useEffect(() => {
    if (!cloud || !storageKey) return
    // Auth refreshes recreate the context object, not the financial workspace.
    // After bootstrap they must use the ordinary, draft-aware background refresh.
    if (cloudInitialized.current) {
      void refreshRemoteData.current().catch(() => { remoteRefreshPending.current = true })
      return
    }
    let cancelled = false
    const sync = async () => {
      const fallback = cloud.personalMode ? createPersonalStarterData(cloud.user.id) : createStarterData(cloud.user.id, cloud.sharedAccounts)
      const remoteData = await runCloudWrite(() => cloud.loadAppData())
      if (cancelled) return
      const localData = loadData(workspace?.initialKey ?? storageKey, fallback)
      const pending = readPendingCloudSave(storageKey)
      const importKey = cloudImportKey(cloud.familyId, cloud.user.id)
      const shouldImportLocal = !localStorage.getItem(importKey) && hasMeaningfulUserData(localData, cloud.user.id)
      const resolved = remoteData ? hydrateData(remoteData, fallback) : localData
      // Lost acknowledgements and old protection markers need no review when the
      // complete local archive is already identical to the acknowledged server copy.
      const alreadyAcknowledged = Boolean(!workspace?.failed && remoteData && cloudSnapshotsEqual(localData, resolved))
      if ((blocked.current || pending?.blocked || (remoteData && (pending || shouldImportLocal))) && !alreadyAcknowledged) {
        cloudInitialized.current = true
        setCloudDataReady(true)
        setCheckingRemote(false)
        protectConflict()
        return
      }
      if (alreadyAcknowledged) {
        if (pending && !clearCloudSavePending(storageKey, pending.mutationId)) throw new Error('pending_changed')
        if (blocked.current || pending?.blocked) cloud.resumeSnapshotWrites?.()
        blocked.current = false
      }

      // A merged snapshot is a new mutation, never a retry with a changed payload.
      const needsSave = !alreadyAcknowledged && Boolean(pending || !remoteData || shouldImportLocal)
      saveData(resolved, storageKey)
      if (needsSave) markCloudSavePending(storageKey)
      localStorage.setItem(importKey, '1')
      skipNextCloudSave.current = resolved
      setData(resolved)
      cloudInitialized.current = true
      setCloudDataReady(true)
      setCheckingRemote(false)
      setCloudSyncStatus(needsSave ? 'pending' : 'synced')
      if (needsSave) void flushCloudSave.current()
    }
    void sync().catch(() => {
      if (cancelled) return
      cloudInitialized.current = true
      setCloudDataReady(true)
      setCheckingRemote(false)
      protectConflict()
      setToast('Cloud non raggiungibile: i dati restano salvati su questo dispositivo')
    })
    return () => { cancelled = true }
  }, [cloud, runCloudWrite, storageKey, protectConflict, workspace])
  useLayoutEffect(() => {
    // Do not allocate another full cache before the initial server read has completed.
    if (cloudEnabled && !cloudDataReady) return
    try {
      if (workspace?.failed && !storageRecovered.current) throw new Error('workspace_storage_unavailable')
      const changed = !cloudSnapshotsEqual(lastPersistedData.current, data)
      if (storageKey) saveData(data, storageKey)
      else saveData(data)
      lastPersistedData.current = data
      if (!cloudEnabled || !cloudDataReady || !storageKey) return
      if (blocked.current) return
      if (skipNextCloudSave.current === data) {
        skipNextCloudSave.current = null
        return
      }
      skipNextCloudSave.current = null
      // A render or an equivalent derived object is not a financial mutation.
      if (!changed) return
      markCloudSavePending(storageKey)
      const timer = window.setTimeout(() => { void flushCloudSave.current() }, 0)
      return () => window.clearTimeout(timer)
    } catch {
      if (cloudEnabled) {
        blocked.current = true
        queueMicrotask(() => {
          protectConflict()
          setStorageIssue(true)
          setCheckingRemote(false)
          setRecoveryError('Spazio locale non disponibile: scarica la copia locale prima di chiudere la pagina. I salvataggi sono sospesi.')
        })
      }
    }
  }, [cloudEnabled, cloudDataReady, data, storageKey, workspace, protectConflict])
  useEffect(() => {
    if (!cloud || !storageKey) return
    const synchronize = () => {
      if (readPendingCloudSave(storageKey)) void flushCloudSave.current()
      else void refreshRemoteData.current().catch(() => { remoteRefreshPending.current = true })
    }
    const handleOffline = () => { if (readPendingCloudSave(storageKey)) setCloudSyncStatus('offline') }
    const handleVisibility = () => { if (document.visibilityState === 'visible') synchronize() }
    // Personal snapshots have no Realtime feed. Refresh while the app is visible,
    // and on restoration from the browser's back/forward cache.
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) synchronize()
    }, 30_000)
    window.addEventListener('pageshow', synchronize)
    window.addEventListener('online', synchronize)
    window.addEventListener('focus', synchronize)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.clearInterval(poll)
      window.removeEventListener('pageshow', synchronize)
      window.removeEventListener('online', synchronize)
      window.removeEventListener('focus', synchronize)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [cloud, storageKey])
  useEffect(() => {
    if (!cloud || !cloudDataReady || !cloud.subscribeToSharedData) return
    const refresh = () => {
      window.clearTimeout(sharedRefreshTimer.current)
      sharedRefreshTimer.current = window.setTimeout(() => {
        void refreshRemoteData.current().catch(() => setToast('Aggiornamento familiare non riuscito: riproveremo automaticamente'))
      }, 250)
    }
    const unsubscribe = cloud.subscribeToSharedData(refresh, (status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        setToast('Collegamento in tempo reale interrotto: i salvataggi continuano e la connessione verrà ripristinata')
      }
    })
    return () => {
      window.clearTimeout(sharedRefreshTimer.current)
      unsubscribe()
    }
  }, [cloud, cloudDataReady])
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(timer) }, [toast])
  const refreshContacts = useCallback(async () => {
    if (!cloud) return
    try {
      const nextContactData = await loadContactData(cloud.user.id)
      const nextContacts = mergeContacts(
        familyContacts(appUsers, cloud.user.id, cloud.familyName),
        nextContactData.friends,
      )
      setContactData(nextContactData)
      setData((current) => reconcileConfirmedCommissionedIncomes(
        current,
        nextContactData.purchases,
        cloud.user.id,
        nextContacts,
      ))
    }
    catch { setToast('Non è stato possibile aggiornare i contatti') }
  }, [appUsers, cloud])
  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshContacts() }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshContacts])
  useEffect(() => {
    if ((page !== 'contacts' && page !== 'reimbursements') || !cloud) return
    const timer = window.setTimeout(() => { void refreshContacts() }, 0)
    return () => window.clearTimeout(timer)
  }, [cloud, page, refreshContacts])
  useEffect(() => {
    if (!cloud?.subscribeToContactData) return
    const unsubscribe = cloud.subscribeToContactData(
      () => { void refreshContacts() },
      (status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setToast('Aggiornamento rimborsi in tempo reale interrotto: aggiorneremo al prossimo accesso alla sezione')
      },
    )
    return unsubscribe
  }, [cloud, refreshContacts])
  const user = useMemo(() => appUsers.find((item) => item.id === userId), [appUsers, userId])
  const contacts = useMemo(() => mergeContacts(
    familyContacts(appUsers, userId ?? '', cloud?.familyName ?? 'Famiglia demo'),
    cloud ? contactData.friends : [],
  ), [appUsers, cloud, contactData.friends, userId])
  const login = (id: UserId) => { sessionStorage.setItem('skey:user', id); setData((current) => reconcileConfirmedLoanPurchases(current, id, appUsers)); setUserId(id) }
  const logout = () => {
    if (cloud) { void cloud.signOut(); return }
    sessionStorage.removeItem('skey:user'); sessionStorage.removeItem('vm:user'); setUserId(null); setPage('dashboard')
  }
  if (!user) return <Login onLogin={login} />
  if (cloud && !cloudDataReady) return <main className="access-status"><LoaderCircle className="spin" /><p>Sincronizziamo i tuoi dati…</p></main>
  const defaultAccountPreferenceKey = `${user.id}:${cloud?.familyId ?? 'demo'}`
  const defaultMovementAccountId = data.defaultMovementAccountIds?.[defaultAccountPreferenceKey]
  const setDefaultMovementAccount = (accountId: string) => {
    setData((current) => ({
      ...current,
      defaultMovementAccountIds: { ...(current.defaultMovementAccountIds ?? {}), [defaultAccountPreferenceKey]: accountId },
    }))
    setToast('Conto predefinito aggiornato')
  }

  const saveMovement = (movement: Movement, additions: MovementAdditions) => {
    const recurringId = modal?.type === 'movement' ? modal.recurringId : undefined
    setData((current) => {
      const saved = saveMovementData(current, movement, additions)
      return recurringId ? { ...saved, recurringMovements: saved.recurringMovements.map((item) => item.id === recurringId ? advanceRecurringMovement(item.amountMode === 'variable' ? { ...item, amount: movement.amount } : item) : item) } : saved
    })
    setModal((current) => current?.type === 'movement' ? current.returnTo ?? null : null)
    setToast(cloud ? 'Movimento salvato sul dispositivo, sincronizzazione in corso' : `${movement.type === 'income' ? 'Entrata' : 'Spesa'} ${movement.shared ? 'condivisa ' : ''}salvata`)
  }
  const deleteMovement = (id: string) => {
    setData((current) => deleteMovementData(current, id))
    setModal((current) => current?.type === 'movement' ? current.returnTo ?? null : current)
    setToast('Movimento eliminato e saldi aggiornati')
  }
  const repeatMovement = (movement: Movement, returnTo?: DetailsModalState) => {
    if (movement.authorId !== user.id) return
    setModal({ type: 'movement', repeat: repeatMovementDraft(movement), returnTo })
  }
  const deleteDirectory = (kind: DirectoryDeletionKind, id: string, replacementId?: string) => {
    const items = kind === 'category' ? data.categories : kind === 'beneficiary' ? data.beneficiaries : kind === 'tag' ? data.tags : data.senders
    const item = items.find((entry) => entry.id === id)
    setData((current) => deleteDirectoryData(current, kind, id, replacementId))
    if (cloud && item?.scope === 'family' && cloud.deleteSharedDirectory) {
      void cloud.deleteSharedDirectory(kind, id, replacementId)
        .catch(() => setToast('Anagrafica eliminata sul dispositivo, ma non ancora sincronizzata'))
    }
    setToast(kind === 'tag' ? 'Tag eliminato' : `${kind === 'category' ? 'Categoria eliminata' : kind === 'beneficiary' ? 'Beneficiario eliminato' : 'Mittente eliminato'}`)
  }
  const registerReimbursement = async (submissions: ReimbursementSubmission[]) => {
    const balance = sharedBalance(data, user.id, appUsers.map((member) => member.id))
    if (!submissions.length || reimbursementSubmitting.current) return
    const workSubmissions = submissions.filter((submission) => submission.settlementMethod === 'work')
    if (workSubmissions.length) {
      const plan = reimbursementPlan(data, user.id, appUsers.map((member) => member.id))
      const total = submissions.reduce((sum, item) => sum + item.amount, 0)
      const availableDebt = plan.reduce((sum, item) => sum + item.suggestedAmount, 0)
      if (!cloud || cloud.personalMode || total > availableDebt + 0.001
        || workSubmissions.some((item) => !item.description?.trim() || item.amount <= 0
          || Math.abs(item.amount * 100 - Math.round(item.amount * 100)) > 1e-7
          || item.amount > (plan.find((entry) => entry.memberId === item.counterpartId)?.availableCredit ?? 0) + 0.001)) {
        setToast('Controlla la descrizione del lavoro e il saldo ancora da rimborsare.')
        return
      }
    }
    const groupId = submissions.length > 1 ? makeId('reimbursement-group') : undefined
    const prepared = submissions.map((submission) => {
      const fromId = balance < 0 ? user.id : submission.counterpartId
      const toId = balance < 0 ? submission.counterpartId : user.id
      const reimbursementId = makeId('reimbursement')
      const purchaseId = submission.settlementMethod === 'purchase' ? makeId('commissioned-purchase') : undefined
      const payerMovementId = purchaseId ? makeId('movement') : undefined
      return { submission, purchaseId, payerMovementId, reimbursement: {
        id: reimbursementId, groupId, fromId, toId,
        amount: submission.amount, date: todayISO(), authorId: user.id,
        fromAccountId: submission.settlementMethod === 'work' ? undefined : submission.fromAccountId,
        toAccountId: submission.settlementMethod === 'work' ? undefined : submission.toAccountId,
        settlementMethod: submission.settlementMethod === 'work' ? undefined : submission.settlementMethod,
        workDescription: submission.settlementMethod === 'work' ? submission.description?.trim() : undefined,
        commissionedPurchaseId: purchaseId,
        status: cloud ? 'pending' as const : 'confirmed' as const,
      } }
    })
    const appendPrepared = (current: AppData) => {
      const existingIds = new Set(current.reimbursements.map((item) => item.id))
      let next = { ...current, reimbursements: [
        ...current.reimbursements,
        ...prepared.map((item) => item.reimbursement).filter((item) => !existingIds.has(item.id)),
      ] }
      for (const item of prepared) {
        if (!item.purchaseId || !item.payerMovementId || !item.submission.fromAccountId) continue
        const categoryId = `category-commissioned-${user.id}`
        const beneficiaryId = `beneficiary-contact-${item.reimbursement.toId}`
        next = saveMovementData(next, {
          id: item.payerMovementId, type: 'expense', authorId: user.id, memberId: user.id,
          amount: item.submission.amount, date: todayISO(),
          description: item.submission.description ?? 'Acquisto in compensazione del rimborso',
          categoryId, beneficiaryId, accountId: item.submission.fromAccountId,
          shared: false, commissionedPurchaseId: item.purchaseId, excludeFromReports: true,
          createdAt: new Date().toISOString(),
        }, {
          category: next.categories.some((entry) => entry.id === categoryId) ? undefined : { id: categoryId, name: 'Acquisti per conto terzi', scope: 'personal', ownerId: user.id, movementType: 'expense', color: '#687078' },
          beneficiary: next.beneficiaries.some((entry) => entry.id === beneficiaryId) ? undefined : { id: beneficiaryId, name: appUsers.find((member) => member.id === item.reimbursement.toId)?.name ?? 'Contatto', scope: 'personal', ownerId: user.id },
        })
      }
      return next
    }
    const nextData = appendPrepared(data)
    if (cloud) {
      reimbursementSubmitting.current = true
      try {
        // La conferma controlla il collegamento server-side: il rimborso deve
        // esistere prima della richiesta d'acquisto che lo referenzia.
        await runCloudWrite(() => cloud.saveAppData(nextData))
        await Promise.all(prepared.flatMap((item) => item.purchaseId && item.payerMovementId ? [createCommissionedPurchase({
          id: item.purchaseId,
          recipientId: item.reimbursement.toId,
          familyId: cloud.personalMode ? undefined : cloud.familyId,
          reimbursementId: item.reimbursement.id,
          payerMovementId: item.payerMovementId,
          amount: item.submission.amount,
          purchaseDate: todayISO(),
          description: item.submission.description ?? 'Acquisto in compensazione del rimborso',
        })] : []))
      } catch {
        if (prepared.some((item) => item.purchaseId)) {
          await runCloudWrite(() => cloud.saveAppData(data)).catch(() => undefined)
        }
        setToast('Non è stato possibile inviare la richiesta di compensazione')
        return
      } finally {
        reimbursementSubmitting.current = false
      }
    }
    setData((current) => appendPrepared(current))
    if (cloud) await refreshContacts()
    setModal(null)
    setToast(cloud
      ? `${submissions.length === 1 ? 'Rimborso inviato' : `${submissions.length} rimborsi inviati`} per conferma`
      : submissions.length === 1 ? 'Rimborso registrato' : `${submissions.length} rimborsi registrati`)
  }
  const respondToReimbursement = async (reimbursementId: string, accepted: boolean, selectedAccountId?: string) => {
    if (!cloud) return
    try {
      await cloud.respondToReimbursement(reimbursementId, accepted, selectedAccountId)
      setToast(accepted ? 'Rimborso confermato e saldi aggiornati' : 'Rimborso rifiutato')
    } catch (reason) {
      setToast('Non è stato possibile aggiornare il rimborso')
      throw reason
    }
  }
  const createLoan = async (draft: LoanDraft) => {
    const loan: Loan = {
      id: makeId('loan'), lenderId: user.id, borrowerId: draft.borrowerId,
      amount: draft.amount, date: draft.date, description: draft.description,
      authorId: user.id, lenderAccountId: draft.lenderAccountId, status: 'pending',
    }
    if (cloud) await cloud.createLoan(loan)
    setData((current) => current.loans.some((item) => item.id === loan.id)
      ? current : { ...current, loans: [...current.loans, loan] })
    setToast('Prestito inviato per conferma')
  }
  const respondToLoan = async (loanId: string, accepted: boolean, selectedAccountId?: string) => {
    if (cloud) await cloud.respondToLoan(loanId, accepted, selectedAccountId)
    setData((current) => ({ ...current, loans: current.loans.map((loan) => loan.id === loanId ? {
      ...loan, status: accepted ? 'confirmed' : 'rejected',
      ...(accepted ? { borrowerAccountId: selectedAccountId, confirmedBy: user.id, confirmedAt: new Date().toISOString() } : { rejectedBy: user.id, rejectedAt: new Date().toISOString() }),
    } : loan) }))
    setToast(accepted ? 'Prestito confermato e conti aggiornati' : 'Prestito rifiutato')
  }
  const createLoanRepayment = async (draft: LoanRepaymentDraft) => {
    const loan = data.loans.find((item) => item.id === draft.loanId)
    if (!loan || loan.borrowerId !== user.id) throw new Error('Prestito non disponibile.')
    const repayment: LoanRepayment = {
      id: makeId('loan-repayment'), loanId: loan.id,
      lenderId: loan.lenderId, borrowerId: loan.borrowerId,
      amount: draft.amount, date: draft.date, description: draft.description,
      authorId: user.id, method: draft.method, fromAccountId: draft.fromAccountId,
      payerMovementId: draft.method === 'purchase' ? makeId('movement') : undefined,
      status: 'pending',
    }
    if (cloud) await cloud.createLoanRepayment(repayment)
    setData((current) => current.loanRepayments.some((item) => item.id === repayment.id)
      ? current : { ...current, loanRepayments: [...current.loanRepayments, repayment] })
    setToast('Restituzione inviata per conferma')
  }
  const respondToLoanRepayment = async (repaymentId: string, accepted: boolean, selectedAccountId?: string, category?: Category) => {
    const repayment = data.loanRepayments.find((item) => item.id === repaymentId)
    if (!repayment) throw new Error('Restituzione non disponibile.')
    const recipientMovementId = accepted && repayment.method === 'purchase' ? makeId('movement') : undefined
    if (cloud) await cloud.respondToLoanRepayment(repaymentId, accepted, selectedAccountId, category?.id, recipientMovementId)
    setData((current) => {
      const updated: LoanRepayment = {
        ...repayment,
        status: accepted ? 'confirmed' : 'rejected',
        ...(accepted ? { confirmedBy: user.id, confirmedAt: new Date().toISOString(), toAccountId: selectedAccountId, categoryId: category?.id, recipientMovementId } : { rejectedBy: user.id, rejectedAt: new Date().toISOString() }),
      }
      const withRepayment = {
        ...current,
        categories: category && !current.categories.some((item) => item.id === category.id) ? [...current.categories, category] : current.categories,
        loanRepayments: current.loanRepayments.map((item) => item.id === repaymentId ? updated : item),
      }
      return reconcileConfirmedLoanPurchases(withRepayment, user.id, appUsers)
    })
    setToast(accepted ? 'Restituzione confermata e residuo aggiornato' : 'Restituzione rifiutata')
  }
  const requestReimbursementChange = async (reimbursementId: string, change: { kind: 'update' | 'delete'; amount?: number; date?: string; selectedAccountId?: string }) => {
    if (!cloud) return
    await cloud.requestReimbursementChange(reimbursementId, change)
    setToast(change.kind === 'delete' ? 'Richiesta di annullamento inviata' : 'Rettifica inviata per conferma')
  }
  const respondToReimbursementChange = async (requestId: string, accepted: boolean) => {
    if (!cloud) return
    await cloud.respondToReimbursementChange(requestId, accepted)
    setToast(accepted ? 'Rettifica approvata e saldi aggiornati' : 'Rettifica rifiutata')
  }
  const withdrawReimbursementChange = async (requestId: string) => {
    if (!cloud) return
    await cloud.withdrawReimbursementChange(requestId)
    setToast('Richiesta di rettifica ritirata')
  }
  const saveTransfer = (transfer: Transfer) => {
    setData((current) => {
      const source = current.accounts.find((item) => item.id === transfer.fromAccountId)
      const feeCategory = transfer.feeAmount && source ? resolveBankFeeCategory(current, user, source) : undefined
      const withCategory = feeCategory?.created ? { ...current, categories: [...current.categories, feeCategory.category] } : current
      return saveTransferData(withCategory, { ...transfer, feeCategoryId: feeCategory?.category.id })
    })
    setModal((current) => current?.type === 'transfer' ? current.returnTo ?? null : null)
    setToast(cloud ? 'Giro fondi salvato sul dispositivo e accodato per la sincronizzazione' : 'Giro fondi salvato e saldi aggiornati')
  }
  const deleteTransfer = (id: string) => {
    setData((current) => deleteTransferData(current, id))
    setModal((current) => current?.type === 'transfer' ? current.returnTo ?? null : current)
    setToast(cloud ? 'Giro fondi eliminato sul dispositivo e accodato per la sincronizzazione' : 'Giro fondi eliminato e saldi aggiornati')
  }
  const updateAccount = (account: AppData['accounts'][number]) => {
    setData((current) => ({ ...current, accounts: current.accounts.map((item) => item.id === account.id ? account : item) }))
    if (cloud && account.scope === 'family') {
      void cloud.updateSharedAccount(account)
        .then(() => setToast('Conto condiviso aggiornato'))
        .catch(() => setToast('Conto aggiornato sul dispositivo, ma non sincronizzato'))
      return
    }
    setToast('Conto aggiornato')
  }
  const requestBankInstitution = (account: Account) => new Promise<Account | undefined>((resolve) => {
    setBankInstitutionRequest({ account, resolve })
  })
  const cancelBankInstitution = () => {
    bankInstitutionRequest?.resolve(undefined)
    setBankInstitutionRequest(null)
  }
  const confirmBankInstitution = (institution: string) => {
    if (!bankInstitutionRequest) return
    const updatedAccount = { ...bankInstitutionRequest.account, institution }
    updateAccount(updatedAccount)
    bankInstitutionRequest.resolve(updatedAccount)
    setBankInstitutionRequest(null)
  }
  const deleteAccount = async (account: AppData['accounts'][number], mode: AccountDeletionMode, replacementAccountId?: string) => {
    if (cloud && account.scope === 'family') {
      await cloud.deleteSharedAccount(account, mode, replacementAccountId)
    } else if (cloud && account.scope === 'personal' && cloud.reimbursementAccountReferences.some((reference) => reference.ownerId === cloud.user.id && reference.accountId === account.id)) {
      await cloud.setReimbursementAccountFamilies(account, [])
    }
    setData((current) => deleteAccountData(current, account.id, mode, replacementAccountId))
    setToast(mode === 'keep' ? 'Conto eliminato, movimenti conservati nello storico' : mode === 'delete' ? 'Conto e movimenti collegati eliminati' : 'Conto eliminato e movimenti ricondotti al nuovo conto')
  }
  const showMovements = (
    title: string,
    filter: (movement: Movement) => boolean,
    amount?: (movement: Movement) => number,
    accountId?: string,
    transferFilter?: (transfer: Transfer) => boolean,
    transferAmount?: (transfer: Transfer) => number,
  ) => setModal({ type: 'details', title, filter, amount, accountId, transferFilter, transferAmount })
  const sendContactInvite = async (email: string) => {
    await inviteContact(email)
    await refreshContacts()
    setToast('Invito al contatto inviato')
  }
  const withdrawContactInvite = async (invitationId: string) => {
    await withdrawContactInvitation(invitationId)
    await refreshContacts()
    setToast('Invito ritirato')
  }
  const deleteContact = async (contact: Contact) => {
    await removeContact(contact.id)
    await refreshContacts()
    setToast(`${contact.name} rimosso dai contatti. I movimenti sono rimasti disponibili.`)
  }
  const respondToPurchase = async (purchase: CommissionedPurchase, accepted: boolean, categoryId?: string, accountId?: string, category?: Category) => {
    if (!cloud) return
    if (!accepted) {
      try {
        await respondToCommissionedPurchase({ id: purchase.id, accepted: false })
      } catch (reason) {
        await refreshContacts()
        throw reason
      }
      await refreshContacts()
      setToast('Richiesta rifiutata')
      return
    }
    const settlesFamilyDebt = isPurchaseReimbursement(purchase)
    if (!categoryId) {
      throw new Error('Scegli una categoria.')
    }
    const movementAccountId = settlesFamilyDebt ? debtCompensationAccountId : undefined
    const movementId = makeId('movement')
    try {
      await respondToCommissionedPurchase({ id: purchase.id, accepted: true, movementId, categoryId, accountId: movementAccountId })
    } catch (reason) {
      await refreshContacts()
      throw reason
    }
    const payer = contacts.find((item) => item.id === purchase.payerId)
    const beneficiaryId = `beneficiary-contact-${purchase.payerId}`
    const beneficiary = data.beneficiaries.some((item) => item.id === beneficiaryId) ? undefined : {
      id: beneficiaryId, name: payer?.name ?? 'Acquisto per mio conto', scope: 'personal' as const, ownerId: user.id,
    }
    if (!settlesFamilyDebt) {
      setData((current) => ({
        ...current,
        categories: category && !current.categories.some((item) => item.id === category.id) ? [...current.categories, category] : current.categories,
        beneficiaries: beneficiary ? [...current.beneficiaries, beneficiary] : current.beneficiaries,
      }))
      await refreshContacts()
      setToast('Acquisto ricevuto e catalogato: ora puoi emettere il rimborso')
      return
    }
    setData((current) => saveMovementData(current, {
      id: movementId,
      type: 'expense', authorId: user.id, memberId: user.id, amount: purchase.amount,
      date: purchase.purchaseDate, description: purchase.description, categoryId,
      beneficiaryId, accountId: debtCompensationAccountId, shared: false,
      affectsAccountBalance: false,
      commissionedPurchaseId: purchase.id, paidByUserId: purchase.payerId,
      createdAt: new Date().toISOString(),
    }, { beneficiary, category }))
    await refreshContacts()
    setToast('Acquisto confermato e debito compensato')
  }
  const issuePurchaseReimbursement = async (purchase: CommissionedPurchase, sourceAccountId: string) => {
    await issueCommissionedPurchaseReimbursement(purchase.id, sourceAccountId)
    await refreshContacts()
    setToast('Rimborso emesso: attendi la conferma di ricezione')
  }
  const respondToPurchaseReimbursement = async (purchase: CommissionedPurchase, accepted: boolean, destinationAccountId?: string) => {
    await respondToCommissionedPurchaseReimbursement({ id: purchase.id, accepted, destinationAccountId })
    await refreshContacts()
    setToast(accepted ? 'Rimborso ricevuto e registrato' : 'Rimborso annullato')
  }
  const submitCommissionedPurchase = async (draft: CommissionedPurchaseDraft) => {
    let invitationId: string | undefined
    if (cloud && !draft.recipientId && draft.inviteEmail) {
      const result = await inviteContact(draft.inviteEmail)
      invitationId = result.invitation.id
    }
    const isFamilyMember = Boolean(draft.recipientId && appUsers.some((member) => member.id === draft.recipientId))
    const reimbursement: Reimbursement | undefined = draft.reimbursementId && draft.recipientId ? {
      id: draft.reimbursementId,
      fromId: user.id,
      toId: draft.recipientId,
      amount: draft.amount,
      date: draft.purchaseDate,
      authorId: user.id,
      fromAccountId: draft.accountId,
      settlementMethod: 'purchase',
      commissionedPurchaseId: draft.id,
      status: cloud ? 'pending' : 'confirmed',
    } : undefined
    const dataWithReimbursement = reimbursement && !data.reimbursements.some((item) => item.id === reimbursement.id)
      ? { ...data, reimbursements: [...data.reimbursements, reimbursement] }
      : data
    if (cloud) {
      try {
        if (reimbursement) await runCloudWrite(() => cloud.saveAppData(dataWithReimbursement))
        await createCommissionedPurchase({
          id: draft.id, recipientId: draft.recipientId, invitationId,
          familyId: isFamilyMember && !cloud.personalMode ? cloud.familyId : undefined,
          reimbursementId: draft.reimbursementId,
          payerMovementId: draft.movementId, amount: draft.amount,
          purchaseDate: draft.purchaseDate, description: draft.description,
        })
      } catch (reason) {
        if (reimbursement) await runCloudWrite(() => cloud.saveAppData(data)).catch(() => undefined)
        throw reason
      }
      await refreshContacts()
    }
    if (reimbursement) {
      setData((current) => current.reimbursements.some((item) => item.id === reimbursement.id)
        ? current
        : { ...current, reimbursements: [...current.reimbursements, reimbursement] })
    }
  }

  const common = { data, user, personalOnly: Boolean(cloud?.personalMode), onShowMovements: showMovements }
  const downloadLocalCopy = (snapshot: AppData = currentData.current) => {
    const blob = new Blob([JSON.stringify({ savedAt: new Date().toISOString(), data: snapshot }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url; anchor.download = `skey-copia-locale-${todayISO()}.json`; anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const downloadRecoveryArchive = () => {
    if (!localArchives.length) { downloadLocalCopy(recoveryCopy); return }
    const url = URL.createObjectURL(new Blob([JSON.stringify({ format: 'skey-local-recovery', version: 1, archives: localArchives, latestCopy: recoveryCopy }, null, 2)], { type: 'application/json' }))
    const anchor = document.createElement('a')
    anchor.href = url; anchor.download = `skey-archivio-recupero-${todayISO()}.json`; anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const setSettlementVisibility = (key: string, visibility: 'archived' | 'removed') => {
    setData((current) => ({
      ...current,
      settlementVisibility: {
        ...current.settlementVisibility,
        [user.id]: { ...current.settlementVisibility?.[user.id], [key]: visibility },
      },
    }))
    setToast(visibility === 'archived' ? 'Archiviato. Puoi ritrovarlo in Ricerca e report.' : 'Eliminato dal tuo elenco')
  }

  const content = page === 'dashboard' ? <Dashboard data={data} user={user} members={appUsers} contacts={contacts} purchases={contactData.purchases} onNavigate={setPage} onReimburse={() => setModal({ type: 'reimburse' })} onUpdateCategory={(category) => setData((current) => ({ ...current, categories: current.categories.map((item) => item.id === category.id ? category : item) }))} workspace={cloud ? {
    familyId: cloud.familyId,
    families: cloud.families,
    personalMode: cloud.personalMode,
    onSwitch: cloud.switchFamily,
  } : undefined} />
    : page === 'movements' ? <MovementsPage data={data} user={user} onRepeat={repeatMovement} onEdit={(movement) => setModal({ type: 'movement', movement })} onDelete={deleteMovement} onEditTransfer={(transfer) => setModal({ type: 'transfer', transfer })} onDeleteTransfer={deleteTransfer} />
    : page === 'scheduled' ? <ScheduledPaymentsPage data={data} user={user} personalOnly={Boolean(cloud?.personalMode)} onEdit={(movement) => setModal({ type: 'movement', movement })} onDelete={deleteMovement}
      onChangeInstallmentAccount={(paymentId, accountId) => setData((current) => changeInstallmentAccount(current, paymentId, accountId, user.id))}
      onSaveRecurring={(recurring) => setData((current) => ({ ...current, recurringMovements: current.recurringMovements.some((item) => item.id === recurring.id) ? current.recurringMovements.map((item) => item.id === recurring.id ? recurring : item) : [...current.recurringMovements, recurring] }))}
      onDeleteRecurring={(id) => setData((current) => ({ ...current, recurringMovements: current.recurringMovements.filter((item) => item.id !== id) }))}
      onToggleRecurring={(id) => setData((current) => ({ ...current, recurringMovements: current.recurringMovements.map((item) => item.id === id ? { ...item, status: item.status === 'active' ? 'paused' : 'active' } : item) }))}
      onSkipRecurring={(id) => setData((current) => ({ ...current, recurringMovements: current.recurringMovements.map((item) => item.id === id ? advanceRecurringMovement(item) : item) }))}
      onConfirmRecurring={(recurring: RecurringMovement) => setModal({ type: 'movement', movement: recurringMovementDraft(recurring), recurringId: recurring.id })} />
    : page === 'reimbursements' ? <ReimbursementsPage onVisibilityChange={setSettlementVisibility} data={data} user={user} members={appUsers} contacts={contacts} purchases={contactData.purchases} onRespond={cloud ? respondToReimbursement : undefined} onRespondPurchase={cloud ? respondToPurchase : undefined} onIssuePurchaseReimbursement={cloud ? issuePurchaseReimbursement : undefined} onRespondPurchaseReimbursement={cloud ? respondToPurchaseReimbursement : undefined} onRequestChange={cloud ? requestReimbursementChange : undefined} onRespondChange={cloud ? respondToReimbursementChange : undefined} onWithdrawChange={cloud ? withdrawReimbursementChange : undefined} onCreateLoan={!cloud || !cloud.personalMode ? createLoan : undefined} onRespondLoan={!cloud || !cloud.personalMode ? respondToLoan : undefined} onCreateLoanRepayment={!cloud || !cloud.personalMode ? createLoanRepayment : undefined} onRespondLoanRepayment={!cloud || !cloud.personalMode ? respondToLoanRepayment : undefined} />
    : page === 'accounts' ? <AccountsPage {...common} families={cloud?.families ?? [{ id: 'demo', name: 'Famiglia demo' }]} activeFamilyId={cloud?.personalMode ? undefined : cloud?.familyId} canDeleteFamilyAccounts={!cloud || cloud.role === 'admin'} onDelete={deleteAccount} onAdd={async (account, familyId) => {
      if (cloud && account.scope === 'family') {
        if (!familyId) throw new Error('Scegli la famiglia del conto.')
        await cloud.createSharedAccount(account, familyId)
        setToast(`Conto condiviso creato in ${cloud.families.find((family) => family.id === familyId)?.name ?? 'famiglia'}`)
        return
      }
      setData((current) => ({ ...current, accounts: [...current.accounts, account] }))
      setToast(account.scope === 'family' ? 'Conto condiviso creato' : 'Conto personale creato')
    }} onUpdate={updateAccount} reimbursementSharing={cloud ? {
      references: cloud.reimbursementAccountReferences,
      onChange: async (account, familyIds) => {
        try {
          await cloud.setReimbursementAccountFamilies(account, familyIds)
          setToast(familyIds.length ? `Conto visibile in ${familyIds.length} ${familyIds.length === 1 ? 'famiglia' : 'famiglie'}` : 'Conto rimosso dalle scelte dei rimborsi')
        } catch {
          setToast('Non è stato possibile aggiornare la visibilità del conto')
        }
      },
    } : undefined} />
    : page === 'budgets' ? <BudgetPage data={data} user={user} personalOnly={Boolean(cloud?.personalMode)} onAdd={(category) => setData((current) => ({ ...current, categories: [...current.categories, category] }))} onUpdate={(category) => setData((current) => ({ ...current, categories: current.categories.map((item) => item.id === category.id ? category : item) }))} onShowMovements={showMovements} />
    : page === 'categories' ? <CategoriesPage {...common} onAdd={(category) => setData((current) => ({ ...current, categories: [...current.categories, category] }))} onUpdate={(category) => setData((current) => ({ ...current, categories: current.categories.map((item) => item.id === category.id ? category : item) }))} onDelete={(id, replacementId) => deleteDirectory('category', id, replacementId)} />
    : page === 'beneficiaries' ? <BeneficiariesPage {...common} onAddBeneficiary={(beneficiary: Beneficiary) => setData((current) => ({ ...current, beneficiaries: [...current.beneficiaries, beneficiary] }))} onUpdateBeneficiary={(beneficiary) => {
      setData((current) => ({ ...current, beneficiaries: current.beneficiaries.map((item) => item.id === beneficiary.id ? beneficiary : item) }))
      setToast('Beneficiario aggiornato in tutti i movimenti')
    }} onDeleteBeneficiary={(id, replacementId) => deleteDirectory('beneficiary', id, replacementId)} onAddSender={(sender: Sender) => setData((current) => ({ ...current, senders: [...current.senders, sender] }))} onUpdateSender={(sender) => {
      setData((current) => ({ ...current, senders: current.senders.map((item) => item.id === sender.id ? sender : item) }))
      setToast('Mittente aggiornato in tutti i movimenti')
    }} onDeleteSender={(id, replacementId) => deleteDirectory('sender', id, replacementId)} />
    : page === 'tags' ? <TagsPage {...common} onDelete={(id) => deleteDirectory('tag', id)} onAdd={(tag) => setData((current) => ({ ...current, tags: [...current.tags, tag] }))} onUpdate={(tag) => setData((current) => ({ ...current, tags: current.tags.map((item) => item.id === tag.id ? tag : item) }))} onAddReport={(tagId) => setData((current) => ({ ...current, tagReportIds: current.tagReportIds.includes(tagId) ? current.tagReportIds : [...current.tagReportIds, tagId] }))} onRemoveReport={(tagId) => setData((current) => ({ ...current, tagReportIds: current.tagReportIds.filter((id) => id !== tagId) }))} />
    : page === 'search-reports' ? <SearchReportsPage members={appUsers} purchases={contactData.purchases} onRemoveFromHistory={(key) => setSettlementVisibility(key, 'removed')} onCancelReimbursement={cloud ? (id) => requestReimbursementChange(id, { kind: 'delete' }) : undefined} data={data} user={user} onRepeatMovement={repeatMovement} onEditMovement={(movement) => setModal({ type: 'movement', movement })} onDeleteMovement={deleteMovement} onDeleteReport={(reportId) => setData((current) => ({ ...current, searchReports: current.searchReports.filter((report) => report.id !== reportId) }))} onSaveReport={(report) => setData((current) => ({ ...current, searchReports: current.searchReports.some((item) => item.id === report.id) ? current.searchReports.map((item) => item.id === report.id ? report : item) : [...current.searchReports, report] }))} />
    : page === 'contacts' && cloud ? <ContactsPage data={data} user={user} contacts={contacts} invitations={contactData.invitations} purchases={contactData.purchases} onInvite={sendContactInvite} onWithdrawInvitation={withdrawContactInvite} onRemove={deleteContact} onRespond={respondToPurchase} onShowMovements={showMovements} />
    : page === 'guide' ? <GuidePage />
    : <AccountSettings user={user} onDownloadRecovery={recoveryCopy || localArchives.length ? downloadRecoveryArchive : undefined} cloud={cloud} data={data} personalOnly={Boolean(cloud?.personalMode)} defaultMovementAccountId={defaultMovementAccountId} onDefaultMovementAccountChange={setDefaultMovementAccount} />

  const detailMovements = modal?.type === 'details' ? visibleMovements(data, user.id).filter(modal.filter).toSorted((a, b) => b.date.localeCompare(a.date)) : []
  const detailTransfers = modal?.type === 'details'
    ? data.transfers.filter((transfer) => modal.accountId
      ? transfer.fromAccountId === modal.accountId || transfer.toAccountId === modal.accountId
      : modal.transferFilter?.(transfer) ?? false)
    : []
  const detailTotal = modal?.type === 'details'
    ? modal.accountId
      ? accountBalance(data, modal.accountId)
      : detailMovements.reduce((sum, movement) => sum + (modal.amount?.(movement) ?? movement.amount), 0)
        + detailTransfers.reduce((sum, transfer) => sum + (modal.transferAmount?.(transfer) ?? 0), 0)
    : 0
  const detailDates = [...detailMovements.map((movement) => movement.date), ...detailTransfers.map((transfer) => transfer.date)].toSorted()
  const recoverLatest = async () => {
    if (!cloud || !storageKey || checkingRemote) return
    setCheckingRemote(true); setRecoveryError('')
    const previous = currentData.current
    const pending = readPendingCloudSave(storageKey)
    try {
      const remoteData = await runCloudWrite(() => cloud.loadAppData())
      if (currentData.current !== previous) throw new Error('recovery_not_ready')
      const fallback = cloud.personalMode ? createPersonalStarterData(cloud.user.id) : createStarterData(cloud.user.id, cloud.sharedAccounts)
      // A successful null response means no saved snapshot, not a failed request.
      // Preserve the local archive, show the empty server state, never re-upload it.
      const remote = hydrateData(remoteData ?? fallback, fallback)
      preserveCloudRecovery(storageKey, previous)
      setRecoveryCopy(previous)
      // Never discard a newer pending mutation or replace the copy if recovery failed.
      if (pending && !clearCloudSavePending(storageKey, pending.mutationId)) throw new Error('recovery_changed')
      saveData(remote, storageKey)
      if (baseStorageKey) sessionStorage.setItem(`${baseStorageKey}:workspace`, storageKey)
      localStorage.setItem(cloudImportKey(cloud.familyId, cloud.user.id), '1')
      skipNextCloudSave.current = remote
      cloud.resumeSnapshotWrites?.()
      storageRecovered.current = true
      setStorageIssue(false)
      blocked.current = false; inputDirty.current = false
      setData(remote); setModal(null); setViewGeneration((value) => value + 1)
      setCloudSyncStatus('synced')
      if (!remoteData) setToast('Nessun archivio sul server. La copia locale è conservata per il recupero.')
    } catch (reason) {
      protectConflict()
      if (reason instanceof DOMException && ['QuotaExceededError', 'SecurityError', 'NS_ERROR_DOM_QUOTA_REACHED'].includes(reason.name)) setStorageIssue(true)
      setRecoveryError('Non è stato possibile caricare i dati o conservare la copia di recupero. Nessun invio automatico: riprova quando la connessione e lo spazio locale sono disponibili.')
    } finally { setCheckingRemote(false) }
  }
  const repairLocalSpace = async () => {
    if (!cloud || !storageKey || !baseStorageKey || checkingRemote || !storageIssue) return
    setCheckingRemote(true); setRecoveryError('')
    const previous = currentData.current
    try {
      await runCloudWrite(async () => {
        // No cleanup until a complete server read and a verified durable archive succeed.
        const remoteData = await cloud.loadAppData()
        if (currentData.current !== previous) throw new Error('recovery_changed')
        const archive = captureLocalRecoveryArchive(baseStorageKey, previous)
        await persistLocalRecoveryArchive(archive)
        setLocalArchives((records) => [...records, archive])
        setRecoveryCopy(previous)
        if (currentData.current !== previous) throw new Error('recovery_changed')
        clearArchivedWorkspaceCopies(archive)
        const fallback = cloud.personalMode ? createPersonalStarterData(cloud.user.id) : createStarterData(cloud.user.id, cloud.sharedAccounts)
        const remote = hydrateData(remoteData ?? fallback, fallback)
        saveData(remote, storageKey)
        sessionStorage.setItem(`${baseStorageKey}:workspace`, storageKey)
        localStorage.setItem(cloudImportKey(cloud.familyId, cloud.user.id), '1')
        skipNextCloudSave.current = remote
        cloud.resumeSnapshotWrites?.()
        storageRecovered.current = true
        blocked.current = false; inputDirty.current = false
        setStorageIssue(false); setData(remote); setModal(null)
        setViewGeneration((value) => value + 1); setCloudSyncStatus('synced')
        setToast('Spazio locale ripristinato. Le vecchie copie restano nell’archivio di recupero su questo dispositivo.')
      })
    } catch {
      protectConflict()
      setRecoveryError('Riparazione non completata. Le copie non archiviate non vengono eliminate e nessun vecchio movimento viene inviato al server. Conserva il file scaricato: verifica connessione e spazio disponibile prima di riprovare.')
    } finally { setCheckingRemote(false) }
  }
  return <>
    <SyncProtection conflict={cloudSyncStatus === 'conflict'} checking={Boolean(cloud && checkingRemote)} error={recoveryError} storageIssue={storageIssue} onDownload={() => downloadLocalCopy()} onReload={() => void recoverLatest()} onRepair={() => void repairLocalSpace()} />
    <div key={viewGeneration} inert={Boolean(cloud && (checkingRemote || cloudSyncStatus === 'conflict')) || undefined} onInputCapture={(event) => { if ((event.target as Element).closest('[role="dialog"]')) { inputDirty.current = true; inputEpoch.current++ } }}>
    <AppShell page={page} user={user} mobilePages={data.mobileNavigation?.[user.id]} onMobilePagesChange={ids => {
      setData(current => ({ ...current, mobileNavigation: { ...current.mobileNavigation, [user.id]: ids } }))
    }} registeredUserCount={cloud ? undefined : appUsers.length} contactsEnabled={Boolean(cloud)} syncStatus={cloud ? cloudSyncStatus : undefined} onRetrySync={() => { if (storageKey && readPendingCloudSave(storageKey)) void flushCloudSave.current(); else void refreshRemoteData.current().catch(() => { remoteRefreshPending.current = true }) }} onPageChange={setPage} onAddMovement={() => setModal({ type: 'movement' })} onLogout={logout}>
      <Suspense fallback={<FeatureLoading />}>{content}</Suspense>
    </AppShell>
    {modal?.type === 'movement' ? <Modal title={modal.repeat ? 'Ripeti movimento' : modal.recurringId ? 'Conferma movimento ricorrente' : modal.movement ? 'Modifica movimento' : 'Nuovo movimento'} onClose={() => setModal(modal.returnTo ?? null)} wide compactChoice={!modal.movement && !modal.repeat && !modal.initialType && !modal.initialComposerType}><Suspense fallback={<FeatureLoading compact />}><MovementForm data={data} user={user} memberCount={appUsers.length} familyName={cloud?.familyName} initial={modal.movement} prefill={modal.repeat} initialType={modal.initialType} initialComposerType={modal.initialComposerType} defaultAccountId={modal.movement ? undefined : defaultMovementAccountId} personalOnly={cloud?.personalMode} contacts={contacts} members={appUsers} onCommissionedPurchase={modal.movement ? undefined : submitCommissionedPurchase} onSelectTransfer={modal.movement ? undefined : () => setModal({ type: 'transfer' })} onRequireBankInstitution={requestBankInstitution} onSave={saveMovement} onDelete={modal.recurringId ? undefined : deleteMovement} onCancel={() => setModal(modal.returnTo ?? null)} /></Suspense></Modal> : null}
    {modal?.type === 'reimburse' ? <Modal title="Registra rimborso" onClose={() => setModal(null)}><ReimbursementForm data={data} userId={user.id} members={appUsers} accountReferences={cloud?.reimbursementAccountReferences.filter((reference) => reference.familyId === cloud.familyId) ?? []} requireConfirmation={Boolean(cloud)} onSubmit={registerReimbursement} onCancel={() => setModal(null)} /></Modal> : null}
    {modal?.type === 'transfer' ? <Modal title={modal.transfer ? 'Modifica giro fondi' : 'Nuovo movimento'} onClose={() => setModal(modal.returnTo ?? null)}><Suspense fallback={<FeatureLoading compact />}><TransferForm data={data} user={user} memberCount={appUsers.length} initial={modal.transfer} onRequireBankInstitution={requestBankInstitution} onSubmit={saveTransfer} onDelete={modal.transfer ? deleteTransfer : undefined} onCancel={() => setModal(modal.returnTo ?? null)} /></Suspense></Modal> : null}
    {modal?.type === 'details' ? <Modal title={modal.title} onClose={() => setModal(null)} wide><div className="movement-detail-summary"><span>{modal.accountId ? 'Saldo calcolato' : 'Totale'} <strong>{formatMoney(detailTotal)}</strong></span>{detailDates.length ? <span>dal <strong>{formatDate(detailDates[0])}</strong></span> : null}</div><Suspense fallback={<FeatureLoading compact />}><MovementList data={data} movements={detailMovements} transfers={detailTransfers} transferAmount={modal.transferAmount} accountId={modal.accountId} compact user={user} onRepeat={(movement) => repeatMovement(movement, modal)} onEdit={(movement) => setModal({ type: 'movement', movement, returnTo: modal })} onDelete={deleteMovement} onEditTransfer={modal.accountId || modal.transferFilter ? (transfer) => setModal({ type: 'transfer', transfer, returnTo: modal }) : undefined} onDeleteTransfer={modal.accountId || modal.transferFilter ? deleteTransfer : undefined} /></Suspense></Modal> : null}
    {bankInstitutionRequest ? <BankInstitutionPrompt account={bankInstitutionRequest.account} onConfirm={confirmBankInstitution} onCancel={cancelBankInstitution} /> : null}
    {toast ? <div className="toast" role="status"><CheckCircle2 />{toast}</div> : null}
    </div>
  </>
}

function FeatureLoading({ compact = false }: { compact?: boolean }) {
  return <div className={`feature-loading ${compact ? 'feature-loading--compact' : ''}`} role="status"><LoaderCircle className="spin" />Caricamento…</div>
}

function cloudImportKey(familyId: string, userId: string) {
  const key = `skey:cloud-imported:${familyId}:${userId}:v1`
  migrateBrowserStorageKey(`valar-morghulis:cloud-imported:${familyId}:${userId}:v1`, key)
  return key
}

function migrateBrowserStorageKey(previousKey: string, nextKey: string) {
  if (localStorage.getItem(nextKey) === null) {
    const previousValue = localStorage.getItem(previousKey)
    if (previousValue !== null) localStorage.setItem(nextKey, previousValue)
  }

  const pendingSuffix = ':cloud-sync-pending'
  const previousPending = localStorage.getItem(`${previousKey}${pendingSuffix}`)
  if (previousPending !== null && localStorage.getItem(`${nextKey}${pendingSuffix}`) === null) {
    localStorage.setItem(`${nextKey}${pendingSuffix}`, previousPending)
  }
}

function browserIsOffline() {
  return navigator.onLine === false
}

function mergeContacts(family: Contact[], friends: Contact[]) {
  const merged = new Map<string, Contact>()
  for (const contact of [...friends, ...family]) {
    const current = merged.get(contact.id)
    merged.set(contact.id, current && contact.source === 'family'
      ? { ...contact, familyNames: [...new Set([...(current.familyNames ?? []), ...(contact.familyNames ?? [])])] }
      : current ?? contact)
  }
  return [...merged.values()].toSorted((a, b) => a.name.localeCompare(b.name, 'it'))
}

function ReimbursementForm(props: {
  data: AppData
  userId: UserId
  members: User[]
  accountReferences: ReimbursementAccountReference[]
  requireConfirmation: boolean
  onSubmit: (submissions: ReimbursementSubmission[]) => Promise<void>
  onCancel: () => void
}) {
  const balance = sharedBalance(props.data, props.userId, props.members.map((member) => member.id))
  if (props.members.length > 2 && balance < 0) return <MultiMemberReimbursementForm {...props} />
  if (props.members.length > 2) return <div className="reimbursement-form"><span className="reimbursement-form__icon"><CheckCircle2 /></span><p>Rimborso non necessario</p><small>Nelle famiglie con più membri il rimborso viene avviato dalla persona che deve saldare il proprio debito.</small><div className="form-actions"><button className="button button--primary" type="button" onClick={props.onCancel}>Chiudi</button></div></div>
  return <TwoMemberReimbursementForm {...props} />
}

function MultiMemberReimbursementForm({ data, userId, members, accountReferences, requireConfirmation, onSubmit, onCancel }: {
  data: AppData
  userId: UserId
  members: User[]
  accountReferences: ReimbursementAccountReference[]
  requireConfirmation: boolean
  onSubmit: (submissions: ReimbursementSubmission[]) => Promise<void>
  onCancel: () => void
}) {
  const plan = reimbursementPlan(data, userId, members.map((member) => member.id))
  const ownAccounts = data.accounts.filter((item) => item.scope === 'personal' && item.ownerId === userId)
  const [fromAccountId, setFromAccountId] = useState(ownAccounts[0]?.id ?? '')
  const [selections, setSelections] = useState<Record<string, MultiReimbursementSelection>>(() => Object.fromEntries(plan.map((item) => [item.memberId, {
    selected: true,
    amount: item.suggestedAmount.toFixed(2).replace('.', ','),
    toAccountId: accountReferences.find((account) => account.ownerId === item.memberId)?.accountId ?? '',
    settlementMethod: 'money',
    description: '',
  }])))
  const parsed = plan.map((item) => {
    const selection = selections[item.memberId]
    const amount = Number((selection?.amount ?? '').replace(',', '.'))
    return { ...item, ...selection, amount: Number.isFinite(amount) ? amount : 0 }
  })
  const selected = parsed.filter((item) => item.selected && item.amount > 0)
  const total = selected.reduce((sum, item) => sum + item.amount, 0)
  const maximumTotal = plan.reduce((sum, item) => sum + item.suggestedAmount, 0)
  const valid = selected.length > 0
    && total <= maximumTotal + 0.001
    && selected.every((item) => item.amount <= item.availableCredit + 0.001)
    && selected.every((item) => item.settlementMethod === 'money'
      || Boolean(item.description.trim() && (item.settlementMethod === 'work'
        ? requireConfirmation && Math.abs(item.amount * 100 - Math.round(item.amount * 100)) <= 1e-7
        : fromAccountId)))
  const update = (memberId: string, value: Partial<MultiReimbursementSelection>) => {
    setSelections((current) => ({ ...current, [memberId]: { ...current[memberId], ...value } }))
  }

  return <form className="reimbursement-form reimbursement-form--multi" onSubmit={(event) => {
    event.preventDefault()
    if (!valid) return
    void onSubmit(selected.map((item) => ({
      amount: item.amount,
      fromAccountId: item.settlementMethod === 'work' ? undefined : fromAccountId || undefined,
      toAccountId: item.settlementMethod === 'money' ? item.toAccountId || undefined : undefined,
      counterpartId: item.memberId,
      settlementMethod: item.settlementMethod,
      description: item.description,
    })))
  }}>
    <span className="reimbursement-form__icon"><Scale /></span>
    <p>Ripartisci il rimborso</p>
    <strong>Da rimborsare: {formatMoney(maximumTotal)}</strong>
    <small>Scegli uno o più membri creditori. Ogni persona confermerà soltanto il rimborso che la riguarda.</small>
    {selected.some((item) => item.settlementMethod !== 'work') ? <label>Il tuo conto di origine<select value={fromAccountId} onChange={(event) => setFromAccountId(event.target.value)}><option value="">Nessun conto selezionato</option>{ownAccounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.institution}</option>)}</select></label> : null}
    <div className="reimbursement-recipients">
      {plan.map((item) => {
        const member = members.find((candidate) => candidate.id === item.memberId)
        const accounts = accountReferences.filter((account) => account.ownerId === item.memberId)
        const selection = selections[item.memberId]
        return <fieldset key={item.memberId} className={selection?.selected ? 'reimbursement-recipient reimbursement-recipient--selected' : 'reimbursement-recipient'}>
          <label className="reimbursement-recipient__toggle"><input type="checkbox" checked={selection?.selected ?? false} onChange={(event) => update(item.memberId, { selected: event.target.checked })} /><span><strong>{member?.name ?? 'Membro'}</strong><small>Credito disponibile: {formatMoney(item.availableCredit)}</small></span></label>
          {selection?.selected ? <div className="reimbursement-recipient__fields">
            <label>Importo<div className="money-input"><span>€</span><input value={selection.amount} inputMode="decimal" onChange={(event) => update(item.memberId, { amount: event.target.value })} /></div></label>
            <label>Modalità<select value={selection.settlementMethod} onChange={(event) => update(item.memberId, { settlementMethod: event.target.value as SettlementMethod })}><option value="money">Rimborso in denaro</option><option value="purchase">Compensa con un acquisto</option>{requireConfirmation ? <option value="work">Compensa con un lavoro</option> : null}</select></label>
            {selection.settlementMethod !== 'money' ? <label>{selection.settlementMethod === 'work' ? 'Descrizione del lavoro' : 'Descrizione dell’acquisto'}<input value={selection.description} onChange={(event) => update(item.memberId, { description: event.target.value })} maxLength={selection.settlementMethod === 'work' ? 250 : undefined} required /></label> : <label>Conto di destinazione<select value={selection.toAccountId} onChange={(event) => update(item.memberId, { toAccountId: event.target.value })}><option value="">Lo specifica il destinatario</option>{accounts.map((account) => <option key={account.accountId} value={account.accountId}>{account.name}</option>)}</select></label>}
          </div> : null}
        </fieldset>
      })}
    </div>
    {!plan.length ? <p className="privacy-note">Non risultano crediti disponibili da rimborsare oppure sono già presenti rimborsi in attesa.</p> : null}
    {!valid && selected.length ? <p className="form-error">Gli importi non possono superare il debito totale o il credito disponibile del destinatario.</p> : null}
    <p className="privacy-note">I rimborsi sono separati e aggiornano i saldi soltanto dopo le rispettive conferme.</p>
    <div className="form-actions"><button className="button button--ghost" type="button" onClick={onCancel}>Annulla</button><button className="button button--primary" type="submit" disabled={!valid}>{requireConfirmation ? 'Invia per conferma' : 'Registra rimborsi'} <ArrowRight /></button></div>
  </form>
}

function TwoMemberReimbursementForm({ data, userId, members, accountReferences, requireConfirmation, onSubmit, onCancel }: {
  data: AppData
  userId: UserId
  members: User[]
  accountReferences: ReimbursementAccountReference[]
  requireConfirmation: boolean
  onSubmit: (submissions: ReimbursementSubmission[]) => Promise<void>
  onCancel: () => void
}) {
  const balance = sharedBalance(data, userId, members.map((member) => member.id))
  const counterparts = members.filter((item) => item.id !== userId)
  const [counterpartId, setCounterpartId] = useState(counterparts[0]?.id ?? '')
  const other = counterparts.find((item) => item.id === counterpartId) ?? counterparts[0] ?? members[0]
  const debtorId = balance < 0 ? userId : other.id
  const creditorId = balance < 0 ? other.id : userId
  const sharedAccounts = data.accounts.filter((item) => item.scope === 'family')
  const accountOptions = (ownerId: UserId, includeShared: boolean) => {
    const personal = ownerId === userId || !requireConfirmation
      ? data.accounts.filter((item) => item.scope === 'personal' && item.ownerId === ownerId).map((item) => ({ id: item.id, label: `${item.name} · ${item.institution}` }))
      : accountReferences.filter((item) => item.ownerId === ownerId).map((item) => ({ id: item.accountId, label: item.name }))
    return [...personal, ...(includeShared ? sharedAccounts.map((item) => ({ id: item.id, label: `${item.name} · Condiviso` })) : [])]
  }
  const debtorAccounts = accountOptions(debtorId, false)
  const creditorAccounts = accountOptions(creditorId, true)
  const [amount, setAmount] = useState(Math.abs(balance).toFixed(2).replace('.', ','))
  const [fromAccountId, setFromAccountId] = useState(debtorAccounts[0]?.id ?? '')
  const [toAccountId, setToAccountId] = useState(creditorAccounts[0]?.id ?? '')
  const [settlementMethod, setSettlementMethod] = useState<SettlementMethod>('money')
  const [description, setDescription] = useState('')
  const destinationAccount = data.accounts.find((item) => item.id === toAccountId)
  const label = balance < 0 ? `Tu rimborsi ${other.name}` : `${other.name} rimborsa te`
  const canUsePurchase = balance < 0
  const authorAccountId = debtorId === userId ? fromAccountId : toAccountId
  const numericAmount = Number(amount.replace(',', '.'))
  const workLimit = settlementMethod === 'work'
    ? reimbursementPlan(data, userId, members.map((member) => member.id)).find((item) => item.memberId === counterpartId)?.suggestedAmount ?? 0
    : 0
  const canSubmit = Boolean(counterpartId && numericAmount > 0 && numericAmount <= Math.abs(balance) + 0.001
    && (settlementMethod === 'money' ? authorAccountId : description.trim()
      && (settlementMethod === 'work' ? requireConfirmation && numericAmount <= workLimit + 0.001
        && Math.abs(numericAmount * 100 - Math.round(numericAmount * 100)) <= 1e-7 : fromAccountId)))
  const selectCounterpart = (nextCounterpartId: string) => {
    setCounterpartId(nextCounterpartId)
    const nextDebtorId = balance < 0 ? userId : nextCounterpartId
    const nextCreditorId = balance < 0 ? nextCounterpartId : userId
    setFromAccountId(accountOptions(nextDebtorId, false)[0]?.id ?? '')
    setToAccountId(accountOptions(nextCreditorId, true)[0]?.id ?? '')
  }
  return <form className="reimbursement-form" onSubmit={(event) => {
    event.preventDefault()
    const value = numericAmount
    if (value > 0 && canSubmit) void onSubmit([{ amount: value, fromAccountId: settlementMethod === 'work' ? undefined : fromAccountId, toAccountId: settlementMethod === 'money' ? toAccountId : undefined, counterpartId, settlementMethod, description: description.trim() || undefined }])
  }}>
    <span className="reimbursement-form__icon"><Scale /></span>
    <p>{label}</p>
    <strong>Saldo attuale: {formatMoney(Math.abs(balance))}</strong>
    {counterparts.length > 1 ? <label>Altro membro coinvolto<select value={counterpartId} onChange={(event) => selectCounterpart(event.target.value)} required>{counterparts.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label> : null}
    <label>Importo del rimborso<div className="money-input"><span>€</span><input value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} autoFocus required /></div></label>
    {canUsePurchase ? <label>Modalità<select value={settlementMethod} onChange={(event) => setSettlementMethod(event.target.value as SettlementMethod)}><option value="money">Rimborso in denaro</option><option value="purchase">Compensa con un acquisto</option>{requireConfirmation ? <option value="work">Compensa con un lavoro</option> : null}</select></label> : null}
    {settlementMethod !== 'work' ? <label>Conto di origine del debitore<select value={fromAccountId} onChange={(e) => setFromAccountId(e.target.value)}><option value="">Conto da specificare dal debitore</option>{debtorAccounts.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label> : null}
    {settlementMethod !== 'money' ? <label>{settlementMethod === 'work' ? 'Descrizione del lavoro' : 'Descrizione dell’acquisto'}<input value={description} onChange={(event) => setDescription(event.target.value)} placeholder={settlementMethod === 'work' ? 'Es. taglio dell’erba' : 'Es. scarpe acquistate per Anna'} maxLength={settlementMethod === 'work' ? 250 : undefined} required /></label> : <label>Conto di destinazione<select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}><option value="">Conto da specificare dal creditore</option>{creditorAccounts.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
    {settlementMethod === 'work' ? <small>{other.name} dovrà confermare il lavoro. Valore ancora compensabile: {formatMoney(workLimit)}.</small> : settlementMethod === 'purchase' ? <small>L’acquisto resta fuori dalle tue statistiche personali. {other.name} dovrà confermarlo e scegliere la propria categoria.</small> : destinationAccount?.scope === 'family' ? <small>Il conto di destinazione è condiviso: il rimborso compensa soltanto la quota che appartiene agli altri {members.length - 1} membri.</small> : balance > 0 ? <small>Stai registrando il rimborso come creditore: specifica sia il conto di origine di {other.name}, sia il tuo conto di destinazione.</small> : <small>Specifica il tuo conto di origine e il conto di destinazione di {other.name}. Il pagamento non viene eseguito dall’app: viene registrata soltanto la compensazione.</small>}
    {settlementMethod !== 'work' ? <p className="privacy-note">Degli altri membri sono visibili soltanto i nomi dei conti autorizzati. Saldi, istituti e movimenti restano privati.</p> : null}
    {requireConfirmation && settlementMethod !== 'work' ? <p className="privacy-note">Il rimborso aggiornerà i saldi solo dopo la conferma dell’altro membro, che potrà completare il proprio conto se manca.</p> : null}
    <div className="form-actions"><button className="button button--ghost" type="button" onClick={onCancel}>Annulla</button><button className="button button--primary" type="submit" disabled={!canSubmit}>{requireConfirmation ? 'Invia per conferma' : 'Registra rimborso'} <ArrowRight /></button></div>
  </form>
}
