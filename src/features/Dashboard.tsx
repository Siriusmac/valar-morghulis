import { ArrowDownLeft, ArrowRight, ChevronDown, UsersRound, Check, ChevronRight, Clock3, HandCoins, Landmark, PenLine, ReceiptText, Scale, ShoppingBag, Trash2, UserRound, WalletCards, X } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { PERSONAL_WORKSPACE_ID, type FamilyOption } from './CloudAccess'
import { accountBalance, accountSpentForMonth, categoryBudgetForMonth, categorySpentForMonth, movementHasSharedPortion, sharedBalance, sharedExpensesByMember, sharedMovementAmount } from '../lib/calculations'
import { addMonthsISO, formatDate, formatMoney, formatMonthYear, selectableMonths, todayISO } from '../lib/format'
import { functionErrorMessage } from '../lib/functionErrors'
import { recurringIsDueSoon } from '../lib/recurring'
import type { AppData, Category, CommissionedPurchase, Contact, User, PageId, Reimbursement } from '../types'

interface Props {
  data: AppData
  user: User
  members: User[]
  contacts?: Contact[]
  purchases?: CommissionedPurchase[]
  onNavigate: (page: PageId) => void
  onReimburse: () => void
  onUpdateCategory?: (category: Category) => void
  onRespondReimbursement?: (reimbursementId: string, accepted: boolean, selectedAccountId?: string) => Promise<void>
  workspace?: {
    familyId: string
    families: FamilyOption[]
    personalMode: boolean
    onSwitch: (familyId: string) => Promise<void>
  }
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name
}

export function Dashboard({ data, user, members, contacts = [], purchases = [], onNavigate, onReimburse, onUpdateCategory, workspace }: Props) {
  const todayMonth = todayISO().slice(0, 7)
  const [monthlyChartView, setMonthlyChartView] = useState<'daily' | 'members'>('daily')
  const [selectedMonth, setSelectedMonth] = useState(() => todayMonth)
  const balance = sharedBalance(data, user.id, members.map((member) => member.id))
  const other = members.find((item) => item.id !== user.id) ?? user
  const multipleOthers = members.length > 2
  const shared = data.movements.filter((item) => movementHasSharedPortion(data, item)).toSorted((a, b) => b.date.localeCompare(a.date))
  const ownAccounts = data.accounts.filter((item) => item.scope === 'family' || item.ownerId === user.id)
  const [visibleCount, setVisibleCount] = useState(4)
  const [day, setDay] = useState<number>()
  const latestExpenseMonth = shared.find(item => item.type === 'expense')?.date.slice(0, 7)
  const currentMonth = selectedMonth
  const monthOptions = selectableMonths(data.movements.map((movement) => movement.date), selectedMonth, todayMonth)
  const monthDate = new Date(`${currentMonth}-01T12:00:00`)
  const monthLabel = new Intl.DateTimeFormat('it-IT', { month: 'long' }).format(monthDate)
  const daysInMonth = new Date(Number(currentMonth.slice(0, 4)), Number(currentMonth.slice(5, 7)), 0).getDate()
  const dailyTotals = Array.from({ length: daysInMonth }, () => 0)
  for (const movement of shared) {
    if (movement.type !== 'expense' || !movement.date.startsWith(currentMonth)) continue
    const account = data.accounts.find((item) => item.id === movement.accountId)
    const amount = account?.scope === 'family' ? movement.amount : sharedMovementAmount(movement)
    dailyTotals[Number(movement.date.slice(8, 10)) - 1] += amount
  }
  const monthlyTotal = dailyTotals.reduce((total, amount) => total + amount, 0)
  const dailyMaximum = Math.max(...dailyTotals)
  const memberExpenseTotals = sharedExpensesByMember(data, members.map((member) => member.id), currentMonth)
  const memberExpenseMaximum = Math.max(...memberExpenseTotals.map((item) => item.total), 0)
  const membersMonthlyTotal = memberExpenseTotals.reduce((total, item) => total + item.total, 0)
  const reimbursementUpdates = data.reimbursements.filter((item) => item.settlementMethod !== 'purchase'
    && item.status === 'pending'
    && item.authorId !== user.id
    && (item.fromId === user.id || item.toId === user.id))
  const purchaseUpdates = purchases.filter((purchase) => purchase.status === 'pending' && purchase.recipientId === user.id)
  const purchaseReimbursementUpdates = purchases.filter((purchase) => purchase.status === 'confirmed'
    && purchase.payerId === user.id
    && purchase.reimbursementStatus === 'pending')
  const budgetAlerts = data.categories.flatMap((category) => {
    const budget = categoryBudgetForMonth(category, currentMonth)
    if (category.movementType !== 'expense' || budget <= 0 || (workspace?.personalMode && category.scope === 'family')) return []
    const spent = categorySpentForMonth(data, category.id, currentMonth, user.id)
    if (spent < budget * .9) return []
    return [{ category, budget, spent, exceeded: spent > budget, excess: Math.max(0, Math.round((spent - budget) * 100) / 100) }]
  })
  const accountLimitAlerts = ownAccounts.flatMap((account) => {
    const limit = account.monthlySpendingLimit ?? 0
    if (limit <= 0) return []
    const spent = accountSpentForMonth(data, account.id, todayMonth)
    if (spent < limit * .9) return []
    return [{ account, limit, spent, exceeded: spent > limit }]
  })
  const recurringAlerts = data.recurringMovements.filter((item) => item.authorId === user.id && recurringIsDueSoon(item, todayISO()))
  const notificationCount = reimbursementUpdates.length + purchaseUpdates.length + purchaseReimbursementUpdates.length + budgetAlerts.length + accountLimitAlerts.length + recurringAlerts.length
  const nextBudgetMonth = addMonthsISO(`${currentMonth}-01`, 1).slice(0, 7)

  return (
    <div className="home">
      <header className="home-title">
        <h1>Bacheca</h1>
        {workspace?.families.length ? <label className="home-choice">
          {workspace.personalMode ? <UserRound /> : <UsersRound />}
          <select aria-label="Vista condivisa" value={workspace.familyId} onChange={(event) => void workspace.onSwitch(event.target.value)}>
            <option value={PERSONAL_WORKSPACE_ID}>Solo personale</option>
            {workspace.families.map((family) => <option key={family.id} value={family.id}>{family.name}</option>)}
          </select><ChevronDown />
        </label> : <span className="home-greeting">Ciao, {firstName(user.name)}</span>}
      </header>

      <div className="home-grid">
      <div className="home-overview">
      {workspace?.personalMode ? <section className="home-private">
        <UserRound /><h2>Contabilità personale</h2><p>I tuoi movimenti sono privati. Seleziona una famiglia per consultare le spese condivise.</p>
      </section> : <section className="home-balance" aria-label="Saldo complessivo">
        <p>{balance < 0 ? (multipleOthers ? 'Devi alla famiglia' : `Devi ${/^a/i.test(other.name.trim()) ? 'ad' : 'a'} ${firstName(other.name)}`) : balance > 0 ? (multipleOthers ? 'La famiglia deve a te' : `${firstName(other.name)} deve a te`) : 'Siete in pari'}</p>
        <strong>{formatMoney(Math.abs(balance))}</strong>
        <small>Saldo complessivo · Tutti i mesi</small>
        {balance !== 0 && (members.length <= 2 || balance < 0) ? <button className="home-primary" onClick={onReimburse}><HandCoins />Registra rimborso</button> : null}
      </section>}

      {notificationCount ? <section className="dashboard-notifications" aria-label="Notifiche">
        <div className="home-line"><h2>Notifiche</h2><b>{notificationCount}</b></div>
        <div className="dashboard-notifications__grid">
          {recurringAlerts.map((item) => <button type="button" className="dashboard-notification dashboard-notification--action" key={`recurring-${item.id}`} onClick={() => onNavigate('scheduled')}>
            <span className="dashboard-notification__icon"><Clock3 /></span><span><strong>{item.type === 'expense' ? 'Pagamento' : 'Entrata'} {item.nextDate < todayISO() ? 'scaduto' : 'in scadenza'}</strong><small>{item.description} · {formatMoney(item.amount)} · {formatDate(item.nextDate)}{item.amountMode === 'variable' ? ' · importo da verificare' : ''}</small></span><ChevronRight />
          </button>)}
          {purchaseUpdates.map((purchase) => {
            const payer = [...members, ...contacts].find((item) => item.id === purchase.payerId)
            return <button type="button" className="dashboard-notification dashboard-notification--action" key={`purchase-${purchase.id}`} onClick={() => onNavigate('reimbursements')}>
              <span className="dashboard-notification__icon"><ShoppingBag /></span><span><strong>Acquisto ricevuto da confermare</strong><small>{purchase.description} · {formatMoney(purchase.amount)}{payer ? ` · da ${payer.name}` : ''}</small></span><ChevronRight />
            </button>
          })}
          {reimbursementUpdates.map((reimbursement) => {
            const author = members.find((member) => member.id === reimbursement.authorId)
            return <button type="button" className="dashboard-notification dashboard-notification--action" key={`reimbursement-${reimbursement.id}`} onClick={() => onNavigate('reimbursements')}>
              <span className="dashboard-notification__icon"><HandCoins /></span><span><strong>{reimbursement.workDescription ? 'Lavoro da confermare' : 'Rimborso da confermare'}</strong><small>{reimbursement.workDescription ? `${reimbursement.workDescription} · ` : ''}{formatMoney(reimbursement.amount)}{author ? ` · da ${author.name}` : ''}</small></span><ChevronRight />
            </button>
          })}
          {purchaseReimbursementUpdates.map((purchase) => {
            const recipient = [...members, ...contacts].find((item) => item.id === purchase.recipientId)
            return <button type="button" className="dashboard-notification dashboard-notification--action" key={`purchase-reimbursement-${purchase.id}`} onClick={() => onNavigate('reimbursements')}>
              <span className="dashboard-notification__icon"><HandCoins /></span><span><strong>Rimborso ricevuto da confermare</strong><small>{formatMoney(purchase.amount)}{recipient ? ` · da ${recipient.name}` : ''}</small></span><ChevronRight />
            </button>
          })}
          {budgetAlerts.map(({ category, budget, spent, exceeded, excess }) => {
            const percentage = budget > 0 ? Math.round((spent / budget) * 100) : 0
            const alreadyCarried = (category.budgetCarryovers?.[nextBudgetMonth] ?? 0) === excess && excess > 0
            return <article className={`dashboard-notification dashboard-notification--budget ${exceeded ? 'dashboard-notification--exceeded' : ''}`} key={`budget-${category.id}`}>
              <BudgetAlertDonut categoryName={category.name} percentage={percentage} /><span><strong>{exceeded ? `Budget superato per ${category.name}` : `Stai per raggiungere il budget per ${category.name}`}</strong><small>{formatMoney(spent)} su {formatMoney(budget)} · {formatMonthYear(currentMonth)}{category.scope === 'family' ? ' · familiare' : ''}</small></span>{exceeded && onUpdateCategory ? <button type="button" className="text-button" disabled={alreadyCarried} onClick={() => onUpdateCategory({ ...category, budgetCarryovers: { ...(category.budgetCarryovers ?? {}), [nextBudgetMonth]: excess } })}>{alreadyCarried ? 'Già scalata' : 'Scala eccedenza'}</button> : null}
            </article>
          })}
          {accountLimitAlerts.map(({ account, limit, spent, exceeded }) => {
            const percentage = Math.round((spent / limit) * 100)
            return <button type="button" className={`dashboard-notification dashboard-notification--budget ${exceeded ? 'dashboard-notification--exceeded' : ''}`} key={`account-limit-${account.id}`} onClick={() => onNavigate('accounts')}>
              <BudgetAlertDonut categoryName={`Limite ${account.name}`} percentage={percentage} /><span><strong>{exceeded ? `Limite superato per ${account.name}` : `Stai per raggiungere il limite di ${account.name}`}</strong><small>{formatMoney(spent)} su {formatMoney(limit)} · spese del mese</small></span><ChevronRight />
            </button>
          })}
        </div>
      </section> : null}

      </div>
      {!workspace?.personalMode ? <section className="home-chart">
          <div className="home-line">
            <h2>Spese condivise</h2>
            <label className="home-choice"><select aria-label="Mese del grafico condiviso" value={selectedMonth} onChange={(event) => { setSelectedMonth(event.target.value); setDay(undefined) }}>{monthOptions.map((month) => <option key={month} value={month}>{formatMonthYear(month)}</option>)}</select><ChevronDown /></label>
          </div>
          <div className="home-chart-content">
            <div className="home-line">
              <strong>{formatMoney(monthlyChartView === 'daily' ? monthlyTotal : membersMonthlyTotal)}</strong>
              <div className="monthly-chart__switch" role="group" aria-label="Visualizzazione del grafico mensile">
                <button type="button" aria-pressed={monthlyChartView === 'daily'} onClick={() => setMonthlyChartView('daily')}>Per giorno</button>
                <button type="button" aria-pressed={monthlyChartView === 'members'} onClick={() => setMonthlyChartView('members')}>Per persona</button>
              </div>
            </div>
          {monthlyChartView === 'daily' ? monthlyTotal === 0 ? <div className="home-empty">
            <p>Nessuna spesa condivisa registrata questo mese.</p>
            {latestExpenseMonth && latestExpenseMonth !== currentMonth && <button className="home-link" onClick={() => { setSelectedMonth(latestExpenseMonth); setDay(undefined) }}>Vai a {formatMonthYear(latestExpenseMonth)} <ArrowRight /></button>}
          </div> : <>
            <div className="home-chart-detail" aria-live="polite">{day ? `${day} ${monthLabel} · ${formatMoney(dailyTotals[day - 1])}` : 'Seleziona un giorno per vedere la spesa'}</div>
            <div className="home-bars" aria-label={`Spese condivise del mese: ${formatMoney(monthlyTotal)}`}>
              {dailyTotals.map((amount, index) => (
                <i
                  key={index}
                  role="img"
                  aria-label={`${String(index + 1).padStart(2, '0')} ${monthLabel}: ${formatMoney(amount)}`}
                  title={`${String(index + 1).padStart(2, '0')} ${monthLabel} · ${formatMoney(amount)}`}
                  data-selected={day === index + 1}
                  style={{ height: amount > 0 ? `${Math.max(5, (amount / dailyMaximum) * 100)}%` : '2px' }}
                />
              ))}
              <input aria-label="Giorno del mese" type="range" min="1" max={daysInMonth} value={day ?? 1}
                aria-valuetext={`${day ?? 1} ${monthLabel}, ${formatMoney(dailyTotals[(day ?? 1) - 1])}`}
                onFocus={() => setDay(current => current ?? 1)}
                onChange={event => setDay(Number(event.target.value))} />
            </div>
            <div className="home-axis"><span>01</span><span>08</span><span>15</span><span>22</span><span>{daysInMonth}</span></div>
          </> : <div className="member-spending-chart" aria-label={`Spese anticipate dai membri: ${formatMoney(membersMonthlyTotal)}`}>
            {memberExpenseTotals.map((item) => {
              const member = members.find((candidate) => candidate.id === item.memberId)
              const width = memberExpenseMaximum > 0 ? (item.total / memberExpenseMaximum) * 100 : 0
              return <div className={`member-spending-row ${item.memberId === user.id ? 'member-spending-row--current' : ''}`} key={item.memberId} role="img" aria-label={`${member?.name ?? 'Membro'}: ${formatMoney(item.total)}`}>
                <span className="member-spending-row__avatar">{member?.initials || member?.name.slice(0, 2).toUpperCase()}</span>
                <div><span><strong>{member?.name ?? 'Membro'}</strong>{item.memberId === user.id ? <small>Tu</small> : null}</span><i><b style={{ width: `${width}%` }} /></i></div>
                <strong>{formatMoney(item.total)}</strong>
              </div>
            })}
            {membersMonthlyTotal === 0 ? <p className="member-spending-chart__empty">Nessun membro ha anticipato spese condivise questo mese.</p> : null}
            <small className="member-spending-chart__note">Sono escluse le spese pagate direttamente con un conto condiviso.</small>
          </div>}
        </div>
      </section> : null}

      {!workspace?.personalMode ? <section className="home-latest">
        <div className="home-line"><h2>Movimenti condivisi</h2>
          {shared.length > 4 && <button className="home-link" onClick={() => setVisibleCount(visibleCount >= shared.length ? 4 : visibleCount + 20)}>{visibleCount >= shared.length ? 'Riduci' : 'Mostra altri'}</button>}
        </div>
        <div className="home-list">
          {!shared.length && <p className="home-empty">Qui appariranno i movimenti condivisi.</p>}
          {shared.slice(0, visibleCount).map((movement) => {
            const category = data.categories.find((item) => item.id === movement.categoryId)
            const beneficiary = data.beneficiaries.find((item) => item.id === movement.beneficiaryId)
            const sender = data.senders.find((item) => item.id === movement.senderId)
            const member = members.find((item) => item.id === movement.memberId)
            const account = data.accounts.find((item) => item.id === movement.accountId)
            const displayedAmount = account?.scope === 'family' ? movement.amount : sharedMovementAmount(movement)
            return (
              <article key={movement.id}>
                <span>{movement.type === 'income' ? <ArrowDownLeft /> : <ReceiptText />}</span>
                <div><strong>{movement.description}</strong>
                  <small>{formatDate(movement.date)} · {firstName(member?.name ?? 'Membro')}</small>
                  <small>{[movement.splits?.length ? `${movement.splits.length + 1} categorie` : category?.name, movement.type === 'income' ? sender?.name : beneficiary?.name].filter(Boolean).join(' · ')}</small>
                </div>
                <b className={movement.type === 'income' ? 'positive-text' : ''} title="Quota condivisa">{movement.type === 'income' ? '+' : '−'}{formatMoney(displayedAmount)}</b>
              </article>
            )
          })}
        </div>
      </section> : null}

      <section className="home-accounts">
        <div className="home-line"><h2>I tuoi conti</h2><button className="home-link" onClick={() => onNavigate('accounts')}>Gestisci <ChevronRight /></button></div>
        <div className="home-list">
          {!ownAccounts.length && <p className="home-empty">Non hai ancora aggiunto un conto.</p>}
          {ownAccounts.map((account) => (
            <article key={account.id}>
              <span>{account.type === 'bank' ? <Landmark /> : <WalletCards />}</span>
              <div><strong>{account.name}</strong><small>{[account.institution, account.scope === 'family' ? 'Condiviso' : 'Personale'].filter(Boolean).join(' · ')}</small></div>
              <b className={accountBalance(data, account.id) < 0 ? 'negative-text' : ''}>{formatMoney(accountBalance(data, account.id))}</b>
            </article>
          ))}
        </div>
      </section>
      </div>
    </div>
  )
}

function BudgetAlertDonut({ categoryName, percentage }: { categoryName: string; percentage: number }) {
  const visualPercentage = Math.min(Math.max(percentage, 0), 100)
  return <span
    className={`budget-alert-donut ${percentage > 100 ? 'budget-alert-donut--exceeded' : ''}`}
    role="meter"
    aria-label={`Budget ${categoryName}`}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={visualPercentage}
    aria-valuetext={`${percentage}% utilizzato`}
    style={{ '--budget-percentage': `${visualPercentage * 3.6}deg` } as CSSProperties}
  ><strong>{percentage}%</strong></span>
}

export function ReimbursementReview({ reimbursement, data, user, members, onRespond, onRequestChange, onRespondChange, onWithdrawChange }: {
  reimbursement: Reimbursement
  data: AppData
  user: User
  members: User[]
  onRespond?: Props['onRespondReimbursement']
  onRequestChange?: (reimbursementId: string, change: { kind: 'update' | 'delete'; amount?: number; date?: string; selectedAccountId?: string }) => Promise<void>
  onRespondChange?: (requestId: string, accepted: boolean) => Promise<void>
  onWithdrawChange?: (requestId: string) => Promise<void>
}) {
  const isWork = Boolean(reimbursement.workDescription)
  const isCounterparty = isWork ? reimbursement.toId === user.id : reimbursement.authorId !== user.id
  const workDescription = isWork ? <small>{reimbursement.workDescription}</small> : null
  const ownsSource = reimbursement.fromId === user.id
  const ownPersonalAccounts = data.accounts.filter((account) => account.scope === 'personal' && account.ownerId === user.id)
  const selectableAccounts = ownsSource
    ? ownPersonalAccounts
    : [...ownPersonalAccounts, ...data.accounts.filter((account) => account.scope === 'family')]
  const existingAccountId = ownsSource ? reimbursement.fromAccountId : reimbursement.toAccountId
  const [selectedAccountId, setSelectedAccountId] = useState(existingAccountId ?? selectableAccounts[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [responseError, setResponseError] = useState('')
  const [editing, setEditing] = useState(false)
  const [editAmount, setEditAmount] = useState(() => reimbursement.amount.toFixed(2).replace('.', ','))
  const [editDate, setEditDate] = useState(reimbursement.date)
  const [editAccountId, setEditAccountId] = useState(existingAccountId ?? selectableAccounts[0]?.id ?? '')
  const [changeBusy, setChangeBusy] = useState(false)
  const [changeError, setChangeError] = useState('')
  const author = members.find((member) => member.id === reimbursement.authorId)
  const other = members.find((member) => member.id === (ownsSource ? reimbursement.toId : reimbursement.fromId))
  const respond = async (accepted: boolean) => {
    if (!onRespond || (accepted && !isWork && !selectedAccountId)) return
    setBusy(true)
    setResponseError('')
    try { await onRespond(reimbursement.id, accepted, accepted && !isWork ? selectedAccountId || undefined : undefined) }
    catch (reason) {
      const message = functionErrorMessage(reason)
      setResponseError(message.includes('reimbursement_accounts_required')
        ? 'Manca il conto della persona che ha creato il rimborso. La richiesta deve essere reinviata indicando quel conto.'
        : message.includes('work_reimbursement_exceeds_balance')
          ? 'Il saldo residuo è cambiato. Rifiuta la richiesta e chiedi un nuovo importo.'
          : message.includes('reimbursement_already_resolved')
          ? 'Questo rimborso è già stato gestito. Aggiorna la pagina per vedere lo stato corrente.'
        : message || 'Non è stato possibile aggiornare il rimborso.')
    } finally { setBusy(false) }
  }
  const requestChange = async (kind: 'update' | 'delete') => {
    if (!onRequestChange) return
    const amount = Number(editAmount.replace(',', '.'))
    if (kind === 'update' && (!Number.isFinite(amount) || amount <= 0 || !editDate)) {
      setChangeError('Inserisci importo e data validi.')
      return
    }
    setChangeBusy(true); setChangeError('')
    try {
      await onRequestChange(reimbursement.id, kind === 'delete' ? { kind } : {
        kind, amount, date: editDate,
        selectedAccountId: reimbursement.settlementMethod === 'purchase' ? undefined : editAccountId || undefined,
      })
      setEditing(false)
    } catch (reason) { setChangeError(functionErrorMessage(reason, 'Non è stato possibile inviare la rettifica.')) }
    finally { setChangeBusy(false) }
  }
  const resolveChange = async (accepted: boolean) => {
    if (!onRespondChange || !reimbursement.changeRequest) return
    setChangeBusy(true); setChangeError('')
    try { await onRespondChange(reimbursement.changeRequest.id, accepted) }
    catch (reason) { setChangeError(functionErrorMessage(reason, 'Non è stato possibile rispondere alla rettifica.')) }
    finally { setChangeBusy(false) }
  }
  const withdrawChange = async () => {
    if (!onWithdrawChange || !reimbursement.changeRequest) return
    setChangeBusy(true); setChangeError('')
    try { await onWithdrawChange(reimbursement.changeRequest.id) }
    catch (reason) { setChangeError(functionErrorMessage(reason, 'Non è stato possibile ritirare la rettifica.')) }
    finally { setChangeBusy(false) }
  }
  if (reimbursement.status === 'rejected') return <article className="reimbursement-review reimbursement-review--rejected">
    <span><X /></span><div><strong>{isWork ? 'Compensazione per lavoro rifiutata' : 'Rimborso rifiutato'}</strong>{workDescription}<small>{formatMoney(reimbursement.amount)} · registrato da {author?.name ?? 'un membro'}</small>{reimbursement.rejectedAt ? <small>Ultima interazione: {formatDate(reimbursement.rejectedAt.slice(0, 10))}</small> : null}</div>
  </article>
  if (reimbursement.status === 'cancelled') return <article className="reimbursement-review reimbursement-review--rejected">
    <span><Trash2 /></span><div><strong>{isWork ? 'Compensazione per lavoro annullata' : 'Rimborso annullato'}</strong>{workDescription}<small>{formatMoney(reimbursement.amount)} · Annullato · conservato nello storico</small>{reimbursement.cancelledAt ? <small>Ultima interazione: {formatDate(reimbursement.cancelledAt.slice(0, 10))}</small> : null}</div>
  </article>
  if (reimbursement.status !== 'pending') {
    const change = reimbursement.changeRequest
    const requestedByMe = change?.requestedBy === user.id
    return <article className="reimbursement-review reimbursement-review--confirmed">
      <span><Check /></span>
      <div><strong>{isWork ? 'Compensato con un lavoro' : 'Rimborso confermato'}</strong>{workDescription}<small>{formatMoney(reimbursement.amount)} · {formatDate(reimbursement.date)} · registrato da {author?.name ?? 'un membro'}</small>{reimbursement.confirmedAt ? <small>Ultima interazione: {formatDate(reimbursement.confirmedAt.slice(0, 10))}</small> : null}
        {change ? <div className="reimbursement-change-summary">
          <b>{change.kind === 'delete' ? 'Annullamento richiesto' : 'Modifica richiesta'}</b>
          {change.kind === 'update' ? <small>Nuovo importo {formatMoney(change.amount ?? reimbursement.amount)} · nuova data {formatDate(change.date ?? reimbursement.date)}{change.selectedAccountId ? ' · conto personale aggiornato' : ''}</small> : <small>Il rimborso resterà valido finché l’altra parte non approva.</small>}
          <small>{requestedByMe ? 'In attesa della conferma dell’altra parte.' : `${members.find((member) => member.id === change.requestedBy)?.name ?? 'L’altra parte'} chiede la tua conferma.`}</small>
        </div> : editing ? <div className="reimbursement-change-form">
          <label>Importo corretto<div className="money-input"><span>€</span><input aria-label="Importo corretto" value={editAmount} inputMode="decimal" onChange={(event) => setEditAmount(event.target.value)} /></div></label>
          <label>Data corretta<input aria-label="Data corretta" type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} /></label>
          {reimbursement.settlementMethod !== 'purchase' ? <label>{ownsSource ? 'Il tuo conto di origine' : 'Il tuo conto di destinazione'}{selectableAccounts.length === 1 ? <output>{selectableAccounts[0].name}{selectableAccounts[0].scope === 'family' ? ' · Condiviso' : ''}</output> : <select value={editAccountId} onChange={(event) => setEditAccountId(event.target.value)}>{selectableAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}{account.scope === 'family' ? ' · Condiviso' : ''}</option>)}</select>}</label> : <small>Categoria, beneficiario e tag della spesa restano modificabili dal destinatario nello storico movimenti.</small>}
        </div> : null}
        {changeError ? <small className="field-error" role="alert">{changeError}</small> : null}
      </div>
      <div className="reimbursement-review__actions">
        {change ? requestedByMe
          ? <button type="button" className="button button--ghost" disabled={changeBusy || !onWithdrawChange} onClick={() => void withdrawChange()}><X /> Ritira richiesta</button>
          : <><button type="button" className="button button--ghost" disabled={changeBusy || !onRespondChange} onClick={() => void resolveChange(false)}><X /> Rifiuta rettifica</button><button type="button" className="button button--primary" disabled={changeBusy || !onRespondChange} onClick={() => void resolveChange(true)}><Check /> Approva rettifica</button></>
          : editing
            ? <><button type="button" className="button button--ghost" disabled={changeBusy} onClick={() => { setEditing(false); setChangeError('') }}><X /> Annulla</button><button type="button" className="button button--primary" disabled={changeBusy || !onRequestChange} onClick={() => void requestChange('update')}><Check /> Invia modifica</button></>
            : <>{!isWork ? <button type="button" className="button button--ghost" disabled={!onRequestChange} onClick={() => setEditing(true)}><PenLine /> Modifica</button> : null}<button type="button" className="button button--ghost button--danger" disabled={!onRequestChange} onClick={() => void requestChange('delete')}><Trash2 /> Elimina</button></>}
      </div>
    </article>
  }
  if (!isCounterparty) return <article className="reimbursement-review">
    <span><Clock3 /></span><div><strong>In attesa di {other?.name ?? 'conferma'}</strong>{workDescription}<small>{formatMoney(reimbursement.amount)} · non ancora incluso nei saldi</small></div>
  </article>
  return <article className="reimbursement-review reimbursement-review--action">
    <span><Scale /></span>
    <div><strong>{author?.name ?? 'Un membro'} {isWork ? 'propone un lavoro del valore di' : 'ha registrato un rimborso di'} {formatMoney(reimbursement.amount)}</strong>
      {isWork ? <>{workDescription}<small>Conferma se hai ricevuto il lavoro e accetti il valore indicato.</small></> : <><small>Verifica il conto che ti appartiene prima di confermare.</small>
      {selectableAccounts.length === 1 ? <label>{ownsSource ? 'Il tuo conto di origine' : 'Il tuo conto di destinazione'}<output>{selectableAccounts[0].name}{selectableAccounts[0].scope === 'family' ? ' · Condiviso' : ''}</output></label> : selectableAccounts.length > 1 ? <label>{ownsSource ? 'Il tuo conto di origine' : 'Il tuo conto di destinazione'}<select value={selectedAccountId} onChange={(event) => setSelectedAccountId(event.target.value)}>
        <option value="">Seleziona un conto</option>
        {selectableAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}{account.scope === 'family' ? ' · Condiviso' : ''}</option>)}
      </select></label> : <p className="field-explanation">Crea un conto personale per confermare il rimborso.</p>}</>}
      {responseError ? <small className="field-error" role="alert">{responseError}</small> : null}
    </div>
    <div className="reimbursement-review__actions">
      <button type="button" className="button button--ghost" disabled={busy || !onRespond} onClick={() => void respond(false)}><X /> Rifiuta</button>
      {isWork || selectableAccounts.length ? <button type="button" className="button button--primary" disabled={busy || !onRespond || (!isWork && !selectedAccountId)} onClick={() => void respond(true)}><Check /> {isWork ? 'Conferma lavoro' : 'Conferma'}</button> : null}
    </div>
  </article>
}
