import {
  BookOpen, Building2, CalendarClock, CheckCircle2, CloudOff, ContactRound, CreditCard, Download, Gauge, HandCoins, LayoutDashboard,
  LoaderCircle, LogOut, Moon, Sun, Menu, Plus, ReceiptText, RefreshCw, SearchCheck, Tag, Tags, X,
} from 'lucide-react'
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { toggleAppearance } from '../lib/appearance'
import { observePageMotion } from './pageMotion'
import { Brand } from './Brand'
import type { CloudSyncStatus } from '../lib/cloudSync'
import type { PageId, User } from '../types'

import { validBar, MobileNavigation } from './mobileNavigation'

const items: { id: PageId; label: string; short?: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Bacheca', icon: LayoutDashboard },
  { id: 'movements', label: 'Movimenti', icon: ReceiptText },
  { id: 'scheduled', label: 'Ricorrenze e rate', short: 'Ricorrenze', icon: CalendarClock },
  { id: 'reimbursements', label: 'Rimborsi e prestiti', short: 'Rimborsi', icon: HandCoins },
  { id: 'accounts', label: 'Conti', icon: CreditCard },
  { id: 'budgets', label: 'Budget', icon: Gauge },
  { id: 'categories', label: 'Categorie', icon: Tags },
  { id: 'tags', label: 'Tag', icon: Tag },
  { id: 'search-reports', label: 'Ricerca e report', short: 'Ricerca', icon: SearchCheck },
  { id: 'beneficiaries', label: 'Beneficiari e mittenti', short: 'Rubrica', icon: Building2 },
  { id: 'contacts', label: 'Contatti', icon: ContactRound },
  { id: 'guide', label: 'Guida', icon: BookOpen },
]
const mobileQuery = '(max-width: 720px)'

interface Props {
  children: ReactNode
  page: PageId
  user: User
  mobilePages?: PageId[]
  onMobilePagesChange?: (ids: PageId[]) => void
  registeredUserCount?: number
  contactsEnabled?: boolean
  syncStatus?: CloudSyncStatus
  onRetrySync?: () => void
  onDownloadRecovery?: () => void
  onPageChange: (page: PageId) => void
  onAddMovement: () => void
  onLogout: () => void
}

export function AppShell({ children, page, user, mobilePages, onMobilePagesChange, registeredUserCount, contactsEnabled = false, syncStatus, onRetrySync, onDownloadRecovery, onPageChange, onAddMovement, onLogout }: Props) {
  const choices = items.filter(item => item.id !== 'contacts' || contactsEnabled)
  const selected = validBar(mobilePages, choices)
  const [menuOpen, setMenuOpen] = useState(false)
  const [mobileLayout, setMobileLayout] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(mobileQuery).matches)
  const drawer = useRef<HTMLDialogElement>(null)
  const pressedBackdrop = useRef(false)
  const drawerId = useId()
  const contentId = useId()
  useEffect(() => {
    const media = window.matchMedia?.(mobileQuery)
    if (!media) return
    const updateLayout = ({ matches }: MediaQueryListEvent | MediaQueryList) => {
      if (!matches && drawer.current?.open) {
        drawer.current.close()
        setMenuOpen(false)
      }
      setMobileLayout(matches)
    }
    updateLayout(media)
    media.addEventListener('change', updateLayout)
    return () => media.removeEventListener('change', updateLayout)
  }, [])
  const selectPage = (id: PageId) => {
    drawer.current?.close()
    onPageChange(id)
  }
  const openMenu = () => {
    if (!drawer.current || drawer.current.open) return
    pressedBackdrop.current = false
    drawer.current.showModal()
    setMenuOpen(true)
  }
  const isBackdrop = (event: PointerEvent<HTMLDialogElement>) => {
    const dialog = event.currentTarget
    if ('closedBy' in HTMLDialogElement.prototype || event.target !== dialog) return false
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
  }
  const navigation = (mobile = false) => <>
    <div className="sidebar__top">
      <div className="sidebar__brand">
        <Brand />
        {registeredUserCount !== undefined
          ? <small className="app-usage">{registeredUserCount} utenti stanno utilizzando questa app</small>
          : null}
      </div>
      {mobile ? <button className="icon-button sidebar__close" onClick={() => drawer.current?.close()} aria-label="Chiudi menu" autoFocus><X aria-hidden="true" /></button> : null}
    </div>
    <nav className="sidebar__nav" aria-label="Navigazione principale">
      {choices.map(({ id, label, icon: Icon }) => (
        <button key={id} className="nav-item" aria-current={page === id ? 'page' : undefined} aria-label={label} title={label} onClick={() => selectPage(id)}>
          <Icon aria-hidden="true" /><span>{label}</span>
        </button>
      ))}
    </nav>
    <div className="sidebar__footer">
      <button type="button" className="profile-mini" aria-current={page === 'account' ? 'page' : undefined} onClick={() => selectPage('account')} aria-label="Gestisci account e famiglie" title="Gestisci account e famiglie">
        <span className="avatar">{user.initials}</span>
        <span><strong>{user.name}</strong><small>{user.email}</small></span>
      </button>
      <button className="nav-item" onClick={onLogout} aria-label="Esci" title="Esci"><LogOut aria-hidden="true" /><span>Esci</span></button>
    </div>
  </>

  return (
    <div className="app-shell">
      <a className="skip-link" href={`#${contentId}`}>Vai al contenuto</a>
      {mobileLayout ? <dialog ref={drawer} id={drawerId} className="sidebar drawer" aria-label="Menu di navigazione" closedby="any"
        onClose={(event) => setMenuOpen(event.currentTarget.open)}
        onPointerDown={(event) => { pressedBackdrop.current = isBackdrop(event) }}
        onPointerUp={(event) => {
          if (pressedBackdrop.current && isBackdrop(event)) event.currentTarget.close()
          pressedBackdrop.current = false
        }}
      >
        {navigation(true)}
      </dialog> : <aside className="sidebar">{navigation()}</aside>}
      <main className="main">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={openMenu} aria-label="Apri menu" aria-expanded={menuOpen} aria-controls={drawerId}><Menu aria-hidden="true" /></button>
          <div className="mobile-brand"><Brand compact /></div>
          {syncStatus ? <SyncIndicator status={syncStatus} onRetry={onRetrySync} /> : null}
          {onDownloadRecovery ? <button className="icon-button" aria-label="Scarica ultima copia di recupero" title="Scarica ultima copia di recupero" onClick={onDownloadRecovery}><Download /></button> : null}
          <button type="button" className="theme-toggle" aria-label="Cambia aspetto" title="Cambia aspetto" onClick={toggleAppearance}><Moon /><Sun /></button>
          <button className="button button--primary topbar__action" onClick={onAddMovement}><Plus /> <span>Aggiungi movimento</span></button>
        </header>
        <div ref={observePageMotion} className="page-content" id={contentId} tabIndex={-1}>
          <MobileNavigation.Provider value={onMobilePagesChange ? { choices, selected, save: onMobilePagesChange } : null}>
            {children}
          </MobileNavigation.Provider>
        </div>
        <button className="fab" onClick={onAddMovement} aria-label="Aggiungi movimento"><Plus /></button>
        <nav className="bottom-nav" aria-label="Navigazione mobile">
          {selected.map(id => choices.find(item => item.id === id)!).map(({ id, label, short, icon: Icon }) => (
            <button key={id} className="bottom-nav__item" aria-label={label} aria-current={page === id ? 'page' : undefined} onClick={() => selectPage(id)}>
              <Icon aria-hidden="true" /><span>{short ?? label}</span>
            </button>
          ))}
        </nav>
      </main>
    </div>
  )
}

function SyncIndicator({ status, onRetry }: { status: CloudSyncStatus; onRetry?: () => void }) {
  const content = status === 'synced'
    ? <><CheckCircle2 />Sincronizzato</>
    : status === 'conflict'
      ? <><CloudOff />Salvataggi sospesi</>
    : status === 'syncing'
      ? <><LoaderCircle className="spin" />Sincronizzazione…</>
      : status === 'offline'
        ? <><CloudOff />Offline · da sincronizzare</>
        : status === 'error'
          ? <><RefreshCw />Sincronizzazione non riuscita</>
          : <><RefreshCw />Da sincronizzare</>
  if (status === 'synced' || status === 'syncing' || status === 'conflict') {
    return <span className={`sync-indicator sync-indicator--${status}`} role="status">{content}</span>
  }
  return <button type="button" className={`sync-indicator sync-indicator--${status}`} onClick={onRetry} aria-label="Riprova sincronizzazione">{content}</button>
}
