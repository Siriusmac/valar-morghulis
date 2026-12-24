import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, LockKeyhole, Share2 } from 'lucide-react'
import { ActionMenu } from './ActionMenu'
import { movementAllocations, movementHasSharedPortion, movementTagIds, sharedMovementAmount } from '../lib/calculations'
import { debtCompensationAccountId, debtCompensationAccountLabel } from '../lib/commissioned'
import { formatDate, formatMoney } from '../lib/format'
import type { AppData, Movement, Transfer, User } from '../types'

interface Props {
  data: AppData
  movements: Movement[]
  preserveOrder?: boolean
  user?: User
  onEdit?: (movement: Movement) => void
  repeatLabel?: 'Ripeti' | 'Duplica'
  onRepeat?: (movement: Movement) => void
  onDelete?: (id: string) => void
  onRequestDelete?: (movement: Movement) => void
  onEditTransfer?: (transfer: Transfer) => void
  onDeleteTransfer?: (id: string) => void
  compact?: boolean
  sharedAmountsOnly?: boolean
  transfers?: Transfer[]
  transferAmount?: (transfer: Transfer) => number
  accountId?: string
  movementAmount?: (movement: Movement) => number
}

export function MovementList({ data, movements, preserveOrder = false, user, onEdit, onRepeat, repeatLabel = 'Ripeti', onDelete, onRequestDelete, onEditTransfer, onDeleteTransfer, compact = false, sharedAmountsOnly = false, transfers = [], transferAmount, accountId, movementAmount }: Props) {
  const hasActions = Boolean((onEdit && (onDelete || onRequestDelete)) || (onEditTransfer && onDeleteTransfer))
  const entries = [
    ...movements.map((movement) => ({ kind: 'movement' as const, date: movement.date, movement })),
    ...transfers.map((transfer) => ({ kind: 'transfer' as const, date: transfer.date, transfer })),
  ]
  if (!preserveOrder) entries.sort((a, b) => b.date.localeCompare(a.date))
  if (!entries.length) return <div className="empty-state"><ArrowUpRight /><h3>Nessun movimento</h3><p>Non ci sono dati per questa selezione.</p></div>
  return <div className={`movement-list ${compact ? 'movement-list--compact' : ''} ${hasActions ? 'movement-list--editable' : ''}`}>
    {entries.map((entry) => {
      if (entry.kind === 'transfer') {
        const transfer = entry.transfer
        const from = data.accounts.find((item) => item.id === transfer.fromAccountId)
        const to = data.accounts.find((item) => item.id === transfer.toAccountId)
        const missingAccountLabel = transfer.authorId === user?.id ? 'Conto eliminato' : 'Conto non visibile'
        const isOutgoing = transfer.fromAccountId === accountId
        const otherAccount = isOutgoing ? to : from
        const canEdit = user?.id === transfer.authorId
        const categoryAmount = transferAmount?.(transfer)
        return <article className="movement-row movement-row--account-transfer" key={`transfer-${transfer.id}`}>
          <span className="movement-row__icon movement-row__icon--transfer"><ArrowLeftRight /></span>
          <div className="movement-row__name"><strong>{categoryAmount === undefined ? transfer.description : `Commissione · ${transfer.description}`}</strong><small>{categoryAmount === undefined ? `${isOutgoing ? `Verso ${otherAccount?.name ?? missingAccountLabel.toLocaleLowerCase('it-IT')}` : `Da ${otherAccount?.name ?? missingAccountLabel.toLocaleLowerCase('it-IT')}`}${transfer.feeAmount ? ` · spese ${formatMoney(transfer.feeAmount)}` : ''}` : `Giro fondi da ${from?.name ?? missingAccountLabel} a ${to?.name ?? missingAccountLabel}`}</small></div>
          <div className="movement-row__meta"><small>Dal conto</small><span>{from?.name ?? missingAccountLabel}</span></div>
          <div className="movement-row__meta"><small>Al conto</small><span>{to?.name ?? missingAccountLabel}</span></div>
          <span className="scope-label"><ArrowLeftRight />Giro fondi</span>
          <time>{formatDate(transfer.date)}</time>
          <strong className={`movement-row__amount movement-row__amount--${categoryAmount === undefined ? 'transfer' : 'expense'}`}>{categoryAmount === undefined ? isOutgoing ? '−' : '+' : '−'}{formatMoney(categoryAmount ?? transfer.amount)}</strong>
          {onEditTransfer && onDeleteTransfer ? <div className="row-actions"><ActionMenu label={`Azioni per ${transfer.description}`} items={[{ label: 'Modifica', disabled: !canEdit, onSelect: () => canEdit && onEditTransfer(transfer) }, { label: 'Elimina', danger: true, disabled: !canEdit, onSelect: () => canEdit && confirm('Eliminare questo giro fondi? I saldi dei conti verranno aggiornati.') && onDeleteTransfer(transfer.id) }]} /></div> : null}
        </article>
      }
      const movement = entry.movement
      const category = data.categories.find((item) => item.id === movement.categoryId)
      const account = data.accounts.find((item) => item.id === movement.accountId)
      const accountName = movement.accountId === debtCompensationAccountId ? debtCompensationAccountLabel : account?.name ?? (movement.authorId === user?.id ? 'Conto eliminato' : 'Conto non visibile')
      const welfareAccount = data.accounts.find((item) => item.id === movement.welfareAccountId)
      const beneficiary = data.beneficiaries.find((item) => item.id === movement.beneficiaryId)
      const sender = data.senders.find((item) => item.id === movement.senderId)
      const counterparty = movement.type === 'income'
        ? sender?.name ?? 'Nessun mittente'
        : beneficiary?.name ?? 'Nessun beneficiario'
      const allocations = movementAllocations(movement)
      const tagNames = [...new Set([
        ...movementTagIds(movement),
        ...allocations.flatMap((allocation) => allocation.tagIds),
      ])]
        .map((tagId) => data.tags.find((item) => item.id === tagId)?.name)
        .filter((name): name is string => Boolean(name))
      const canEdit = user?.id === movement.authorId
      const hasSharedPortion = movementHasSharedPortion(data, movement)
      const isMixed = account?.scope !== 'family' && allocations.some((item) => item.shared) && allocations.some((item) => !item.shared)
      const accountAmount = accountId && movement.welfareAccountId === accountId && movement.welfareAccountId !== movement.accountId
        ? movement.welfareAmount ?? 0
        : accountId && movement.accountId === accountId && movement.welfareAccountId && movement.welfareAccountId !== movement.accountId
          ? movement.amount - (movement.welfareAmount ?? 0)
          : movement.amount
      const displayedAmount = movementAmount?.(movement) ?? (sharedAmountsOnly && account?.scope !== 'family' ? sharedMovementAmount(movement) : accountAmount)
      return <article className="movement-row" key={movement.id}>
        <span className={`movement-row__icon movement-row__icon--${movement.type}`}>{movement.type === 'income' ? <ArrowDownLeft /> : <ArrowUpRight />}</span>
        <div className="movement-row__name"><strong>{movement.description}</strong><small>{counterparty}{tagNames.length ? `${counterparty ? ' · ' : ''}${tagNames.map((name) => `#${name}`).join(' · ')}` : ''}{movement.comments ? `${counterparty || tagNames.length ? ' · ' : ''}${movement.comments}` : ''}</small></div>
        <div className="movement-row__meta"><small>Categoria</small><span><i style={{ background: category?.color }} />{movement.splits?.length ? `${allocations.length} categorie` : category?.name}</span></div>
        <div className="movement-row__meta"><small>Conto</small><span>{accountId === movement.welfareAccountId && welfareAccount ? welfareAccount.name : accountName}{movement.welfareAmount && !accountId ? ` + ${welfareAccount?.name ?? 'Wellfare'}` : ''}</span></div>
        <span className={`scope-label ${hasSharedPortion ? 'scope-label--shared' : ''}`}>{hasSharedPortion ? <Share2 /> : <LockKeyhole />}{isMixed ? 'Misto' : hasSharedPortion ? 'Condiviso' : 'Personale'}</span>
        <time>{formatDate(movement.date)}</time>
        <strong className={`movement-row__amount movement-row__amount--${movement.type}`} title={sharedAmountsOnly ? 'Quota condivisa del movimento' : undefined}>{movement.type === 'income' ? '+' : '−'}{formatMoney(displayedAmount)}</strong>
        {onEdit && (onDelete || onRequestDelete) ? <div className="row-actions"><ActionMenu label={`Azioni per ${movement.description}`} items={[{ label: 'Modifica', disabled: !canEdit, onSelect: () => canEdit && onEdit(movement) }, ...(onRepeat ? [{ label: repeatLabel, disabled: !canEdit, onSelect: () => canEdit && onRepeat(movement) }] : []), { label: 'Elimina', danger: true, disabled: !canEdit, onSelect: () => {
          if (!canEdit) return
          if (onRequestDelete) onRequestDelete(movement)
          else if (onDelete && confirm(movement.installmentPlanId && movement.installmentNumber === 1 ? 'Eliminare questo acquisto e tutte le rate collegate?' : 'Eliminare questo movimento?')) onDelete(movement.id)
        } }]} /></div> : null}
      </article>
    })}
  </div>
}
