// Only opaque delivery IDs and receipt times are persisted.
const notices = new Map([
  ['reimbursement', 'Hai un rimborso da confermare.'],
  ['change', 'Hai una rettifica da verificare.'],
  ['reimbursement_owed', 'Hai un rimborso da confermare.'],
  ['change_owed', 'Hai una rettifica da verificare.'],
  ['purchase', 'Hai un acquisto da confermare e catalogare.'],
  ['loan', 'Hai un prestito da confermare.'],
  ['loan_repayment', 'Hai una restituzione da confermare.'],
  ['recurring', 'Hai un movimento ricorrente in scadenza.'],
  ['invitation', 'Hai ricevuto un invito. Controlla la tua email.'],
  ['admission', 'Hai una richiesta di ingresso in famiglia.'],
  ['test', 'Le notifiche su questo dispositivo funzionano.'],
])
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
let queue = Promise.resolve()
let receipts

async function show(payload) {
  let message
  try { message = JSON.parse(payload) } catch { /* Legacy notifications and tests use plain text. */ }
  const kind = message?.kind ?? payload
  const body = notices.get(kind) ?? 'Hai un aggiornamento in sKey.'
  const icon = '/icon-192.png'
  const eventId = message?.eventId
  if (typeof eventId !== 'string' || !uuid.test(eventId)) {
    return self.registration.showNotification('sKey', { body, icon, data: { test: kind === 'test' } })
  }

  const cache = await self.caches?.open('skey-push-v1').catch(() => null)
  const key = '/push-receipts'
  if (!receipts) {
    const saved = await cache?.match(key).then(response => response?.json()).catch(() => null)
    receipts = new Map(saved ?? [])
  }
  const now = Date.now()
  for (const [id, time] of receipts) if (now - time > 8 * 86400000) receipts.delete(id)
  if (receipts.has(eventId)) return
  await self.registration.showNotification('sKey', { body, icon, tag: eventId, data: { eventId } })
  receipts.set(eventId, now)
  await cache?.put(key, new Response(JSON.stringify([...receipts]))).catch(() => {})
}

self.addEventListener('push', event => {
  const payload = event.data?.text()
  // Serialize simultaneous retries. Failed displays must remain eligible for retry.
  queue = queue.catch(() => {}).then(() => show(payload))
  event.waitUntil(queue)
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const { eventId, test } = event.notification.data ?? {}
  const url = typeof eventId === 'string' && uuid.test(eventId)
    ? '/?push=' + eventId : test ? '/?page=account' : '/'
  event.waitUntil(self.clients.openWindow(url))
})
