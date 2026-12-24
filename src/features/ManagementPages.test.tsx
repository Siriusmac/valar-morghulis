// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MovementList } from '../components/MovementList'
import { defaultData, users } from '../lib/seed'
import { todayISO } from '../lib/format'
import type { Account, Beneficiary, Sender } from '../types'
import { AccountsPage, BeneficiariesPage, CategoriesPage, TagsPage } from './ManagementPages'

afterEach(cleanup)

const directoryNames = () => Array.from(document.querySelectorAll('.directory-grid article > div > strong')).map((item) => item.textContent)

describe('Directory ordering', () => {
  it('ordina alfabeticamente categorie, tag, beneficiari e mittenti', () => {
    const data = structuredClone(defaultData)
    data.movements = []
    data.scheduledPayments = []
    data.categories.reverse()
    data.tags.reverse()
    data.beneficiaries.reverse()
    data.senders.reverse()
    const expectedNames = <T extends { name: string }>(items: T[]) => items
      .filter((item: T & { scope?: string; ownerId?: string }) => item.scope === 'family' || item.ownerId === users[0].id)
      .map((item) => item.name)
      .toSorted((left, right) => left.localeCompare(right, 'it-IT', { sensitivity: 'base', numeric: true }))

    render(<CategoriesPage data={data} user={users[0]} onAdd={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} onShowMovements={vi.fn()} />)
    expect(directoryNames()).toEqual(expectedNames(data.categories))

    cleanup()
    render(<TagsPage onDelete={vi.fn()} data={data} user={users[0]} onAdd={vi.fn()} onUpdate={vi.fn()} onAddReport={vi.fn()} onRemoveReport={vi.fn()} onShowMovements={vi.fn()} />)
    expect(directoryNames()).toEqual(expectedNames(data.tags))

    cleanup()
    render(<BeneficiariesPage data={data} user={users[0]} onAddBeneficiary={vi.fn()} onUpdateBeneficiary={vi.fn()} onDeleteBeneficiary={vi.fn()} onAddSender={vi.fn()} onUpdateSender={vi.fn()} onDeleteSender={vi.fn()} onShowMovements={vi.fn()} />)
    const visibleBeneficiaries = data.beneficiaries.filter((item) => !item.id.startsWith('beneficiary-user-'))
    expect(directoryNames()).toEqual(expectedNames(visibleBeneficiaries))
    fireEvent.click(screen.getByRole('button', { name: 'Mittenti' }))
    expect(directoryNames()).toEqual(expectedNames(data.senders))
  })
})

describe('TagsPage', () => {
  it('asks for confirmation, supports cancellation and deletes only the selected tag', () => {
    const onDelete = vi.fn()
    render(<TagsPage data={defaultData} user={users[0]} onDelete={onDelete} onAdd={vi.fn()} onUpdate={vi.fn()} onAddReport={vi.fn()} onRemoveReport={vi.fn()} onShowMovements={vi.fn()} />)
    const tag = defaultData.tags[0]
    const openDeletion = () => {
      fireEvent.click(screen.getByRole('button', { name: `Azioni per ${tag.name}` }))
      fireEvent.click(screen.getByRole('menuitem', { name: 'Elimina' }))
    }
    openDeletion()
    const dialog = screen.getByRole('dialog', { name: `Elimina ${tag.name}` })
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(screen.getByText(/I movimenti e gli altri tag saranno conservati/)).toBeTruthy()
    expect(onDelete).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }))
    expect(onDelete).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    openDeletion()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onDelete).not.toHaveBeenCalled()
    openDeletion()
    fireEvent.click(screen.getByRole('button', { name: 'Elimina' }))
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(tag.id)
  })

  it('mostra i comandi dei riepiloghi prima dell’elenco dei tag', () => {
    render(<TagsPage onDelete={vi.fn()} data={defaultData} user={users[0]} onAdd={vi.fn()} onUpdate={vi.fn()} onAddReport={vi.fn()} onRemoveReport={vi.fn()} onShowMovements={vi.fn()} />)

    const toolbar = screen.getByRole('heading', { name: 'Righe di riepilogo' }).closest('.tag-report-toolbar')!
    const tagList = document.querySelector('.directory-grid')!

    expect(toolbar.compareDocumentPosition(tagList) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('CategoriesPage', () => {
  it('include le commissioni dei giro fondi nel dettaglio della categoria', () => {
    const data = structuredClone(defaultData)
    data.categories.push({ id: 'fees-nexi', name: 'Commissioni Nexi', scope: 'personal', ownerId: users[0].id, movementType: 'expense', color: '#a87921' })
    const transfer = {
      id: 'yap-to-cash', authorId: users[0].id,
      fromAccountId: 'simone-card', toAccountId: 'simone-cash',
      amount: 250, feeAmount: 1, feeCategoryId: 'fees-nexi', date: '2026-09-10', description: 'Giro fondi',
    }
    data.transfers = [transfer]
    const onShowMovements = vi.fn()

    render(<CategoriesPage data={data} user={users[0]} onAdd={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} onShowMovements={onShowMovements} />)
    fireEvent.click(screen.getByText('Commissioni Nexi').closest('article')!)

    const [, , , , transferFilter, transferAmount] = onShowMovements.mock.calls[0]
    expect(transferFilter(transfer)).toBe(true)
    expect(transferAmount(transfer)).toBe(1)
  })
})

describe('BeneficiariesPage', () => {
  it('keeps the beneficiary identity so historical movements show the updated name', () => {
    const data = structuredClone(defaultData)
    const onUpdate = vi.fn()
    render(
      <BeneficiariesPage
        data={data}
        user={users[0]}
        onAddBeneficiary={vi.fn()}
        onUpdateBeneficiary={onUpdate}
        onDeleteBeneficiary={vi.fn()}
        onAddSender={vi.fn()}
        onUpdateSender={vi.fn()}
        onDeleteSender={vi.fn()}
        onShowMovements={vi.fn()}
      />,
    )

    const lidlCard = screen.getByText('Lidl').closest('article')!
    fireEvent.click(within(lidlCard).getByRole('button', { name: 'Azioni per Lidl' }))
    fireEvent.click(within(lidlCard).getByRole('menuitem', { name: 'Modifica' }))
    fireEvent.change(screen.getByLabelText('Nome beneficiario Lidl'), { target: { value: 'Lidl Italia' } })
    fireEvent.click(within(lidlCard).getByRole('button', { name: 'Salva' }))

    expect(onUpdate).toHaveBeenCalledOnce()
    const updatedBeneficiary = onUpdate.mock.calls[0][0] as Beneficiary
    expect(updatedBeneficiary).toMatchObject({ id: 'lidl', name: 'Lidl Italia' })

    cleanup()
    const updatedData = {
      ...data,
      beneficiaries: data.beneficiaries.map((item) => item.id === updatedBeneficiary.id ? updatedBeneficiary : item),
    }
    const historicalMovement = data.movements.find((movement) => movement.id === 'seed-1')!
    render(<MovementList data={updatedData} movements={[historicalMovement]} />)

    expect(screen.getByText(/Lidl Italia/)).toBeTruthy()
    expect(historicalMovement.beneficiaryId).toBe('lidl')
  })

  it('switches to senders and keeps their identity when the name changes', () => {
    const data = structuredClone(defaultData)
    const onUpdateSender = vi.fn()
    render(
      <BeneficiariesPage
        data={data}
        user={users[0]}
        onAddBeneficiary={vi.fn()}
        onUpdateBeneficiary={vi.fn()}
        onDeleteBeneficiary={vi.fn()}
        onAddSender={vi.fn()}
        onUpdateSender={onUpdateSender}
        onDeleteSender={vi.fn()}
        onShowMovements={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Mittenti' }))
    const senderCard = screen.getByText('Datore di lavoro').closest('article')!
    fireEvent.click(within(senderCard).getByRole('button', { name: 'Azioni per Datore di lavoro' }))
    fireEvent.click(within(senderCard).getByRole('menuitem', { name: 'Modifica' }))
    fireEvent.change(screen.getByLabelText('Nome mittente Datore di lavoro'), { target: { value: 'Alfred Home Solutions' } })
    fireEvent.click(within(senderCard).getByRole('button', { name: 'Salva' }))

    const updatedSender = onUpdateSender.mock.calls[0][0] as Sender
    expect(updatedSender).toMatchObject({ id: 'datore-lavoro', name: 'Alfred Home Solutions' })
    expect(data.movements.find((movement) => movement.id === 'seed-4')?.senderId).toBe('datore-lavoro')
  })

  it('deletes a beneficiary and lets the user reassign its movements', () => {
    const onDeleteBeneficiary = vi.fn()
    render(
      <BeneficiariesPage
        data={structuredClone(defaultData)}
        user={users[0]}
        onAddBeneficiary={vi.fn()}
        onUpdateBeneficiary={vi.fn()}
        onDeleteBeneficiary={onDeleteBeneficiary}
        onAddSender={vi.fn()}
        onUpdateSender={vi.fn()}
        onDeleteSender={vi.fn()}
        onShowMovements={vi.fn()}
      />,
    )

    const lidlCard = screen.getByText('Lidl').closest('article')!
    fireEvent.click(within(lidlCard).getByRole('button', { name: 'Azioni per Lidl' }))
    fireEvent.click(within(lidlCard).getByRole('menuitem', { name: 'Elimina' }))
    fireEvent.change(screen.getByLabelText('Attribuisci i movimenti a'), { target: { value: 'eurospar' } })
    fireEvent.click(screen.getByRole('button', { name: 'Elimina' }))

    expect(onDeleteBeneficiary).toHaveBeenCalledWith('lidl', 'eurospar')
  })

  it('deletes a sender and can leave its movements without a sender', () => {
    const onDeleteSender = vi.fn()
    render(
      <BeneficiariesPage
        data={structuredClone(defaultData)}
        user={users[0]}
        onAddBeneficiary={vi.fn()}
        onUpdateBeneficiary={vi.fn()}
        onDeleteBeneficiary={vi.fn()}
        onAddSender={vi.fn()}
        onUpdateSender={vi.fn()}
        onDeleteSender={onDeleteSender}
        onShowMovements={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Mittenti' }))
    const senderCard = screen.getByText('Datore di lavoro').closest('article')!
    fireEvent.click(within(senderCard).getByRole('button', { name: 'Azioni per Datore di lavoro' }))
    fireEvent.click(within(senderCard).getByRole('menuitem', { name: 'Elimina' }))
    fireEvent.click(screen.getByRole('button', { name: 'Elimina' }))

    expect(onDeleteSender).toHaveBeenCalledWith('datore-lavoro', undefined)
  })

  it('groups movements without a beneficiary in a dedicated row', () => {
    const data = structuredClone(defaultData)
    data.movements[0].beneficiaryId = undefined
    render(
      <BeneficiariesPage
        data={data}
        user={users[0]}
        onAddBeneficiary={vi.fn()}
        onUpdateBeneficiary={vi.fn()}
        onDeleteBeneficiary={vi.fn()}
        onAddSender={vi.fn()}
        onUpdateSender={vi.fn()}
        onDeleteSender={vi.fn()}
        onShowMovements={vi.fn()}
      />,
    )

    expect(screen.getByText('Nessun beneficiario')).toBeTruthy()
  })
})

describe('AccountsPage', () => {
  const families = [
    { id: 'family-one', name: 'Famiglia Uno' },
    { id: 'family-two', name: 'Famiglia Due' },
  ]

  it('shows the current-month balance and saves a monthly spending limit', () => {
    const data = structuredClone(defaultData)
    const currentMonth = todayISO().slice(0, 7)
    data.movements = [{ ...data.movements[0], date: `${currentMonth}-02`, amount: 90, shared: false }]
    const onUpdate = vi.fn()
    render(<AccountsPage data={data} user={users[0]} families={families} activeFamilyId="family-one" onAdd={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} onShowMovements={vi.fn()} />)

    const accountRow = screen.getByText('Conto corrente').closest('article')!
    expect(within(accountRow).getByText('Saldo del mese')).toBeTruthy()
    expect(within(accountRow).getByText(/-90,00/)).toBeTruthy()
    fireEvent.click(within(accountRow).getByRole('button', { name: 'Azioni per Conto corrente' }))
    fireEvent.click(within(accountRow).getByRole('menuitem', { name: 'Modifica conto e limite' }))
    fireEvent.change(screen.getByLabelText('Limite di spesa mensile'), { target: { value: '500,00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))

    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ id: 'simone-bank', monthlySpendingLimit: 500 }))
  })

  it('richiede lo storico completo del conto, inclusi i giri fondi', () => {
    const onShowMovements = vi.fn()
    render(<AccountsPage data={structuredClone(defaultData)} user={users[0]} families={families} activeFamilyId="family-one" onAdd={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} onShowMovements={onShowMovements} />)

    const accountRow = screen.getByText('Conto corrente').closest('article')!
    fireEvent.click(within(accountRow).getByRole('button', { name: 'Vedi movimenti di Conto corrente' }))

    expect(onShowMovements).toHaveBeenCalledWith(expect.stringContaining('Conto corrente'), expect.any(Function), undefined, 'simone-bank')
  })

  it('crea un conto condiviso dal tipo nella famiglia già attiva', async () => {
    const onAdd = vi.fn()
    render(<AccountsPage data={structuredClone(defaultData)} user={users[0]} families={families} activeFamilyId="family-two" onAdd={onAdd} onUpdate={vi.fn()} onDelete={vi.fn()} onShowMovements={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi conto' }))
    fireEvent.change(screen.getByLabelText('Nome conto'), { target: { value: 'Spese casa' } })
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'shared' } })
    expect((screen.getByLabelText('Visibilità') as HTMLSelectElement).value).toBe('family')
    fireEvent.click(screen.getByRole('button', { name: 'Crea conto' }))
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ type: 'bank', scope: 'family', ownerId: undefined }), 'family-two'))
  })

  it('asks explicitly which family owns a new shared account', async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined)
    render(<AccountsPage data={structuredClone(defaultData)} user={users[0]} families={families} activeFamilyId="family-one" onAdd={onAdd} onUpdate={vi.fn()} onDelete={vi.fn()} onShowMovements={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi conto' }))
    fireEvent.change(screen.getByLabelText('Nome conto'), { target: { value: 'Vacanze' } })
    fireEvent.change(screen.getByLabelText('Visibilità'), { target: { value: 'family' } })
    fireEvent.change(screen.getByLabelText('Famiglia del conto'), { target: { value: 'family-two' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crea conto' }))

    await waitFor(() => expect(onAdd).toHaveBeenCalledOnce())
    const [account, familyId] = onAdd.mock.calls[0] as [Account, string]
    expect(account).toMatchObject({ name: 'Vacanze', scope: 'family' })
    expect(familyId).toBe('family-two')
  })

  it('crea un conto Wellfare esclusivamente personale', async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined)
    render(<AccountsPage data={structuredClone(defaultData)} user={users[0]} families={families} activeFamilyId="family-one" onAdd={onAdd} onUpdate={vi.fn()} onDelete={vi.fn()} onShowMovements={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi conto' }))
    fireEvent.change(screen.getByLabelText('Nome conto'), { target: { value: 'Buoni pasto' } })
    fireEvent.change(screen.getByText('Tipo').querySelector('select')!, { target: { value: 'welfare' } })
    expect(screen.getByText('Visibilità').querySelector('select')).toBeNull()
    expect(screen.getByText('Visibilità').querySelector('output')?.textContent).toBe('Personale')
    fireEvent.click(screen.getByRole('button', { name: 'Crea conto' }))

    await waitFor(() => expect(onAdd).toHaveBeenCalledOnce())
    expect(onAdd.mock.calls[0][0]).toMatchObject({ name: 'Buoni pasto', type: 'welfare', scope: 'personal', ownerId: users[0].id })
  })

  it('updates reimbursement visibility independently for multiple families', async () => {
    const onChange = vi.fn().mockResolvedValue(undefined)
    render(<AccountsPage data={structuredClone(defaultData)} user={users[0]} families={families} activeFamilyId="family-one" onAdd={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} onShowMovements={vi.fn()} reimbursementSharing={{
      references: [{ familyId: 'family-one', ownerId: users[0].id, accountId: 'simone-bank', name: 'Conto corrente' }],
      onChange,
    }} />)

    const accountRow = screen.getByText('Conto corrente').closest('article')!
    fireEvent.click(within(accountRow).getByLabelText('Famiglia Due'))

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'simone-bank' }), ['family-one', 'family-two']))
  })

  it('asks how to handle linked movements before deleting an account', async () => {
    const onDelete = vi.fn().mockResolvedValue(undefined)
    render(<AccountsPage data={structuredClone(defaultData)} user={users[0]} families={families} activeFamilyId="family-one" onAdd={vi.fn()} onUpdate={vi.fn()} onDelete={onDelete} onShowMovements={vi.fn()} />)

    const accountRow = screen.getByText('Conto corrente').closest('article')!
    fireEvent.click(within(accountRow).getByRole('button', { name: 'Azioni per Conto corrente' }))
    fireEvent.click(within(accountRow).getByRole('menuitem', { name: 'Elimina conto' }))

    expect(screen.getByText('Come gestire i movimenti')).toBeTruthy()
    expect(screen.getByText(/operazioni sono collegate/)).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Elimina tutti i movimenti collegati'))
    fireEvent.click(screen.getByRole('button', { name: 'Elimina conto' }))

    await waitFor(() => expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'simone-bank' }), 'delete', undefined))
  })

  it('allows reassignment only to a compatible account', async () => {
    const data = structuredClone(defaultData)
    data.accounts.push({ id: 'simone-bank-2', ownerId: users[0].id, name: 'Secondo conto', institution: 'Banca', type: 'bank', scope: 'personal', openingBalance: 0 })
    const onDelete = vi.fn().mockResolvedValue(undefined)
    render(<AccountsPage data={data} user={users[0]} families={families} activeFamilyId="family-one" onAdd={vi.fn()} onUpdate={vi.fn()} onDelete={onDelete} onShowMovements={vi.fn()} />)

    const accountRow = screen.getByText('Conto corrente').closest('article')!
    fireEvent.click(within(accountRow).getByRole('button', { name: 'Azioni per Conto corrente' }))
    fireEvent.click(within(accountRow).getByRole('menuitem', { name: 'Elimina conto' }))
    fireEvent.click(screen.getByLabelText('Riconduci i movimenti a un altro conto'))
    fireEvent.change(screen.getByLabelText('Conto al quale ricondurre i movimenti'), { target: { value: 'simone-bank-2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Elimina conto' }))

    await waitFor(() => expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'simone-bank' }), 'reassign', 'simone-bank-2'))
  })
})
