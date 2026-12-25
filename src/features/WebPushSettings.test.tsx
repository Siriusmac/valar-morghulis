// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { WebPushSettings } from './WebPushSettings'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('../lib/supabase', () => ({ getSupabase: () => ({ functions: { invoke } }) }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  invoke.mockReset()
})

function install(permission = 'default') {
  const sub = { toJSON: () => ({ endpoint: 'https://example.test/1' }), unsubscribe: vi.fn().mockResolvedValue(true) }
  const subscribe = vi.fn().mockResolvedValue(sub)
  const getSubscription = vi.fn().mockResolvedValueOnce(null).mockResolvedValue(sub)
  const registration = { active: true, pushManager: { subscribe, getSubscription } }
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('Notification', { permission })
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('navigator', { userAgent: 'test', serviceWorker: {
    getRegistration: async () => registration, register: async () => registration,
  } })
  invoke.mockResolvedValue({ data: { ok: true, enabled: false, publicKey: 'key' } })
  return { sub, subscribe }
}

it('only subscribes after a click and supports remote testing and disabling', async () => {
  const { sub, subscribe } = install()
  render(<WebPushSettings />)
  const enable = await screen.findByText('Attiva notifiche')
  expect(subscribe).not.toHaveBeenCalled()
  fireEvent.click(enable)
  expect(subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: 'key' })
  fireEvent.click(await screen.findByText('Invia notifica di prova'))
  await screen.findByText(/Prova inviata/)
  fireEvent.click(screen.getByText('Disattiva notifiche'))
  await screen.findByText('Notifiche disattivate')
  expect(invoke.mock.calls.map(call => call[1].body.action)).toEqual(['status','enable','test','disable'])
  expect(sub.unsubscribe).toHaveBeenCalledOnce()
})

it('removes a subscription that cannot be registered on the server', async () => {
  const { sub } = install()
  render(<WebPushSettings />)
  const enable = await screen.findByText('Attiva notifiche')
  invoke.mockResolvedValueOnce({ error: new Error() })
  fireEvent.click(enable)
  await screen.findByText('Riprova')
  expect(sub.unsubscribe).toHaveBeenCalledOnce()
})

it('explains blocked notifications without asking again', () => {
  install('denied')
  render(<WebPushSettings />)
  expect(screen.getByText(/notifiche sono bloccate/)).toBeTruthy()
  expect(invoke).not.toHaveBeenCalled()
})

it('explains installation for iPhone outside standalone mode', () => {
  vi.stubGlobal('navigator', { userAgent: 'iPhone' })
  render(<WebPushSettings />)
  expect(screen.getByText(/Aggiungi alla schermata Home/)).toBeTruthy()
  expect(invoke).not.toHaveBeenCalled()
})
