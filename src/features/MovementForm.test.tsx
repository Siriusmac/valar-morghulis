// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MovementForm } from './MovementForm'
import { defaultData, users } from '../lib/seed'
import { accountBalance } from '../lib/calculations'
import { repeatMovementDraft, saveMovementData } from '../lib/movements'
import { todayISO } from '../lib/format'
import { materializeDuePayments } from '../lib/scheduled'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const chooseExpense = () => fireEvent.click(screen.getByRole('button', { name: 'Spesa' }))

describe('MovementForm', () => {
  it('opens a repeated expense as an editable new movement and saves only after confirmation', () => {
    const data = structuredClone(defaultData)
    const source = { ...data.movements[0], comments: 'Commento da ripetere', tagId: 'casa-2026', date: '2020-01-01' }
    const onSave = vi.fn()
    render(<MovementForm data={data} user={users[0]} prefill={repeatMovementDraft(source)} onSave={onSave} onCancel={vi.fn()} onDelete={vi.fn()} />)
    expect((screen.getByLabelText('Importo') as HTMLInputElement).value).toBe('30')
    expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe(todayISO())
    expect((screen.getByLabelText('Descrizione') as HTMLInputElement).value).toBe(source.description)
    expect((screen.getByLabelText('Commenti') as HTMLInputElement).value).toBe(source.comments)
    expect(screen.queryByRole('button', { name: 'Elimina movimento' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Salva modifiche' })).toBeNull()
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '35' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))
    expect(onSave).toHaveBeenCalledOnce()
    const saved = onSave.mock.calls[0][0]
    expect(saved).toMatchObject({ amount: 35, accountId: source.accountId, categoryId: source.categoryId, beneficiaryId: source.beneficiaryId, tagId: 'casa-2026', comments: source.comments, date: todayISO() })
    expect(saved.id).not.toBe(source.id)
    const updated = saveMovementData(data, saved, onSave.mock.calls[0][1])
    expect(updated.movements).toHaveLength(data.movements.length + 1)
    expect(updated.movements.find((item) => item.id === source.id)).toEqual(data.movements[0])
  })

  it('cancels a repeated income without saving and keeps its sender prefilled', () => {
    const source = defaultData.movements.find((item) => item.type === 'income')!
    const onSave = vi.fn(), onCancel = vi.fn()
    render(<MovementForm data={defaultData} user={users[0]} prefill={repeatMovementDraft(source)} onSave={onSave} onCancel={onCancel} />)
    expect((screen.getByLabelText('Mittente') as HTMLInputElement).value).toBe('Datore di lavoro')
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('offers the four simplified choices only for a new movement', () => {
    const onSelectTransfer = vi.fn()
    const data = structuredClone(defaultData)
    const contacts = [{ id: users[1].id, name: users[1].name, email: users[1].email, initials: users[1].initials, source: 'family' as const }]
    const { unmount } = render(<MovementForm data={data} user={users[0]} contacts={contacts} onSave={vi.fn()} onCancel={vi.fn()} onSelectTransfer={onSelectTransfer} />)

    expect(screen.queryByLabelText('Importo')).toBeNull()
    expect(screen.getByRole('button', { name: 'Spesa' }).classList.contains('movement-type__expense')).toBe(true)
    expect(screen.getByRole('button', { name: 'Entrata' }).classList.contains('movement-type__income')).toBe(true)
    expect(screen.getByRole('button', { name: 'Giro fondi' }).classList.contains('movement-type__transfer')).toBe(true)
    expect(screen.getByRole('button', { name: 'Paga alla romana' }).classList.contains('movement-type__roman')).toBe(true)
    expect(screen.getByText('Dividi in parti uguali una spesa occasionale tra più persone.')).toBeTruthy()
    chooseExpense()
    expect(screen.getByLabelText('Importo')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Paga alla romana' })).toBeNull()

    const existing = data.movements[0]
    unmount()
    const transfer = render(<MovementForm data={data} user={users[0]} onSave={vi.fn()} onCancel={vi.fn()} onSelectTransfer={onSelectTransfer} />)
    fireEvent.click(screen.getByRole('button', { name: 'Giro fondi' }))
    expect(onSelectTransfer).toHaveBeenCalledOnce()
    transfer.unmount()
    render(<MovementForm data={data} user={users[0]} initial={existing} onSave={vi.fn()} onCancel={vi.fn()} onSelectTransfer={onSelectTransfer} />)
    expect(screen.queryByRole('button', { name: 'Giro fondi' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Paga alla romana' })).toBeNull()
  })

  it('preselects the saved default account for a new movement', () => {
    const data = structuredClone(defaultData)
    render(<MovementForm data={data} user={users[0]} defaultAccountId="simone-card" onSave={vi.fn()} onCancel={vi.fn()} />)

    chooseExpense()

    expect((screen.getByLabelText('Conto di addebito') as HTMLSelectElement).value).toBe('simone-card')
  })

  it('registra una spesa mista con la quota pagata dal conto Wellfare', () => {
    const data = structuredClone(defaultData)
    data.accounts.push({ id: 'simone-welfare', name: 'Buoni pasto', institution: 'Azienda', type: 'welfare', scope: 'personal', ownerId: users[0].id, openingBalance: 100 })
    const onSave = vi.fn()
    render(<MovementForm data={data} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '30' } })
    fireEvent.click(screen.getByLabelText(/Utilizza Wellfare/))
    expect((screen.getByText('Conto Wellfare', { selector: 'label' }).querySelector('select') as HTMLSelectElement).value).toBe('simone-welfare')
    fireEvent.change(screen.getByLabelText('Importo Wellfare'), { target: { value: '10' } })
    expect(screen.getByText(/Il residuo di € 20,00/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    expect(onSave.mock.calls[0][0]).toMatchObject({ amount: 30, accountId: 'simone-bank', welfareAccountId: 'simone-welfare', welfareAmount: 10 })
  })

  it('permette di completare un conto Wellfare con un altro conto', () => {
    const data = structuredClone(defaultData)
    data.accounts.push({ id: 'simone-welfare', name: 'Buoni pasto', institution: 'Azienda', type: 'welfare', scope: 'personal', ownerId: users[0].id, openingBalance: 100 })
    const onSave = vi.fn()
    render(<MovementForm data={data} user={users[0]} defaultAccountId="simone-welfare" onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '30' } })
    fireEvent.click(screen.getByLabelText(/Completa con altri fondi/))
    fireEvent.change(screen.getByText('Altro conto', { selector: 'label' }).querySelector('select')!, { target: { value: 'simone-bank' } })
    fireEvent.change(screen.getByLabelText('Importo con altri fondi'), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    expect(onSave.mock.calls[0][0]).toMatchObject({ amount: 30, accountId: 'simone-bank', welfareAccountId: 'simone-welfare', welfareAmount: 18, welfarePrimary: true })
    expect(screen.queryByRole('button', { name: /Pagamento a rate/ })).toBeNull()
  })

  it('permette di completare un pagamento PayPal con un altro conto personale', () => {
    const data = structuredClone(defaultData)
    const onSave = vi.fn()
    render(<MovementForm data={data} user={users[0]} defaultAccountId="simone-paypal" onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '100' } })
    fireEvent.click(screen.getByLabelText(/Utilizza conto collegato/))
    const linkedAccount = screen.getByText('Conto collegato', { selector: 'label' }).querySelector('select') as HTMLSelectElement
    expect([...linkedAccount.options].map((option) => option.value)).not.toContain('simone-paypal')
    fireEvent.change(linkedAccount, { target: { value: 'simone-card' } })
    fireEvent.change(screen.getByLabelText('Importo dal conto collegato'), { target: { value: '40' } })
    expect(screen.getByText(/Il residuo di € 60,00 sarà addebitato a PayPal/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    expect(onSave.mock.calls[0][0]).toMatchObject({ amount: 100, accountId: 'simone-paypal', welfareAccountId: 'simone-card', welfareAmount: 40 })
    expect(onSave.mock.calls[0][0].welfarePrimary).toBeUndefined()
    expect(screen.queryByRole('button', { name: /Pagamento a rate/ })).toBeNull()
  })

  it('separa le commissioni bancarie dal costo del bene', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} defaultAccountId="simone-bank" onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '100' } })
    fireEvent.click(screen.getByLabelText(/Commissioni bancarie/))
    fireEvent.change(screen.getByLabelText('Importo commissioni bancarie'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    expect(onSave.mock.calls[0][0]).toMatchObject({ amount: 100, bankFeeAmount: 1, bankingOperationType: 'bank_transfer' })
    expect(onSave.mock.calls[0][1].categories).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Commissioni Intesa Sanpaolo' })]))
  })

  it('richiede l’istituto mancante e lo usa per classificare le commissioni', async () => {
    const data = structuredClone(defaultData)
    const account = data.accounts.find((item) => item.id === 'simone-bank')!
    account.institution = ''
    const onSave = vi.fn()
    const onRequireBankInstitution = vi.fn().mockResolvedValue({ ...account, institution: 'Unicredit' })
    render(<MovementForm data={data} user={users[0]} defaultAccountId="simone-bank" onRequireBankInstitution={onRequireBankInstitution} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '100' } })
    fireEvent.click(screen.getByLabelText(/Commissioni bancarie/))
    fireEvent.change(screen.getByLabelText('Importo commissioni bancarie'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    await waitFor(() => expect(onRequireBankInstitution).toHaveBeenCalledWith(account))
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    expect(onSave.mock.calls[0][1].categories).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Commissioni Unicredit' })]))
  })

  it('nasconde il pagamento a rate con Contanti o con una quota Wellfare', () => {
    const data = structuredClone(defaultData)
    data.accounts.push({ id: 'simone-welfare', name: 'Buoni pasto', institution: 'Azienda', type: 'welfare', scope: 'personal', ownerId: users[0].id, openingBalance: 100 })
    render(<MovementForm data={data} user={users[0]} defaultAccountId="simone-cash" onSave={vi.fn()} onCancel={vi.fn()} />)
    chooseExpense()

    expect(screen.queryByRole('button', { name: /Pagamento a rate/ })).toBeNull()
    fireEvent.change(screen.getByLabelText('Conto di addebito'), { target: { value: 'simone-bank' } })
    expect(screen.getByRole('button', { name: /Pagamento a rate/ })).toBeTruthy()
    fireEvent.click(screen.getByLabelText(/Utilizza Wellfare/))
    expect(screen.queryByRole('button', { name: /Pagamento a rate/ })).toBeNull()
  })

  it('asks how a movement before the opening balance date affects the account', () => {
    const data = structuredClone(defaultData)
    data.accounts = data.accounts.map((account) => account.id === 'simone-bank'
      ? { ...account, openingBalanceDate: '2026-07-20' }
      : account)

    render(
      <MovementForm
        data={data}
        user={users[0]}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-07-10' } })

    expect(screen.getByText('Questo movimento è precedente al saldo iniziale del conto')).toBeTruthy()
    expect((screen.getByLabelText(/Solo statistiche/) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText(/Includi nel saldo/) as HTMLInputElement).checked).toBe(false)
  })

  it('creates and selects a new beneficiary from the movement form', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Nuovo negozio' } })
    expect(screen.getByRole('option', { name: 'Aggiungi “Nuovo negozio”' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '25' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    expect(onSave).toHaveBeenCalledOnce()
    const [movement, additions] = onSave.mock.calls[0]
    expect(additions.beneficiary.name).toBe('Nuovo negozio')
    expect(movement.beneficiaryId).toBe(additions.beneficiary.id)
  })

  it('filters categories while typing and offers to create a missing one', () => {
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} onSave={vi.fn()} onCancel={vi.fn()} />)
    chooseExpense()

    const input = screen.getByLabelText('Categoria') as HTMLInputElement
    expect(input.value).toBe('')
    expect(input.placeholder).toBe('Inserisci categoria')

    fireEvent.change(input, { target: { value: 'Alim' } })
    expect(screen.getByRole('option', { name: 'Alimentari' })).toBeTruthy()

    fireEvent.change(input, { target: { value: 'Categoria speciale' } })
    expect(screen.getByRole('option', { name: 'Aggiungi “Categoria speciale”' })).toBeTruthy()
  })

  it('uses the same searchable menu for tags and creates a missing tag', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Tag'), { target: { value: 'Cena amici' } })
    expect(screen.getByRole('option', { name: 'Aggiungi “Cena amici”' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '25' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    const [movement, additions] = onSave.mock.calls[0]
    expect(additions.tag.name).toBe('Cena amici')
    expect(movement.tagId).toBe(additions.tag.id)
    expect(movement.tagIds).toEqual([additions.tag.id])
  })

  it('saves up to three tags on the movement', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '25' } })
    fireEvent.change(screen.getByLabelText('Tag'), { target: { value: 'Vacanza a Parigi' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi tag' }))
    fireEvent.change(screen.getByLabelText('Tag 2'), { target: { value: 'Casa 2026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi tag' }))
    fireEvent.change(screen.getByLabelText('Tag 3'), { target: { value: 'Cena amici' } })
    expect(screen.queryByRole('button', { name: 'Aggiungi tag' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    const [movement, additions] = onSave.mock.calls[0]
    expect(movement.tagIds).toEqual(['vacanza-parigi', 'casa-2026', additions.tags[0].id])
    expect(movement.tagId).toBe('vacanza-parigi')
    const saved = saveMovementData(structuredClone(defaultData), movement, additions)
    expect(saved.tags.filter((tag) => tag.id === additions.tags[0].id)).toHaveLength(1)
  })

  it('saves three independent tags on each category of a multiple purchase', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Tipo di acquisto'), { target: { value: 'multiple' } })
    fireEvent.change(screen.getByLabelText('Importo parziale 1'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Categoria parziale 1'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Tag parziale 1'), { target: { value: 'Vacanza a Parigi' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi tag' }))
    fireEvent.change(screen.getByLabelText('Tag parziale 1 · 2'), { target: { value: 'Casa 2026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi tag' }))
    fireEvent.change(screen.getByLabelText('Tag parziale 1 · 3'), { target: { value: 'Scontrino' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    const [movement, additions] = onSave.mock.calls[0]
    expect(movement.splits[0].tagIds).toEqual(['vacanza-parigi', 'casa-2026', additions.tags[0].id])
    expect(movement.splits[0].tagId).toBe('vacanza-parigi')
  })

  it('hides the beneficiary for an income and creates a selectable sender', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Entrata' }))

    expect(screen.queryByLabelText('Beneficiario')).toBeNull()
    expect(screen.getByLabelText('Mittente')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Stipendio' } })
    fireEvent.change(screen.getByLabelText('Mittente'), { target: { value: 'Cliente prova' } })
    expect(screen.getByRole('option', { name: 'Aggiungi “Cliente prova”' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '1200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    expect(onSave).toHaveBeenCalledOnce()
    const [movement, additions] = onSave.mock.calls[0]
    expect(movement.beneficiaryId).toBe('beneficiary-user-simone')
    expect(movement.senderId).toBe(additions.sender.id)
    expect(additions.sender.name).toBe('Cliente prova')
    expect(additions.beneficiary).toMatchObject({
      id: 'beneficiary-user-simone',
      name: 'Simone',
      scope: 'personal',
      ownerId: 'simone',
    })
  })

  it('can add a sender while editing a historical income without one', () => {
    const onSave = vi.fn()
    const historicalIncome = {
      ...defaultData.movements.find((movement) => movement.id === 'seed-4')!,
      senderId: undefined,
    }
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} initial={historicalIncome} onSave={onSave} onCancel={vi.fn()} />)

    expect((screen.getByLabelText('Mittente') as HTMLInputElement).value).toBe('')
    fireEvent.change(screen.getByLabelText('Mittente'), { target: { value: 'Datore di lavoro' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))

    expect(onSave).toHaveBeenCalledOnce()
    expect(onSave.mock.calls[0][0]).toMatchObject({
      id: historicalIncome.id,
      senderId: 'datore-lavoro',
    })
  })

  it('keeps new movements private in the personal-only workspace', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} personalOnly onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()
    expect(screen.getByText('In questa vista i movimenti restano privati e non partecipano a saldi familiari.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))
    expect(onSave.mock.calls[0][0].shared).toBe(false)
  })

  it('preserves installment metadata when an existing movement is edited', () => {
    const onSave = vi.fn()
    const initial = defaultData.movements.find((movement) => movement.id === 'seed-installment-1')!
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} initial={initial} onSave={onSave} onCancel={vi.fn()} />)

    expect((screen.getByLabelText('Importo totale') as HTMLInputElement).value).toBe('120')
    expect(screen.queryByRole('button', { name: 'Entrata' })).toBeNull()
    expect((screen.getByLabelText('Data rata 2') as HTMLInputElement).value).toBe('2026-08-12')
    fireEvent.change(screen.getByLabelText('Descrizione'), { target: { value: 'Accessori aggiornati' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))

    const [movement] = onSave.mock.calls[0]
    expect(movement.installmentPlanId).toBe('seed-plan')
    expect(movement.installmentNumber).toBe(1)
    expect(movement.installmentCount).toBe(3)
    expect(movement.description).toBe('Accessori aggiornati · rata 1/3')
  })

  it.each([6, 12])('creates and reopens a %i-installment plan with exact cents and monthly dates', (count) => {
    const data = structuredClone(defaultData)
    const onSave = vi.fn()
    const view = render(<MovementForm data={data} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '90,01' } })
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2028-01-31' } })
    fireEvent.click(screen.getByRole('button', { name: /Pagamento a rate/ }))
    fireEvent.change(screen.getByLabelText('Numero di rate'), { target: { value: String(count) } })
    expect(screen.getByLabelText(`Data rata ${count}`)).toBeTruthy()
    expect((screen.getByLabelText('Data rata 2') as HTMLInputElement).value).toBe('2028-02-29')
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))
    expect(onSave).toHaveBeenCalledOnce()
    const [movement, additions] = onSave.mock.calls[0]
    expect(movement.installmentCount).toBe(count)
    expect(additions.scheduledPayments).toHaveLength(count - 1)
    const cents = [movement, ...additions.scheduledPayments].map((item) => Math.round(item.amount * 100))
    expect(cents.reduce((sum, value) => sum + value, 0)).toBe(9001)
    expect(Math.max(...cents) - Math.min(...cents)).toBeLessThanOrEqual(1)
    expect(additions.scheduledPayments.at(-1)).toMatchObject({ installmentNumber: count, installmentCount: count, dueDate: count === 6 ? '2028-06-30' : '2028-12-31', accountId: movement.accountId })
    const saved = saveMovementData(data, movement, additions)
    view.unmount()
    render(<MovementForm data={saved} user={users[0]} initial={movement} onSave={vi.fn()} onCancel={vi.fn()} />)
    expect((screen.getByLabelText('Numero di rate') as HTMLSelectElement).value).toBe(String(count))
    expect(Number((screen.getByLabelText('Importo totale') as HTMLInputElement).value)).toBeCloseTo(90.01, 2)
    expect(screen.getByLabelText(`Data rata ${count}`)).toBeTruthy()
  })

  it('shows future installments while creating a plan and saves custom dates', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '90' } })
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.click(screen.getByRole('button', { name: /Pagamento a rate/ }))

    expect(screen.getByText('Rata 2 di 3')).toBeTruthy()
    expect(screen.getByText('Rata 3 di 3')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Data rata 2'), { target: { value: '2026-10-05' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    expect(onSave.mock.calls[0][1].scheduledPayments[0].dueDate).toBe('2026-10-05')
    expect(onSave.mock.calls[0][1].scheduledPayments.map((payment: { amount: number }) => payment.amount)).toEqual([30, 30])
  })

  it('modifica il totale del piano rateale, non soltanto la prima rata', () => {
    const onSave = vi.fn()
    const data = structuredClone(defaultData)
    const initial = { ...data.movements.find((movement) => movement.id === 'seed-installment-1')!, shared: true, sharedSettlementAmount: 120 }
    data.movements = data.movements.map((movement) => movement.id === initial.id ? initial : movement)
    data.scheduledPayments = data.scheduledPayments.map((payment) => ({ ...payment, shared: true }))
    render(<MovementForm data={data} user={users[0]} initial={initial} onSave={onSave} onCancel={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Importo totale'), { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))

    expect(onSave.mock.calls[0][0]).toMatchObject({ amount: 16.66, sharedSettlementAmount: 50 })
    expect(onSave.mock.calls[0][1].scheduledPayments.map((payment: { amount: number }) => payment.amount)).toEqual([16.66, 16.68])
  })

  it('non conta due volte una rata già materializzata', () => {
    const onSave = vi.fn()
    const data = structuredClone(defaultData)
    const initial = { ...data.movements.find((movement) => movement.id === 'seed-installment-1')!, shared: true, sharedSettlementAmount: 120 }
    const paid = { ...data.scheduledPayments[0], shared: true, status: 'paid' as const, paidMovementId: 'installment-paid' }
    data.movements = [
      ...data.movements.map((movement) => movement.id === initial.id ? initial : movement),
      { ...initial, id: 'installment-paid', amount: 40, installmentNumber: 2, sharedSettlementAmount: 0, createdAt: '2026-08-18T08:00:00.000Z' },
    ]
    data.scheduledPayments = [paid, { ...data.scheduledPayments[1], shared: true }]
    render(<MovementForm data={data} user={users[0]} initial={initial} onSave={onSave} onCancel={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))
    expect(onSave.mock.calls[0][0].sharedSettlementAmount).toBe(120)
  })

  it('non conta un duplicato importato della prima rata con ID diverso', () => {
    const onSave = vi.fn()
    const data = structuredClone(defaultData)
    const initial = { ...data.movements.find((movement) => movement.id === 'seed-installment-1')!, shared: true, sharedSettlementAmount: 120 }
    data.movements = [
      ...data.movements.map((movement) => movement.id === initial.id ? initial : movement),
      { ...initial, id: 'duplicato-importato' },
    ]
    data.scheduledPayments = data.scheduledPayments.map((payment) => ({ ...payment, shared: true }))
    render(<MovementForm data={data} user={users[0]} initial={initial} onSave={onSave} onCancel={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))

    expect(onSave.mock.calls[0][0].sharedSettlementAmount).toBe(120)
  })

  it('mantiene le rate antecedenti al saldo iniziale fuori dal saldo del conto', () => {
    let savedData = structuredClone(defaultData)
    savedData.movements = []
    savedData.scheduledPayments = []
    savedData.accounts = savedData.accounts.map((account) => account.id === 'simone-bank'
      ? { ...account, openingBalanceDate: '2026-10-20' }
      : account)
    const openingBalance = savedData.accounts.find((account) => account.id === 'simone-bank')!.openingBalance
    const onSave = vi.fn((movement, additions) => {
      savedData = saveMovementData(savedData, movement, additions)
    })
    render(<MovementForm data={savedData} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-07-10' } })
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '90' } })
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.click(screen.getByRole('button', { name: /Pagamento a rate/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    expect(savedData.scheduledPayments.map((payment) => payment.affectsAccountBalance)).toEqual([false, false])
    savedData = materializeDuePayments(savedData, '2026-09-10')
    expect(accountBalance(savedData, 'simone-bank')).toBe(openingBalance)
  })

  it('preserva il totale della prima rata quando cambia un campo non economico', () => {
    const onSave = vi.fn()
    const data = structuredClone(defaultData)
    const initial = { ...data.movements.find((movement) => movement.id === 'seed-installment-1')!, shared: true, sharedSettlementAmount: 120 }
    data.movements = data.movements.map((movement) => movement.id === initial.id ? initial : movement)
    data.scheduledPayments = data.scheduledPayments.map((payment) => ({ ...payment, shared: true }))
    render(<MovementForm data={data} user={users[0]} initial={initial} onSave={onSave} onCancel={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Descrizione'), { target: { value: 'Descrizione aggiornata' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))
    expect(onSave.mock.calls[0][0].sharedSettlementAmount).toBe(120)
  })

  it('keeps the original identity and submits the edited movement values', () => {
    const onSave = vi.fn()
    const initial = defaultData.movements.find((movement) => movement.id === 'seed-1')!
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} initial={initial} onSave={onSave} onCancel={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '42,50' } })
    fireEvent.change(screen.getByLabelText('Descrizione'), { target: { value: 'Spesa corretta' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))

    expect(onSave).toHaveBeenCalledOnce()
    const [movement] = onSave.mock.calls[0]
    expect(movement).toMatchObject({
      id: initial.id,
      createdAt: initial.createdAt,
      amount: 42.5,
      description: 'Spesa corretta',
    })
  })

  it('can make an existing personal movement shared', () => {
    const onSave = vi.fn()
    const initial = defaultData.movements.find((movement) => movement.id === 'seed-5')!
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} initial={initial} onSave={onSave} onCancel={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Condivisione del movimento'), { target: { value: 'family' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))

    expect(onSave.mock.calls[0][0].shared).toBe(true)
  })

  it('can make an existing shared movement personal', () => {
    const onSave = vi.fn()
    const initial = defaultData.movements.find((movement) => movement.id === 'seed-1')!
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} initial={initial} onSave={onSave} onCancel={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Condivisione del movimento'), { target: { value: 'personal' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))

    expect(onSave.mock.calls[0][0].shared).toBe(false)
  })

  it('deletes an existing movement from the edit form after confirmation', () => {
    const onDelete = vi.fn()
    const onSave = vi.fn()
    const initial = defaultData.movements.find((movement) => movement.id === 'seed-1')!
    vi.stubGlobal('confirm', vi.fn(() => true))
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} initial={initial} onSave={onSave} onDelete={onDelete} onCancel={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Elimina movimento' }))

    expect(onDelete).toHaveBeenCalledWith(initial.id)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('adds category partials with an independent shared setting', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Tipo di acquisto'), { target: { value: 'multiple' } })
    fireEvent.change(screen.getByLabelText('Importo parziale 1'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Categoria parziale 1'), { target: { value: 'Accessori casa' } })
    fireEvent.change(screen.getByLabelText('Tipo di spesa parziale 1'), { target: { value: 'shared' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    expect(onSave).toHaveBeenCalledOnce()
    const [movement] = onSave.mock.calls[0]
    expect(movement).toMatchObject({
      amount: 100,
      categoryId: 'alimentari',
      splits: [{ amount: 30, categoryId: 'accessori-casa', shared: true }],
    })
  })

  it('separates purchase type from expense type and only shows the family for shared expenses', () => {
    render(<MovementForm
      data={structuredClone(defaultData)}
      user={users[0]}
      familyName="Famiglia Miotto"
      onSave={vi.fn()}
      onCancel={vi.fn()}
    />)
    chooseExpense()

    expect((screen.getByLabelText('Tipo di acquisto') as HTMLSelectElement).value).toBe('single')
    const expenseType = screen.getByLabelText('Tipo di spesa') as HTMLSelectElement
    expect(expenseType.value).toBe('shared')
    const family = screen.getByLabelText('Spesa condivisa con') as HTMLSelectElement
    expect(family.textContent).toContain('Famiglia Miotto')
    expect(family.textContent).not.toContain('personale')

    fireEvent.change(expenseType, { target: { value: 'personal' } })

    expect(screen.queryByLabelText('Spesa condivisa con')).toBeNull()
  })

  it('creates a missing split category and reuses the common beneficiary', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '60' } })
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Tipo di acquisto'), { target: { value: 'multiple' } })
    fireEvent.change(screen.getByLabelText('Importo parziale 1'), { target: { value: '20' } })
    fireEvent.change(screen.getByLabelText('Categoria parziale 1'), { target: { value: 'Prodotti animali' } })
    expect(screen.getByRole('option', { name: 'Aggiungi “Prodotti animali”' })).toBeTruthy()
    expect(screen.queryByLabelText('Beneficiario parziale 1')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    const [movement, additions] = onSave.mock.calls[0]
    expect(additions.categories[0].name).toBe('Prodotti animali')
    expect(movement.splits[0]).toMatchObject({
      categoryId: additions.categories[0].id,
      beneficiaryId: movement.beneficiaryId,
    })
  })

  it('keeps category splits when an expense is paid in installments', () => {
    const onSave = vi.fn()
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} onSave={onSave} onCancel={vi.fn()} />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Tipo di acquisto'), { target: { value: 'multiple' } })
    fireEvent.change(screen.getByLabelText('Importo parziale 1'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Categoria parziale 1'), { target: { value: 'Accessori casa' } })
    fireEvent.change(screen.getByLabelText('Tipo di spesa parziale 1'), { target: { value: 'shared' } })
    fireEvent.click(screen.getByRole('button', { name: /Pagamento a rate/ }))

    expect(screen.getByLabelText('Importo parziale 1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    const [movement, additions] = onSave.mock.calls[0]
    expect(movement.amount).toBe(33.33)
    expect(movement.splits[0]).toMatchObject({ categoryId: 'accessori-casa', amount: 10 })
    expect(additions.scheduledPayments.map((payment: { splits?: Array<{ amount: number }> }) => payment.splits?.[0].amount)).toEqual([10, 10])
    expect(movement.sharedSettlementAmount).toBe(100)
  })

  it('keeps split partials editable on an existing movement', () => {
    const onSave = vi.fn()
    const initial = {
      ...defaultData.movements.find((movement) => movement.id === 'seed-1')!,
      splits: [{ id: 'split-existing', amount: 10, categoryId: 'accessori-casa', shared: false }],
    }
    render(<MovementForm data={structuredClone(defaultData)} user={users[0]} initial={initial} onSave={onSave} onCancel={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Importo parziale 1'), { target: { value: '12,50' } })
    fireEvent.change(screen.getByLabelText('Tipo di spesa parziale 1'), { target: { value: 'shared' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }))

    const [movement] = onSave.mock.calls[0]
    expect(movement.id).toBe(initial.id)
    expect(movement.splits).toEqual([
      expect.objectContaining({ id: 'split-existing', amount: 12.5, categoryId: 'accessori-casa', shared: true }),
    ])
  })

  it('reconstructs total split amounts and preserves commissioned rows while editing a plan', () => {
    const data = structuredClone(defaultData)
    const initial = data.movements.find((movement) => movement.id === 'seed-installment-1')!
    initial.splits = [{ id: 'commissioned-split', amount: 10, categoryId: 'accessori-casa', beneficiaryId: 'amazon', shared: false, commissionedPurchaseId: 'purchase-existing', excludeFromReports: true }]
    data.scheduledPayments = data.scheduledPayments.map((payment) => ({
      ...payment,
      splits: [{ ...initial.splits![0], amount: 10 }],
    }))

    render(<MovementForm data={data} user={users[0]} initial={initial} onSave={vi.fn()} onCancel={vi.fn()} />)

    expect((screen.getByLabelText('Importo parziale 1') as HTMLInputElement).value).toBe('30')
    expect(screen.getByLabelText('Acquisto per conto di').textContent).toBe('Amazon')
    expect(screen.queryByLabelText('Condivisione del movimento')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Entrata' })).toBeNull()
  })

  it('creates a mixed purchase with a commissioned partial and keeps the total for installments', async () => {
    const onSave = vi.fn()
    const onCommissionedPurchase = vi.fn().mockResolvedValue(undefined)
    render(<MovementForm
      data={structuredClone(defaultData)}
      user={users[0]}
      contacts={[{ id: users[1].id, name: users[1].name, email: users[1].email, initials: users[1].initials, source: 'family' }]}
      onCommissionedPurchase={onCommissionedPurchase}
      onSave={onSave}
      onCancel={vi.fn()}
    />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Lidl' } })
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentari' } })
    fireEvent.click(screen.getByRole('button', { name: /Pagamento a rate/ }))
    fireEvent.change(screen.getByLabelText('Tipo di acquisto'), { target: { value: 'multiple' } })
    fireEvent.change(screen.getByLabelText('Importo parziale 1'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Tipo di spesa parziale 1'), { target: { value: 'commissioned' } })
    fireEvent.change(screen.getByLabelText('Descrizione parziale 1'), { target: { value: 'Spesa mista' } })
    fireEvent.change(screen.getByLabelText('Commenti parziale 1'), { target: { value: 'Quota per Anna' } })
    fireEvent.change(screen.getByLabelText('Committente'), { target: { value: users[1].id } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    expect(onCommissionedPurchase).toHaveBeenCalledWith(expect.objectContaining({
      recipientId: users[1].id,
      amount: 30,
      description: 'Spesa mista',
    }))
    const [movement, additions] = onSave.mock.calls[0]
    expect(movement.amount).toBe(33.33)
    expect(movement.splits[0]).toMatchObject({
      commissionedPurchaseId: expect.any(String),
      description: 'Spesa mista',
      comments: 'Quota per Anna',
      excludeFromReports: true,
      shared: false,
    })
    expect(additions.scheduledPayments).toHaveLength(2)
    expect([movement, ...additions.scheduledPayments].reduce((sum, item) => sum + item.amount, 0)).toBe(100)
  })

  it('uses a single purchase as a reimbursement toward an eligible family member', async () => {
    const onSave = vi.fn()
    const onCommissionedPurchase = vi.fn().mockResolvedValue(undefined)
    render(<MovementForm
      data={structuredClone(defaultData)}
      user={users[0]}
      members={users}
      contacts={[{ id: users[1].id, name: users[1].name, email: users[1].email, initials: users[1].initials, source: 'family' }]}
      onCommissionedPurchase={onCommissionedPurchase}
      onSave={onSave}
      onCancel={vi.fn()}
    />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '20' } })
    fireEvent.change(screen.getByLabelText('Descrizione'), { target: { value: 'Scarpe per Anna' } })
    fireEvent.change(screen.getByLabelText('Tipo di spesa'), { target: { value: 'reimbursement' } })
    expect((screen.getByLabelText('Rimborso a') as HTMLSelectElement).value).toBe(users[1].id)
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    expect(onCommissionedPurchase).toHaveBeenCalledWith(expect.objectContaining({
      recipientId: users[1].id,
      amount: 20,
      reimbursementId: expect.any(String),
      accountId: 'simone-bank',
    }))
    expect(onSave.mock.calls[0][0]).toMatchObject({
      amount: 20,
      shared: false,
      excludeFromReports: true,
      commissionedPurchaseId: expect.any(String),
    })
  })

  it('splits an occasional expense equally and can compensate a family debt', async () => {
    const onSave = vi.fn()
    const onCommissionedPurchase = vi.fn().mockResolvedValue(undefined)
    const friend = { id: 'friend-luca', name: 'Luca', email: 'luca@example.test', initials: 'LU', source: 'friend' as const }
    render(<MovementForm
      data={structuredClone(defaultData)}
      user={users[0]}
      members={users}
      contacts={[
        { id: users[1].id, name: users[1].name, email: users[1].email, initials: users[1].initials, source: 'family' },
        friend,
      ]}
      onCommissionedPurchase={onCommissionedPurchase}
      onSave={onSave}
      onCancel={vi.fn()}
    />)
    fireEvent.click(screen.getByRole('button', { name: 'Paga alla romana' }))
    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Beneficiario'), { target: { value: 'Trattoria' } })
    fireEvent.change(screen.getByLabelText('Descrizione'), { target: { value: 'Cena insieme' } })
    fireEvent.change(screen.getByLabelText('Categoria della tua quota'), { target: { value: 'Alimentari' } })
    fireEvent.change(screen.getByLabelText('Aggiungi contatto'), { target: { value: users[1].id } })
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi' }))
    expect(screen.getAllByText('€ 15,00', { selector: 'strong' }).length).toBeGreaterThan(0)
    fireEvent.change(screen.getByLabelText('Aggiungi contatto'), { target: { value: friend.id } })
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi' }))
    fireEvent.click(screen.getByLabelText(`Scala dal debito per ${users[1].name}`))

    expect(screen.getAllByText('€ 10,00', { selector: 'strong' }).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    expect(onCommissionedPurchase).toHaveBeenCalledTimes(2)
    expect(onCommissionedPurchase).toHaveBeenCalledWith(expect.objectContaining({
      recipientId: users[1].id,
      amount: 10,
      reimbursementId: expect.any(String),
    }))
    expect(onCommissionedPurchase).toHaveBeenCalledWith(expect.objectContaining({
      recipientId: friend.id,
      amount: 10,
      reimbursementId: undefined,
    }))
    expect(onSave.mock.calls[0][0]).toMatchObject({
      amount: 30,
      accountId: 'simone-bank',
      shared: false,
      splits: [
        expect.objectContaining({ amount: 10, excludeFromReports: true }),
        expect.objectContaining({ amount: 10, excludeFromReports: true }),
      ],
    })
  })

  it('offers reimbursement through purchase on every row of a multiple purchase', async () => {
    const onSave = vi.fn()
    const onCommissionedPurchase = vi.fn().mockResolvedValue(undefined)
    render(<MovementForm
      data={structuredClone(defaultData)}
      user={users[0]}
      members={users}
      onCommissionedPurchase={onCommissionedPurchase}
      onSave={onSave}
      onCancel={vi.fn()}
    />)
    chooseExpense()

    fireEvent.change(screen.getByLabelText('Importo'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Tipo di acquisto'), { target: { value: 'multiple' } })
    fireEvent.change(screen.getByLabelText('Importo parziale 1'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Tipo di spesa parziale 1'), { target: { value: 'reimbursement' } })
    fireEvent.change(screen.getByLabelText('Descrizione parziale 1'), { target: { value: 'Acquisto in compensazione' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva movimento' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    expect(onCommissionedPurchase).toHaveBeenCalledWith(expect.objectContaining({
      recipientId: users[1].id,
      amount: 30,
      reimbursementId: expect.any(String),
      splitId: expect.any(String),
    }))
    expect(onSave.mock.calls[0][0].splits[0]).toMatchObject({
      amount: 30,
      shared: false,
      excludeFromReports: true,
      commissionedPurchaseId: expect.any(String),
    })
  })
})
