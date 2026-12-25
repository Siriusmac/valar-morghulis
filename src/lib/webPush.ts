import { getSupabase } from './supabase'

export function pushUnavailable() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios && !window.matchMedia?.('(display-mode: standalone)').matches && !(navigator as Navigator & { standalone?: boolean }).standalone)
    return 'In Safari scegli Condividi → Aggiungi alla schermata Home, poi apri sKey dalla sua icona.'
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return 'Per le notifiche serve un browser compatibile con Web Push su HTTPS.'
  if (Notification.permission === 'denied') return 'Le notifiche sono bloccate. Consentile nelle impostazioni del browser o del dispositivo e riapri questa pagina.'
  return ''
}

async function invoke(action: string, subscription?: PushSubscription) {
  const { data, error } = await getSupabase().functions.invoke('web-push', {
    body: { action, subscription: subscription?.toJSON() },
  })
  if (error || !data?.ok) throw new Error('push_unavailable')
  return data as { publicKey: string; enabled: boolean }
}

export async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration('/')
  return registration?.pushManager.getSubscription()
}

export async function preparePush() {
  const current = await currentSubscription()
  const config = await invoke('status', current ?? undefined)
  if (current && !config.enabled) await current.unsubscribe()
  const registration = await navigator.serviceWorker.register('/push-sw.js', { scope: '/' })
  if (!registration.active) await navigator.serviceWorker.ready
  return { ...config, registration, enabled: Boolean(current && config.enabled) }
}

export async function enablePush({ registration, publicKey }: Awaited<ReturnType<typeof preparePush>>) {
  // Start subscribe directly in the click handler, before any network call (Safari).
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey })
  try {
    await invoke('enable', subscription)
  } catch (error) {
    await subscription.unsubscribe().catch(() => false)
    throw error
  }
}

export async function disablePush() {
  const subscription = await currentSubscription()
  if (!subscription) return
  try {
    await invoke('disable', subscription)
  } finally {
    await subscription.unsubscribe()
  }
}

export async function testPush() {
  const subscription = await currentSubscription()
  if (!subscription) throw new Error('subscription_missing')
  await invoke('test', subscription)
}
