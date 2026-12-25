// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { CloudAccess } from './CloudAccess'

vi.mock('../lib/supabase', () => ({ getSupabase: () => client }))
vi.mock('../lib/authSecurity', () => ({ createAuthSecurityApi: () => ({}), passkeysEnabled: false }))
vi.mock('../lib/userActivity', () => ({ observeUserActivity: () => () => {} }))
vi.mock('./MfaGate', () => ({ MfaGate: ({ children }: { children: ReactNode }) => children }))

const profile = { id: 'user', full_name: 'Utente Test', onboarding_completed: true }
const session = { user: profile }
const eventId = '12345678-0000-4000-8000-012345678900'
let login: (event: string, value: typeof session) => void
let families: string[]
const resolveEvent = vi.fn()
const client = {
  auth: {
    getSession: async () => ({ data: { session: null } }),
    onAuthStateChange(listener: typeof login) {
      login = listener
      return { data: { subscription: { unsubscribe() {} } } }
    },
  },
  rpc: (name: string, params: unknown) => name === 'resolve_web_push'
    ? { maybeSingle: () => resolveEvent(params) } : { data: false },
  from: (table: string) => ({
    select: () => ({
      eq: (column: string) => ({
        single: () => ({ data: profile }),
        eq: () => ({ data: [] }),
        data: column === 'user_id'
          ? families.map(family_id => ({ family_id, role: 'member' }))
          : [{ user_id: profile.id, role: 'member' }],
      }),
      in: () => ({ data: table === 'families'
        ? families.map(id => ({ id, name: id, onboarding_completed: true }))
        : table === 'profiles' ? [profile] : [] }),
    }),
  }),
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  history.replaceState(null, '', '/')
  resolveEvent.mockReset()
})

it.each([
  { label: 'opens B after login', ids: ['A', 'B'], recipient: true, active: 'B', query: '?page=reimbursements&section=owed' },
  { label: 'opens linked purchase in B', kind: 'purchase', ids: ['A', 'B'], recipient: true, active: 'B', query: '?page=reimbursements&section=owed' },
  { label: 'opens expected reimbursement in B', kind: 'reimbursement', ids: ['A', 'B'], recipient: true, active: 'B', query: '?page=reimbursements' },
  { label: 'ignores stale membership', ids: ['A'], recipient: true, active: 'A', query: '' },
  { label: 'ignores another recipient', ids: ['A', 'B'], recipient: false, active: 'A', query: '' },
  { label: 'opens personal recurrence despite saved family', kind: 'recurring', familyId: null, ids: ['A'], recipient: true, active: 'personal', query: '?page=scheduled' },
  { label: 'opens recurrence in verified B', kind: 'recurring', ids: ['A', 'B'], recipient: true, active: 'B', query: '?page=scheduled' },
  { label: 'ignores recurrence after leaving B', kind: 'recurring', ids: ['A'], recipient: true, active: 'A', query: '' },
  { label: 'ignores recurrence for another recipient', kind: 'recurring', familyId: null, ids: ['A'], recipient: false, active: 'A', query: '' },
  { label: 'keeps A for invitation without family', kind: 'invitation', familyId: null, ids: ['A'], recipient: true, active: 'A', query: '?page=dashboard' },
  { label: 'keeps A for purchase without family', kind: 'purchase', familyId: null, ids: ['A'], recipient: true, active: 'A', query: '?page=reimbursements&section=owed' },
])('$label', async ({ ids, recipient, active, query, kind = 'reimbursement_owed', familyId = 'B' }) => {
  families = ids
  localStorage.setItem('skey:active-family:user', 'A')
  history.replaceState(null, '', '/?push=' + eventId + '&page=account')
  resolveEvent.mockResolvedValue({ data: recipient ? { kind, family_id: familyId } : null })
  render(<CloudAccess>{context => <p>Famiglia {context.familyId}</p>}</CloudAccess>)
  await screen.findByRole('heading', { name: 'Bentornato' })
  expect(resolveEvent).not.toHaveBeenCalled()
  await act(async () => login('SIGNED_IN', session))
  await screen.findByText('Famiglia ' + active)
  expect(resolveEvent).toHaveBeenCalledWith({ p_event_id: eventId })
  expect(location.search).toBe(query)
  expect(localStorage.getItem('skey:active-family:user')).toBe(active)
})
