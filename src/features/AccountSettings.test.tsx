// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountSettings } from './AccountSettings'
import type { FamilySession } from './CloudAccess'
import { defaultData } from '../lib/seed'

const simone = { id: 'simone', name: 'Simone', email: 'simone@example.com', initials: 'S' }
const anna = { id: 'anna', name: 'Anna', email: 'anna@example.com', initials: 'A' }

afterEach(() => { cleanup(); vi.restoreAllMocks() })

function familySession(overrides: Partial<FamilySession> = {}): FamilySession {
  return {
    familyId: 'family-one',
    familyName: 'Famiglia Uno',
    role: 'admin',
    personalMode: false,
    families: [
      { id: 'family-one', name: 'Famiglia Uno', role: 'admin' },
      { id: 'family-two', name: 'Famiglia Due', role: 'member' },
    ],
    user: simone,
    members: [simone, anna],
    invitations: [],
    sharedAccounts: [],
    reimbursementAccountReferences: [],
    switchFamily: vi.fn().mockResolvedValue(undefined),
    createFamily: vi.fn().mockResolvedValue(undefined),
    renameFamily: vi.fn().mockResolvedValue(undefined),
    inviteMember: vi.fn().mockResolvedValue(undefined),
    withdrawInvitation: vi.fn().mockResolvedValue(undefined),
    deleteInvitation: vi.fn().mockResolvedValue(undefined),
    removeMember: vi.fn().mockResolvedValue(undefined),
    deleteFamily: vi.fn().mockResolvedValue(undefined),
    updateProfileName: vi.fn().mockResolvedValue(undefined),
    updateEmail: vi.fn().mockResolvedValue(undefined),
    updatePassword: vi.fn().mockResolvedValue(undefined),
    exportAccountData: vi.fn().mockResolvedValue({ exportedAt: '2026-07-27T10:00:00.000Z', profile: simone, personalData: null, families: [] }),
    deleteAccount: vi.fn().mockResolvedValue(undefined),
    loadAppData: vi.fn().mockResolvedValue(null),
    saveAppData: vi.fn().mockResolvedValue(undefined),
    createSharedAccount: vi.fn().mockResolvedValue(undefined),
    updateSharedAccount: vi.fn().mockResolvedValue(undefined),
    deleteSharedAccount: vi.fn().mockResolvedValue(undefined),
    setReimbursementAccountFamilies: vi.fn().mockResolvedValue(undefined),
    respondToReimbursement: vi.fn().mockResolvedValue(undefined),
    createLoan: vi.fn().mockResolvedValue(undefined),
    respondToLoan: vi.fn().mockResolvedValue(undefined),
    createLoanRepayment: vi.fn().mockResolvedValue(undefined),
    respondToLoanRepayment: vi.fn().mockResolvedValue(undefined),
    requestReimbursementChange: vi.fn().mockResolvedValue(undefined),
    respondToReimbursementChange: vi.fn().mockResolvedValue(undefined),
    withdrawReimbursementChange: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('AccountSettings', () => {
  it('raggruppa la scelta della famiglia con la gestione e la creazione', () => {
    const { container } = render(<AccountSettings user={simone} cloud={familySession()} />)
    const column = container.querySelectorAll('.settings-column')[1]
    const switcher = screen.getByRole('heading', { name: 'Le tue famiglie' }).closest('.settings-card')
    expect(switcher?.parentElement).toBe(column)
    expect(switcher?.previousElementSibling).toBeTruthy()
    expect(switcher?.nextElementSibling?.textContent).toContain('Crea un’altra famiglia')
  })

  it('requires administrator confirmation before approving admission', async () => {
    const reviewFamilyAdmission = vi.fn().mockResolvedValue(undefined)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const cloud = familySession({ reviewFamilyAdmission, invitations: [{
      id: 'request', email: 'friend@example.com', status: 'awaiting_admin',
      createdAt: '2026-09-07', expiresAt: '2026-09-14',
    }] })
    render(<AccountSettings user={simone} cloud={cloud} />)
    expect(screen.getByText('Accettato · attende la tua approvazione')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Approva ingresso' }))
    expect(reviewFamilyAdmission).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Approva ingresso' }))
    await waitFor(() => expect(reviewFamilyAdmission).toHaveBeenCalledWith('request', true))
  })

  it('lets the administrator refuse a requested admission', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const reviewFamilyAdmission = vi.fn().mockResolvedValue(undefined)
    const cloud = familySession({ reviewFamilyAdmission, invitations: [{
      id: 'request', email: 'friend@example.com', status: 'awaiting_admin',
      createdAt: '2026-09-07', expiresAt: '2026-09-14',
    }] })
    render(<AccountSettings user={simone} cloud={cloud} />)
    fireEvent.click(screen.getByRole('button', { name: 'Rifiuta ingresso' }))
    await waitFor(() => expect(reviewFamilyAdmission).toHaveBeenCalledWith('request', false))
  })

  it('updates the user first name and last name', async () => {
    const cloud = familySession()
    render(<AccountSettings user={simone} cloud={cloud} />)

    fireEvent.change(screen.getByLabelText('Cognome'), { target: { value: 'Miotto' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva dati personali' }))

    await waitFor(() => expect(cloud.updateProfileName).toHaveBeenCalledWith('Simone', 'Miotto'))
    expect(screen.getByRole('status').textContent).toContain('Nome e cognome aggiornati.')
  })

  it('saves the default account for new movements', () => {
    const onDefaultMovementAccountChange = vi.fn()
    render(<AccountSettings
      user={simone}
      cloud={familySession()}
      data={structuredClone(defaultData)}
      defaultMovementAccountId="simone-bank"
      onDefaultMovementAccountChange={onDefaultMovementAccountChange}
    />)

    fireEvent.change(screen.getByLabelText('Conto per i nuovi movimenti'), { target: { value: 'simone-card' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salva conto predefinito' }))

    expect(onDefaultMovementAccountChange).toHaveBeenCalledWith('simone-card')
  })

  it('shows family administration only to an admin and switches family', async () => {
    const cloud = familySession()
    render(<AccountSettings user={simone} cloud={cloud} />)

    expect(screen.getByText('Amministra Famiglia Uno')).toBeTruthy()
    expect(screen.getByLabelText('2 membri')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Elimina questa famiglia/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Famiglia Due/ }))

    await waitFor(() => expect(cloud.switchFamily).toHaveBeenCalledWith('family-two'))
  })

  it('revokes a member while preserving movements only after explicit confirmation', async () => {
    const removeMember = vi.fn().mockResolvedValue(undefined)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const cloud = familySession({ removeMember, members: [{ ...simone, role: 'admin' }, { ...anna, role: 'member' }] })
    render(<AccountSettings user={simone} cloud={cloud} />)

    fireEvent.click(screen.getByRole('button', { name: /Rimuovi/ }))
    expect(screen.getByRole('heading', { name: 'Rimuovi Anna' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Mantieni nello storico/ }))
    expect(removeMember).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: /Mantieni nello storico/ }))
    await waitFor(() => expect(removeMember).toHaveBeenCalledWith('anna', true))
  })

  it('offers destructive removal with recalculation and never shows it for the current admin', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const removeMember = vi.fn().mockResolvedValue(undefined)
    const cloud = familySession({ removeMember, members: [{ ...simone, role: 'admin' }, { ...anna, role: 'member' }] })
    render(<AccountSettings user={simone} cloud={cloud} />)

    expect(screen.getAllByRole('button', { name: /Rimuovi/ })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /Rimuovi/ }))
    fireEvent.click(screen.getByRole('button', { name: /Elimina e ricalcola/ }))
    await waitFor(() => expect(removeMember).toHaveBeenCalledWith('anna', false))
  })

  it('keeps administration actions hidden for a regular member', () => {
    const cloud = familySession({ role: 'member' })
    render(<AccountSettings user={simone} cloud={cloud} />)

    expect(screen.queryByRole('heading', { name: 'Amministra Famiglia Uno' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Elimina questa famiglia/ })).toBeNull()
    expect(screen.getByText('Solo un amministratore di questa famiglia può cambiarne il nome o invitare nuovi membri.')).toBeTruthy()
  })

  it('mostra la console globale soltanto quando il backend autorizza l’utente', () => {
    const cloud = familySession({
      platformAdminUsers: [
        { id: 'simone', name: 'Simone Miotto', email: 'simone@example.com', createdAt: '2026-01-01T10:00:00Z', emailConfirmedAt: '2026-01-01T10:05:00Z', lastActivityAt: new Date().toISOString(), familyCount: 2 },
        { id: 'anna', name: 'Anna', email: 'anna@example.com', createdAt: '2026-02-01T10:00:00Z', familyCount: 1 },
      ],
    })
    render(<AccountSettings user={simone} cloud={cloud} />)

    expect(screen.getByRole('heading', { name: 'Console utenti' })).toBeTruthy()
    expect(screen.getByText('Attivi 30 giorni').parentElement?.textContent).toContain('1')
    expect(screen.getByText('Email da confermare')).toBeTruthy()
    expect(screen.getByText(/Nessun movimento o dato contabile è visibile qui/)).toBeTruthy()
  })

  it('switches to the personal workspace', async () => {
    const cloud = familySession()
    render(<AccountSettings user={simone} cloud={cloud} />)
    fireEvent.click(screen.getByRole('button', { name: /Solo personale/ }))
    await waitFor(() => expect(cloud.switchFamily).toHaveBeenCalledWith('personal'))
  })

  it('shows personal accounting without family administration', () => {
    const cloud = familySession({ familyId: 'personal', familyName: 'Contabilità personale', personalMode: true, members: [simone] })
    render(<AccountSettings user={simone} cloud={cloud} />)
    expect(screen.getByRole('heading', { name: 'Contabilità personale' })).toBeTruthy()
    expect(screen.queryByText('Amministra Famiglia Uno')).toBeNull()
    expect(screen.queryByRole('button', { name: /Elimina questa famiglia/ })).toBeNull()
  })

  it('resends, withdraws pending invitations and removes declined ones', async () => {
    const cloud = familySession({
      invitations: [
        { id: 'pending', email: 'inattesa@example.com', status: 'pending', createdAt: '2026-07-27T10:00:00Z', expiresAt: '2026-08-03T10:00:00Z' },
        { id: 'declined', email: 'rifiutata@example.com', status: 'declined', createdAt: '2026-07-27T10:00:00Z', expiresAt: '2026-08-03T10:00:00Z' },
      ],
    })
    render(<AccountSettings user={simone} cloud={cloud} />)

    fireEvent.click(screen.getByRole('button', { name: /Reinvia invito/ }))
    await waitFor(() => expect(cloud.inviteMember).toHaveBeenCalledWith('inattesa@example.com'))

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: /Ritira invito/ }))
    await waitFor(() => expect(cloud.withdrawInvitation).toHaveBeenCalledWith('pending'))

    fireEvent.click(screen.getByRole('button', { name: /Elimina dall’elenco/ }))
    await waitFor(() => expect(cloud.deleteInvitation).toHaveBeenCalledWith('declined'))
  })
})
