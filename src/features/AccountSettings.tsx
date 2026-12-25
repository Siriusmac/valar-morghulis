import { WebPushSettings } from './WebPushSettings'
import {
  AlertTriangle, Check, ChevronRight, Download, KeyRound, Landmark, Mail, Plus, RefreshCw, ShieldCheck,
  Smartphone, Trash2, UserRound, UserRoundCog, UsersRound,
} from 'lucide-react'
import { defaults, MobileNavigation } from '../components/mobileNavigation'
import { useContext, useState } from 'react'
import { SecurityMethods } from './SecurityMethods'
import { PERSONAL_WORKSPACE_ID, type FamilyMember, type FamilySession } from './CloudAccess'
import type { PlatformAdminUserOverview } from './CloudAccess'
import { downloadAccountExport, type ExportFormat } from '../lib/exportData'
import type { AppData, User } from '../types'

interface Props {
  user: User
  cloud?: FamilySession
  onDownloadRecovery?: () => void
  data?: AppData
  personalOnly?: boolean
  defaultMovementAccountId?: string
  onDefaultMovementAccountChange?: (accountId: string) => void
}

export function AccountSettings({ user, cloud, data, onDownloadRecovery, personalOnly = false, defaultMovementAccountId, onDefaultMovementAccountChange }: Props) {
  if (!cloud) {
    return <div className="page account-settings-page">
      <PageHeading />
      <section className="settings-card">
        <UserRoundCog />
        <div><h2>{user.name}</h2><p>La gestione dell’account è disponibile quando l’app è collegata al servizio cloud.</p></div>
      </section>
      <BarSettings />
        <WebPushSettings />
      {onDownloadRecovery && <RecoveryDownload onDownload={onDownloadRecovery} />}
    </div>
  }

  return <div className="page account-settings-page">
    <PageHeading />
    <section className="settings-profile">
      <span className="avatar avatar--large">{user.initials}</span>
      <div><span className="eyebrow">Profilo personale</span><h2>{user.name}</h2><p>{user.email}</p></div>
    </section>
    {cloud.platformAdminUsers ? <PlatformAdministration users={cloud.platformAdminUsers} /> : null}
    <div className="settings-layout">
      <div className="settings-column">
        <ProfileSettings user={user} cloud={cloud} />
        {data && onDefaultMovementAccountChange ? <DefaultMovementAccountSettings
          data={data}
          user={user}
          personalOnly={personalOnly}
          defaultMovementAccountId={defaultMovementAccountId}
          onSave={onDefaultMovementAccountChange}
        /> : null}
        <BarSettings />
        <WebPushSettings />
        <SecuritySettings cloud={cloud} />
      </div>
      <div className="settings-column settings-column--family">
        {cloud.personalMode ? <PersonalWorkspaceCard /> : cloud.role === 'admin' ? <FamilyAdministration cloud={cloud} /> : <MemberFamilyCard cloud={cloud} />}
        <FamilySwitcher cloud={cloud} />
        <CreateFamily cloud={cloud} />
        {onDownloadRecovery && <RecoveryDownload onDownload={onDownloadRecovery} />}
        <AccountDeletion cloud={cloud} />
      </div>
      <SecurityMethods api={cloud.security} />
    </div>
  </div>
}

function PlatformAdministration({ users }: { users: PlatformAdminUserOverview[] }) {
  const [now] = useState(() => Date.now())
  const activeWithin = (days: number) => users.filter((user) => user.lastActivityAt && now - new Date(user.lastActivityAt).getTime() <= days * 86_400_000).length
  const inactive = users.filter((user) => !user.lastActivityAt || now - new Date(user.lastActivityAt).getTime() > 120 * 86_400_000).length
  const confirmed = users.filter((user) => user.emailConfirmedAt).length

  return <section className="settings-card platform-admin-console">
    <div className="settings-card__heading"><span><ShieldCheck /></span><div><span className="eyebrow">Solo amministratore della piattaforma</span><h2>Console utenti</h2><p>Dati essenziali per misurare l’utilizzo. Nessun movimento o dato contabile è visibile qui.</p></div></div>
    <div className="platform-admin-metrics" aria-label="Riepilogo utenti">
      <span><small>Iscritti</small><strong>{users.length}</strong></span>
      <span><small>Confermati</small><strong>{confirmed}</strong></span>
      <span><small>Attivi 30 giorni</small><strong>{activeWithin(30)}</strong></span>
      <span><small>Attivi 90 giorni</small><strong>{activeWithin(90)}</strong></span>
      <span><small>Inattivi da 120 giorni</small><strong>{inactive}</strong></span>
    </div>
    <div className="platform-admin-table-wrap">
      <table className="platform-admin-table">
        <thead><tr><th>Utente</th><th>Iscrizione</th><th>Ultima attività</th><th>Famiglie</th><th>Stato</th></tr></thead>
        <tbody>{users.map((user) => {
          const status = platformUserStatus(user, now)
          return <tr key={user.id}>
            <td><strong>{user.name}</strong><small>{user.email}</small></td>
            <td>{formatAdminDate(user.createdAt)}</td>
            <td>{user.lastActivityAt ? formatAdminDate(user.lastActivityAt) : 'Mai rilevata'}</td>
            <td>{user.familyCount}</td>
            <td><span className={`platform-user-status platform-user-status--${status.tone}`}>{status.label}</span></td>
          </tr>
        })}</tbody>
      </table>
    </div>
    <p className="settings-card__note">L’attività viene aggiornata quando l’utente apre l’app con una sessione valida. Il semplice rinnovo tecnico della sessione non conta. Avvisi ed eliminazione restano disattivati.</p>
  </section>
}

function platformUserStatus(user: PlatformAdminUserOverview, now: number) {
  if (!user.emailConfirmedAt) return { label: 'Email da confermare', tone: 'pending' }
  if (!user.lastActivityAt) return { label: 'Mai attivo', tone: 'inactive' }
  const days = Math.max(0, Math.floor((now - new Date(user.lastActivityAt).getTime()) / 86_400_000))
  if (days <= 30) return { label: 'Attivo', tone: 'active' }
  if (days <= 120) return { label: `Ultima attività ${days} giorni fa`, tone: 'quiet' }
  return { label: `Inattivo da ${days} giorni`, tone: 'inactive' }
}

function formatAdminDate(value: string) {
  return new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium' }).format(new Date(value))
}

function DefaultMovementAccountSettings({ data, user, personalOnly, defaultMovementAccountId, onSave }: {
  data: AppData
  user: User
  personalOnly: boolean
  defaultMovementAccountId?: string
  onSave: (accountId: string) => void
}) {
  const accounts = data.accounts.filter((account) => account.scope === 'personal'
    ? account.ownerId === user.id
    : !personalOnly)
  const fallbackAccountId = accounts[0]?.id ?? ''
  const initialAccountId = accounts.some((account) => account.id === defaultMovementAccountId)
    ? defaultMovementAccountId!
    : fallbackAccountId
  const [accountId, setAccountId] = useState(initialAccountId)
  const selectedAccount = accounts.find((account) => account.id === accountId)

  return <section className="settings-card">
    <div className="settings-card__heading"><span><Landmark /></span><div><h2>Conto predefinito</h2><p>Viene preselezionato quando registri un nuovo movimento in questo spazio.</p></div></div>
    {accounts.length === 1 ? <div className="settings-form"><label>Conto per i nuovi movimenti<output>{accounts[0].name} · {accounts[0].institution}</output></label><p className="settings-card__note">È l’unico conto disponibile e viene usato automaticamente.</p></div> : accounts.length > 1 ? <form className="settings-form" onSubmit={(event) => { event.preventDefault(); onSave(accountId) }}>
      <label>Conto per i nuovi movimenti<select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
        {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.institution}</option>)}
      </select></label>
      <p className="settings-card__note">{selectedAccount?.scope === 'family' ? 'Conto condiviso della famiglia attiva.' : 'Conto personale, visibile solo a te.'}</p>
      <button className="button button--secondary" disabled={!accountId || accountId === defaultMovementAccountId}><Landmark /> Salva conto predefinito</button>
    </form> : <p className="settings-card__note">Crea prima un conto per poterlo usare come predefinito.</p>}
  </section>
}

function ProfileSettings({ user, cloud }: { user: User; cloud: FamilySession }) {
  const initial = splitUserName(user.name)
  const [firstName, setFirstName] = useState(user.firstName ?? initial.firstName)
  const [lastName, setLastName] = useState(user.lastName ?? initial.lastName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const currentFullName = user.name.trim().replace(/\s+/g, ' ')
  const nextFullName = `${firstName.trim()} ${lastName.trim()}`.trim().replace(/\s+/g, ' ')

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('')
    try {
      await cloud.updateProfileName(firstName, lastName)
      setMessage('Nome e cognome aggiornati.')
    } catch (reason) { setError(errorText(reason)) }
    finally { setBusy(false) }
  }

  return <section className="settings-card">
    <div className="settings-card__heading"><span><UserRoundCog /></span><div><h2>Dati personali</h2><p>Il nome è visibile ai membri delle tue famiglie.</p></div></div>
    <form className="settings-form settings-form--profile" onSubmit={save}>
      <label>Nome<input value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" maxLength={60} required /></label>
      <label>Cognome<input value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" maxLength={60} required /></label>
      <button className="button button--secondary" disabled={busy || !firstName.trim() || !lastName.trim() || nextFullName === currentFullName}><UserRoundCog /> Salva dati personali</button>
    </form>
    {error ? <p className="form-message form-message--error" role="alert">{error}</p> : null}
    {message ? <p className="form-message form-message--success" role="status">{message}</p> : null}
  </section>
}

function PageHeading() {
  return <div className="page-heading">
    <div><h1>Account e famiglie</h1><p>Gestisci accesso, dati personali e spazi familiari.</p></div>
  </div>
}

function FamilySwitcher({ cloud }: { cloud: FamilySession }) {
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  const select = async (familyId: string) => {
    if (familyId === cloud.familyId) return
    setBusyId(familyId); setError('')
    try { await cloud.switchFamily(familyId) } catch (reason) { setError(errorText(reason)) }
    finally { setBusyId('') }
  }

  return <section className="settings-card">
    <div className="settings-card__heading"><span><UsersRound /></span><div><h2>Le tue famiglie</h2><p>Scegli lo spazio sul quale vuoi lavorare.</p></div></div>
    <div className="family-switcher">
      <button type="button" className={cloud.personalMode ? 'family-choice family-choice--active' : 'family-choice'} onClick={() => void select(PERSONAL_WORKSPACE_ID)} disabled={Boolean(busyId)}>
        <span><strong>Solo personale</strong><small>Movimenti privati</small></span>
        {cloud.personalMode ? <Check /> : <ChevronRight className={busyId === PERSONAL_WORKSPACE_ID ? 'spin' : ''} />}
      </button>
      {cloud.families.map((family) => <button
        type="button"
        key={family.id}
        className={family.id === cloud.familyId ? 'family-choice family-choice--active' : 'family-choice'}
        onClick={() => void select(family.id)}
        disabled={Boolean(busyId)}
      >
        <span><strong>{family.name}</strong><small>{family.role === 'admin' ? 'Amministratore' : 'Membro'}</small></span>
        {family.id === cloud.familyId ? <Check /> : <ChevronRight className={busyId === family.id ? 'spin' : ''} />}
      </button>)}
    </div>
    {error ? <p className="form-message form-message--error" role="alert">{error}</p> : null}
  </section>
}

function SecuritySettings({ cloud }: { cloud: FamilySession }) {
  const [email, setEmail] = useState(cloud.user.email)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState<'email' | 'password' | ''>('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const changeEmail = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy('email'); setError(''); setMessage('')
    try {
      await cloud.updateEmail(email)
      setMessage('Controlla entrambe le caselle email per confermare il nuovo indirizzo.')
    } catch (reason) { setError(errorText(reason)) }
    finally { setBusy('') }
  }

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setMessage('')
    if (password !== confirmation) { setError('Le password non coincidono.'); return }
    setBusy('password')
    try {
      await cloud.updatePassword(password)
      setPassword(''); setConfirmation(''); setMessage('Password aggiornata.')
    } catch (reason) { setError(errorText(reason)) }
    finally { setBusy('') }
  }

  return <section className="settings-card">
    <div className="settings-card__heading"><span><ShieldCheck /></span><div><h2>Accesso e sicurezza</h2><p>Aggiorna le credenziali del tuo account.</p></div></div>
    <form className="settings-form" onSubmit={changeEmail}>
      <label>Nuova email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label>
      <button className="button button--secondary" disabled={Boolean(busy) || email.trim().toLowerCase() === cloud.user.email.toLowerCase()}><Mail /> Cambia email</button>
    </form>
    <form className="settings-form settings-form--password" onSubmit={changePassword}>
      <label>Nuova password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required /></label>
      <label>Conferma password<input type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" minLength={8} required /></label>
      <button className="button button--secondary" disabled={Boolean(busy)}><KeyRound /> Aggiorna password</button>
    </form>
    {error ? <p className="form-message form-message--error" role="alert">{error}</p> : null}
    {message ? <p className="form-message form-message--success" role="status">{message}</p> : null}
  </section>
}

function PersonalWorkspaceCard() {
  return <section className="settings-card">
    <div className="settings-card__heading"><span><UserRound /></span><div><h2>Contabilità personale</h2><p>Questo spazio è visibile soltanto a te.</p></div></div>
    <p className="settings-card__note">Puoi creare una famiglia qui sotto oppure accettare un invito senza perdere conti e movimenti personali.</p>
  </section>
}

function FamilyAdministration({ cloud }: { cloud: FamilySession }) {
  const [name, setName] = useState(cloud.familyName)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState<'name' | 'invite' | ''>('')
  const [invitationBusy, setInvitationBusy] = useState('')
  const [memberBusy, setMemberBusy] = useState('')
  const [memberRemoval, setMemberRemoval] = useState<FamilyMember | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const rename = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy('name'); setError(''); setMessage('')
    try { await cloud.renameFamily(name); setMessage('Nome della famiglia aggiornato.') }
    catch (reason) { setError(errorText(reason)) }
    finally { setBusy('') }
  }

  const invite = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy('invite'); setError(''); setMessage('')
    try {
      await cloud.inviteMember(email)
      setMessage(`Invito inviato a ${email.trim().toLowerCase()}.`); setEmail('')
    } catch (reason) { setError(errorText(reason)) }
    finally { setBusy('') }
  }
  const resend = async (invitationId: string, invitationEmail: string) => {
    setInvitationBusy(invitationId); setError(''); setMessage('')
    try {
      await cloud.inviteMember(invitationEmail)
      setMessage(`Invito reinviato a ${invitationEmail}.`)
    } catch (reason) { setError(errorText(reason)) }
    finally { setInvitationBusy('') }
  }
  const removeInvitation = async (invitationId: string, invitationEmail: string) => {
    setInvitationBusy(invitationId); setError(''); setMessage('')
    try {
      await cloud.deleteInvitation(invitationId)
      setMessage(`Invito rifiutato rimosso per ${invitationEmail}.`)
    } catch (reason) { setError(errorText(reason)) }
    finally { setInvitationBusy('') }
  }
  const withdrawInvitation = async (invitationId: string, invitationEmail: string) => {
    if (!confirm(`Ritirare l’invito inviato a ${invitationEmail}? Il link ricevuto non potrà più essere utilizzato.`)) return
    setInvitationBusy(invitationId); setError(''); setMessage('')
    try {
      await cloud.withdrawInvitation(invitationId)
      setMessage(`Invito ritirato per ${invitationEmail}.`)
    } catch (reason) { setError(errorText(reason)) }
    finally { setInvitationBusy('') }
  }
  const reviewAdmission = async (invitationId: string, invitationEmail: string, approve: boolean) => {
    if (!cloud.reviewFamilyAdmission || !confirm(approve
      ? `Consentire a ${invitationEmail} di entrare in ${cloud.familyName} e vedere i dati condivisi? Non è un semplice contatto della cerchia.`
      : `Rifiutare l’ingresso di ${invitationEmail} nella famiglia?`)) return
    setInvitationBusy(invitationId); setError(''); setMessage('')
    try {
      await cloud.reviewFamilyAdmission(invitationId, approve)
      setMessage(approve ? 'Ingresso in famiglia approvato.' : 'Ingresso in famiglia rifiutato.')
    } catch (reason) { setError(errorText(reason)) }
    finally { setInvitationBusy('') }
  }
  const removeMember = async (preserveHistory: boolean) => {
    if (!memberRemoval) return
    const member = memberRemoval
    const confirmed = confirm(preserveHistory
      ? `Revocare l’accesso di ${member.name}? I suoi movimenti e le quote storiche resteranno visibili, ma non potrà più accedere alla famiglia né partecipare alle nuove operazioni.`
      : `Eliminare ${member.name} dalla famiglia e cancellare i suoi movimenti familiari? Le quote dei membri rimasti verranno ricalcolate come se non fosse mai entrato. Questa scelta non può essere annullata.`)
    if (!confirmed) return
    setMemberBusy(member.id); setError(''); setMessage('')
    try {
      await cloud.removeMember(member.id, preserveHistory)
      setMemberRemoval(null)
      setMessage(`Accesso di ${member.name} revocato.`)
    } catch (reason) { setError(errorText(reason)) }
    finally { setMemberBusy('') }
  }

  return <section className="settings-card">
    <div className="settings-card__heading"><span><UsersRound /></span><div><h2>Amministra {cloud.familyName}</h2><p>Il tuo ruolo in questa famiglia è amministratore.</p></div></div>
    <div className="family-member-list" aria-label={`${cloud.members.length} membri`}>
      {cloud.members.map((member) => <span key={member.id}><i className="avatar">{member.initials}</i><span><strong>{member.name}</strong><small>{member.email}{member.role === 'admin' ? ' · Amministratore' : ''}</small></span>{member.id !== cloud.user.id && member.role !== 'admin' ? <button type="button" className="button button--ghost button--small button--danger family-member-list__remove" disabled={Boolean(memberBusy)} onClick={() => setMemberRemoval(member)}><Trash2 /> Rimuovi</button> : null}</span>)}
    </div>
    {memberRemoval ? <div className="member-removal-panel" role="dialog" aria-modal="true" aria-labelledby="member-removal-title">
      <div><span className="eyebrow">Revoca accesso</span><h3 id="member-removal-title">Rimuovi {memberRemoval.name}</h3><p>L’account personale non verrà eliminato. Scegli come trattare la contabilità familiare già registrata.</p></div>
      <button type="button" className="member-removal-choice" disabled={Boolean(memberBusy)} onClick={() => void removeMember(true)}><strong>Mantieni nello storico</strong><small>Conserva movimenti e quote passate. Il membro non partecipa alle nuove operazioni.</small></button>
      <button type="button" className="member-removal-choice member-removal-choice--danger" disabled={Boolean(memberBusy)} onClick={() => void removeMember(false)}><strong>Elimina e ricalcola</strong><small>Cancella i suoi dati familiari e ridivide le quote fra i membri rimasti.</small></button>
      <button type="button" className="button button--ghost" disabled={Boolean(memberBusy)} onClick={() => setMemberRemoval(null)}>Annulla</button>
    </div> : null}
    <form className="settings-form" onSubmit={rename}>
      <label>Nome della famiglia<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} required /></label>
      <button className="button button--secondary" disabled={Boolean(busy) || name.trim() === cloud.familyName}>Salva nome</button>
    </form>
    <form className="settings-form" onSubmit={invite}>
      <label>Email del nuovo membro<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nome@email.it" required /></label>
      <button className="button button--primary" disabled={Boolean(busy)}><Mail /> Invia invito</button>
    </form>
    <p className="settings-card__note">Per aggiungere solo un contatto usa “Contatti”, non questo invito familiare. L’ingresso in famiglia richiede l’accettazione dell’invitato e la tua successiva approvazione.</p>
    <div className="family-invitation-list" aria-label={`${cloud.invitations.length} inviti non accettati`}>
      <div className="family-invitation-list__heading"><strong>Inviti inviati</strong><small>Solo dopo la tua approvazione l’invitato diventa un membro.</small></div>
      {cloud.invitations.length ? cloud.invitations.map((invitation) => <div className={`family-invitation family-invitation--${invitation.status}`} key={invitation.id}>
        <span><strong>{invitation.email}</strong><small>{invitation.status === 'awaiting_admin' ? 'Accettato · attende la tua approvazione' : invitation.status === 'declined' ? 'Invito rifiutato' : invitation.status === 'expired' ? 'Invito scaduto' : `In attesa · scade il ${formatInvitationDate(invitation.expiresAt)}`}</small></span>
        {invitation.status === 'awaiting_admin'
          ? <span className="family-invitation__actions"><button type="button" className="button button--primary button--small" disabled={Boolean(invitationBusy) || !cloud.reviewFamilyAdmission} onClick={() => void reviewAdmission(invitation.id, invitation.email, true)}>Approva ingresso</button><button type="button" className="button button--ghost button--small button--danger" disabled={Boolean(invitationBusy) || !cloud.reviewFamilyAdmission} onClick={() => void reviewAdmission(invitation.id, invitation.email, false)}>Rifiuta ingresso</button></span>
          : invitation.status === 'declined'
          ? <button type="button" className="button button--ghost button--small" disabled={Boolean(invitationBusy)} onClick={() => void removeInvitation(invitation.id, invitation.email)}><Trash2 /> Elimina dall’elenco</button>
          : <span className="family-invitation__actions"><button type="button" className="button button--ghost button--small" disabled={Boolean(invitationBusy)} onClick={() => void resend(invitation.id, invitation.email)}><RefreshCw className={invitationBusy === invitation.id ? 'spin' : ''} /> Reinvia invito</button>{invitation.status === 'pending' ? <button type="button" className="button button--ghost button--small button--danger" disabled={Boolean(invitationBusy)} onClick={() => void withdrawInvitation(invitation.id, invitation.email)}><Trash2 /> Ritira invito</button> : null}</span>}
      </div>) : <p className="settings-card__note">Non ci sono inviti in attesa o rifiutati.</p>}
    </div>
    {error ? <p className="form-message form-message--error" role="alert">{error}</p> : null}
    {message ? <p className="form-message form-message--success" role="status">{message}</p> : null}
    <FamilyDeletion cloud={cloud} />
  </section>
}

function MemberFamilyCard({ cloud }: { cloud: FamilySession }) {
  return <section className="settings-card">
    <div className="settings-card__heading"><span><UsersRound /></span><div><h2>{cloud.familyName}</h2><p>In questa famiglia partecipi come membro.</p></div></div>
    <p className="settings-card__note">Solo un amministratore di questa famiglia può cambiarne il nome o invitare nuovi membri.</p>
  </section>
}

function CreateFamily({ cloud }: { cloud: FamilySession }) {
  const [expanded, setExpanded] = useState(false)
  const [name, setName] = useState('')
  const [withAccount, setWithAccount] = useState(false)
  const [accountName, setAccountName] = useState('Conto famiglia')
  const [institution, setInstitution] = useState('')
  const [openingBalance, setOpeningBalance] = useState('0')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      await cloud.createFamily({
        name,
        withAccount,
        accountName,
        institution,
        openingBalance: Number(openingBalance.replace(',', '.')) || 0,
      })
    } catch (reason) { setError(errorText(reason)); setBusy(false) }
  }

  return <section className="settings-card settings-card--create">
    <button type="button" className="settings-card__heading settings-card__toggle" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
      <span><Plus /></span><div><h2>Crea un’altra famiglia</h2><p>Ne diventerai automaticamente amministratore.</p></div><ChevronRight className={expanded ? 'rotate-90' : ''} />
    </button>
    {expanded ? <form className="settings-create-form" onSubmit={submit}>
      <label>Nome della nuova famiglia<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} required /></label>
      <label className="inline-choice"><input type="checkbox" checked={withAccount} onChange={(event) => setWithAccount(event.target.checked)} /><span><strong>Aggiungi un conto condiviso</strong><small>Facoltativo, potrai crearlo anche in seguito.</small></span></label>
      {withAccount ? <div className="settings-create-account">
        <Landmark />
        <label>Nome conto<input value={accountName} onChange={(event) => setAccountName(event.target.value)} required /></label>
        <label>Banca o descrizione<input value={institution} onChange={(event) => setInstitution(event.target.value)} /></label>
        <label>Saldo iniziale<input value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} inputMode="decimal" /></label>
      </div> : null}
      {error ? <p className="form-message form-message--error" role="alert">{error}</p> : null}
      <button className="button button--primary" disabled={busy}><Plus /> Crea e apri famiglia</button>
    </form> : null}
  </section>
}

function FamilyDeletion({ cloud }: { cloud: FamilySession }) {
  const [expanded, setExpanded] = useState(false)
  const [preserve, setPreserve] = useState(true)
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const remove = async () => {
    if (confirmation !== 'ELIMINA') return
    setBusy(true); setError('')
    try { await cloud.deleteFamily(preserve) }
    catch (reason) { setError(errorText(reason)); setBusy(false) }
  }
  return <div className="danger-settings">
    <button type="button" className="danger-settings__toggle" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
      <Trash2 /><span><strong>Elimina questa famiglia</strong><small>Operazione riservata agli amministratori.</small></span><ChevronRight className={expanded ? 'rotate-90' : ''} />
    </button>
    {expanded ? <div className="danger-settings__body">
      <p>La famiglia, i conti condivisi e gli inviti verranno rimossi per tutti i membri.</p>
      <fieldset><legend>Cosa fare dei movimenti condivisi?</legend>
        <label className="inline-choice"><input type="radio" name="family-data" checked={preserve} onChange={() => setPreserve(true)} /><span><strong>Conservali come personali</strong><small>Ogni membro mantiene i movimenti che aveva registrato personalmente, senza effetto sui saldi dei vecchi conti condivisi.</small></span></label>
        <label className="inline-choice"><input type="radio" name="family-data" checked={!preserve} onChange={() => setPreserve(false)} /><span><strong>Elimina tutti i dati condivisi</strong><small>I dati familiari non potranno essere recuperati.</small></span></label>
      </fieldset>
      <label>Scrivi ELIMINA per confermare<input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" /></label>
      {error ? <p className="form-message form-message--error" role="alert">{error}</p> : null}
      <button type="button" className="button button--danger" disabled={busy || confirmation !== 'ELIMINA'} onClick={() => void remove()}><Trash2 /> Elimina famiglia</button>
    </div> : null}
  </div>
}

function RecoveryDownload({ onDownload }: { onDownload: () => void }) {
  return <section className="settings-card">
    <div className="settings-card__heading">
      <span><Download /></span>
      <div>
        <h2>Copia di recupero</h2>
        <p>Il file JSON contiene i dati di recupero salvati su questo dispositivo. Potrebbe non includere le ultime modifiche. Conservalo in un luogo sicuro.</p>
      </div>
    </div>
    <button type="button" className="button button--secondary" onClick={onDownload}>Scarica copia</button>
  </section>
}

function AccountDeletion({ cloud }: { cloud: FamilySession }) {
  const [expanded, setExpanded] = useState(false)
  const [download, setDownload] = useState(true)
  const [format, setFormat] = useState<ExportFormat>('json')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const remove = async () => {
    if (confirmation !== 'ELIMINA') return
    setBusy(true); setError('')
    try {
      if (download) downloadAccountExport(await cloud.exportAccountData(), format)
      await cloud.deleteAccount()
    } catch (reason) { setError(errorText(reason)); setBusy(false) }
  }
  return <section className="settings-card settings-card--danger">
    <button type="button" className="settings-card__heading settings-card__toggle" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
      <span><AlertTriangle /></span><div><h2>Elimina account</h2><p>Cancella profilo e dati collegati.</p></div><ChevronRight className={expanded ? 'rotate-90' : ''} />
    </button>
    {expanded ? <div className="account-deletion">
      <p>Prima della cancellazione puoi scaricare una copia completa. L’operazione elimina i tuoi dati personali e i record condivisi creati da te.</p>
      <fieldset><legend>Vuoi scaricare i dati?</legend>
        <label className="inline-choice"><input type="radio" name="account-download" checked={download} onChange={() => setDownload(true)} /><span><strong>Sì, scarica prima una copia</strong><small>Il file viene creato sul dispositivo prima della cancellazione.</small></span></label>
        <label className="inline-choice"><input type="radio" name="account-download" checked={!download} onChange={() => setDownload(false)} /><span><strong>No, elimina senza scaricare</strong><small>Non sarà possibile recuperare i dati.</small></span></label>
      </fieldset>
      {download ? <label>Formato del file<select value={format} onChange={(event) => setFormat(event.target.value as ExportFormat)}><option value="json">JSON · completo e consigliato</option><option value="csv">CSV · apribile con Excel</option><option value="xml">XML · per altri software</option></select></label> : null}
      <label>Scrivi ELIMINA per confermare<input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" /></label>
      {error ? <p className="form-message form-message--error" role="alert">{error}</p> : null}
      <button type="button" className="button button--danger" disabled={busy || confirmation !== 'ELIMINA'} onClick={() => void remove()}>{download ? <Download /> : <Trash2 />}{busy ? 'Eliminazione…' : 'Elimina definitivamente l’account'}</button>
    </div> : null}
  </section>
}

function errorText(reason: unknown) {
  return reason instanceof Error ? reason.message : 'Operazione non riuscita. Riprova.'
}

function splitUserName(fullName: string) {
  const [firstName = '', ...lastNameParts] = fullName.trim().split(/\s+/)
  return { firstName, lastName: lastNameParts.join(' ') }
}

function formatInvitationDate(value: string) {
  return new Intl.DateTimeFormat('it-IT').format(new Date(value))
}

function BarSettings() {
  const bar = useContext(MobileNavigation)
  if (!bar) return null
  const { choices, selected, save } = bar
  return <section className="settings-card">
    <div className="settings-card__heading"><span><Smartphone /></span><div>
      <h2>Barra smartphone</h2>
      <p>Scegli le quattro voci da sinistra a destra. Se una voce è già presente, le due posizioni si scambiano.</p>
    </div></div>
    <div className="settings-form bar-settings">
      {selected.map((id, index) => <label key={index}>Posizione {index + 1}
        <select value={id} onChange={event => {
          const choice = choices.find(item => item.id === event.target.value)
          if (choice) save(selected.map((item, position) => position === index ? choice.id : item === choice.id ? id : item))
        }}>
          {choices.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>)}
    </div>
    <p className="settings-card__note">Le preferenze si salvano automaticamente nel tuo profilo.</p>
    <button type="button" className="text-button" onClick={() => save(defaults)}>Ripristina barra predefinita</button>
  </section>
}
