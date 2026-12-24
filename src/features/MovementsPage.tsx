import { MonthYearPicker } from '../components/MonthYearPicker'
import { ArrowLeftRight, Search } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { DonutChart } from '../components/DonutChart'
import { MovementList } from '../components/MovementList'
import { ActionMenu } from '../components/ActionMenu'
import { movementAllocations, movementHasSharedPortion, movementsForMonth, sharedMovementAmount, totalsByCategory, visibleMovements } from '../lib/calculations'
import { formatDate, formatMoney, selectableMonths, todayISO } from '../lib/format'
import type { AppData, Movement, Transfer, User } from '../types'

interface Props {
  data: AppData
  user: User
  onEdit: (movement: Movement) => void
  onRepeat?: (movement: Movement) => void
  onDelete: (id: string) => void
  onEditTransfer: (transfer: Transfer) => void
  onDeleteTransfer: (id: string) => void
}

export function MovementsPage({ data, user, onEdit, onRepeat, onDelete, onEditTransfer, onDeleteTransfer }: Props) {
  const [section, setSection] = useState<'expense' | 'income' | 'shared' | 'transfer'>('expense')
  const [month, setMonth] = useState(() => todayISO().slice(0, 7))
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('date-desc')
  const order = section === 'transfer' && sort.startsWith('category') ? 'date-desc' : sort
  const direction = order.endsWith('asc') ? 1 : -1
  const familyAccounts = new Set(data.accounts.filter(account => account.scope === 'family').map(account => account.id))
  const amount = (item: Movement) => section === 'shared' && !familyAccounts.has(item.accountId)
    ? sharedMovementAmount(item) : item.amount
  const categoryNames = new Map(data.categories.map(category => [category.id, category.name]))
  const categoryName = (item: Movement) => movementAllocations(item)
    .map(part => categoryNames.get(part.categoryId) ?? 'Senza categoria').join(' · ')
  const compare = (a: Movement | Transfer, b: Movement | Transfer) => {
    const newest = b.date.localeCompare(a.date)
    if (order.startsWith('date')) return -direction * newest
    if ('type' in a && 'type' in b) {
      if (order.startsWith('category')) return direction * categoryName(a).localeCompare(categoryName(b), 'it', { sensitivity: 'base' }) || newest
      return direction * (amount(a) - amount(b)) || newest
    }
    return direction * (a.amount - b.amount) || newest
  }
  const deferredQuery = useDeferredValue(query.toLowerCase())
  const visible = useMemo(() => visibleMovements(data, user.id), [data, user.id])
  const visibleAccountIds = useMemo(() => new Set(data.accounts
    .filter((account) => account.scope === 'family' || account.ownerId === user.id)
    .map((account) => account.id)), [data.accounts, user.id])
  const transfers = useMemo(() => data.transfers.filter((transfer) =>
    transfer.authorId === user.id || visibleAccountIds.has(transfer.fromAccountId) || visibleAccountIds.has(transfer.toAccountId)), [data.transfers, user.id, visibleAccountIds])
  const monthOptions = selectableMonths([...visible.map((movement) => movement.date), ...transfers.map((transfer) => transfer.date)], month)
  const monthly = movementsForMonth(visible, month)
  const shared = monthly.filter((item) => movementHasSharedPortion(data, item))
  const chartExpense = totalsByCategory(data, (section === 'shared' ? shared : monthly).filter((item) => item.type === 'expense'), section === 'shared', section === 'expense' ? month : undefined)
  const chartIncome = totalsByCategory(data, (section === 'shared' ? shared : monthly).filter((item) => item.type === 'income'), section === 'shared')
  const list = monthly
    .filter((item) => section === 'shared' ? movementHasSharedPortion(data, item) : item.type === section)
    .filter((item) => {
      const category = movementAllocations(item).map((allocation) => data.categories.find((entry) => entry.id === allocation.categoryId)?.name ?? '').join(' ')
      const beneficiary = data.beneficiaries.find((entry) => entry.id === item.beneficiaryId)?.name ?? ''
      const sender = data.senders.find((entry) => entry.id === item.senderId)?.name ?? ''
      const missingCounterparty = item.type === 'income' && !item.senderId ? 'nessun mittente' : item.type === 'expense' && !item.beneficiaryId ? 'nessun beneficiario' : ''
      const tag = movementAllocations(item).flatMap((allocation) => allocation.tagIds)
        .map((tagId) => data.tags.find((entry) => entry.id === tagId)?.name ?? '').join(' ')
      return `${item.description} ${item.comments ?? ''} ${category} ${beneficiary} ${sender} ${missingCounterparty} ${tag}`.toLowerCase().includes(deferredQuery)
    }).toSorted(compare)
  const transferList = transfers
    .filter((transfer) => transfer.date.startsWith(month))
    .filter((transfer) => {
      const from = data.accounts.find((account) => account.id === transfer.fromAccountId)?.name ?? 'Conto non visibile'
      const to = data.accounts.find((account) => account.id === transfer.toAccountId)?.name ?? 'Conto non visibile'
      return `${transfer.description} ${from} ${to}`.toLowerCase().includes(deferredQuery)
    })
    .toSorted(compare)
  const resultCount = section === 'transfer' ? transferList.length : list.length

  return <div className="page movements-page">
    <div className="page-heading"><div><h1>Spese ed Entrate</h1><p>Analizza spese, entrate e giro fondi.</p></div></div>
    <div className="movement-toolbar">
      <div className="tabs movement-tabs"><button aria-pressed={section === 'expense'} className={section === 'expense' ? 'active' : ''} onClick={() => setSection('expense')}>Spese</button><button aria-pressed={section === 'income'} className={section === 'income' ? 'active tab-income' : 'tab-income'} onClick={() => setSection('income')}>Entrate</button><button aria-pressed={section === 'shared'} className={section === 'shared' ? 'active' : ''} onClick={() => setSection('shared')}>Condivise</button><button aria-pressed={section === 'transfer'} className={section === 'transfer' ? 'active tab-transfer' : 'tab-transfer'} onClick={() => setSection('transfer')}>Giro fondi</button></div>
      <MonthYearPicker value={month} options={monthOptions} onChange={setMonth} />
    </div>
    {section === 'transfer'
      ? <section className="transfer-summary"><span><ArrowLeftRight /></span><div><small>Fondi spostati nel mese</small><strong>{formatMoney(transferList.reduce((sum, transfer) => sum + transfer.amount, 0))}</strong></div></section>
      : section === 'shared' ? <div className="shared-donuts"><DonutChart title="Spese condivise" data={chartExpense} tone="expense" compact /><DonutChart title="Entrate condivise" data={chartIncome} tone="income" compact /></div> : <DonutChart title={section === 'expense' ? 'Spese per categoria' : 'Entrate per categoria'} data={section === 'expense' ? chartExpense : chartIncome} tone={section} />}
    <section className="movements-ledger"><div className="section-title-row"><div><h2>Movimenti</h2><p>{resultCount} {resultCount === 1 ? 'risultato' : 'risultati'} nel mese{section === 'shared' ? ' · importi condivisi' : ''}</p></div>
      <div className="ledger-tools">
        <label className="month-field"><select aria-label="Ordina movimenti" value={order} onChange={event => setSort(event.target.value)}>
          <option value="date-desc">Data · più recenti</option>
          <option value="date-asc">Data · più lontani</option>
          <option value="amount-desc">Importo · decrescente</option>
          <option value="amount-asc">Importo · crescente</option>
          {section !== 'transfer' && <>
            <option value="category-asc">Categoria · A–Z</option>
            <option value="category-desc">Categoria · Z–A</option>
          </>}
        </select></label>
        <label className="search-field"><Search /><input aria-label="Cerca nei movimenti del mese" placeholder={section === 'transfer' ? 'Cerca giro fondi o conto' : 'Cerca movimento o tag'} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      </div>
    </div>{section === 'transfer' ? <TransferList data={data} transfers={transferList} user={user} onEdit={onEditTransfer} onDelete={onDeleteTransfer} /> : <MovementList data={data} movements={list} preserveOrder user={user} onEdit={onEdit} onRepeat={onRepeat} onDelete={onDelete} sharedAmountsOnly={section === 'shared'} />}</section>
  </div>
}

function TransferList({ data, transfers, user, onEdit, onDelete }: { data: AppData; transfers: Transfer[]; user: User; onEdit: (transfer: Transfer) => void; onDelete: (id: string) => void }) {
  if (!transfers.length) return <div className="empty-state"><ArrowLeftRight /><h3>Nessun giro fondi</h3><p>Non ci sono trasferimenti per questa selezione.</p></div>
  return <div className="movement-list transfer-list">{transfers.map((transfer) => {
    const from = data.accounts.find((account) => account.id === transfer.fromAccountId)
    const to = data.accounts.find((account) => account.id === transfer.toAccountId)
    const canEdit = transfer.authorId === user.id
    return <article className="movement-row transfer-row" key={transfer.id}>
      <span className="movement-row__icon movement-row__icon--transfer"><ArrowLeftRight /></span>
      <div className="movement-row__name"><strong>{transfer.description}</strong><small>Giro fondi{transfer.feeAmount ? ` · spese ${formatMoney(transfer.feeAmount)}` : ''}</small></div>
      <div className="movement-row__meta"><small>Dal conto</small><span>{from?.name ?? 'Conto non visibile'}</span></div>
      <div className="movement-row__meta"><small>Al conto</small><span>{to?.name ?? 'Conto non visibile'}</span></div>
      <time>{formatDate(transfer.date)}</time>
      <strong className="movement-row__amount movement-row__amount--transfer">{formatMoney(transfer.amount)}</strong>
      <div className="row-actions"><ActionMenu label={`Azioni per ${transfer.description}`} items={[{ label: 'Modifica', disabled: !canEdit, onSelect: () => canEdit && onEdit(transfer) }, { label: 'Elimina', danger: true, disabled: !canEdit, onSelect: () => canEdit && confirm('Eliminare questo giro fondi? I saldi dei conti verranno aggiornati.') && onDelete(transfer.id) }]} /></div>
    </article>
  })}</div>
}
