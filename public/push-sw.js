// No fetch handler or financial data cache. Only known events get a destination.
const notices = new Map([
  ['reimbursement', ['Hai un rimborso da confermare.', 'reimbursements']],
  ['change', ['Hai una rettifica da verificare.', 'reimbursements']],
  ['reimbursement_owed', ['Hai un rimborso da confermare.', 'reimbursements&section=owed']],
  ['change_owed', ['Hai una rettifica da verificare.', 'reimbursements&section=owed']],
  ['purchase', ['Hai un acquisto da confermare e catalogare.', 'reimbursements&section=owed']],
  ['loan', ['Hai un prestito da confermare.', 'reimbursements&section=owed']],
  ['loan_repayment', ['Hai una restituzione da confermare.', 'reimbursements']],
  ['recurring', ['Hai un movimento ricorrente in scadenza.', 'scheduled']],
  ['invitation', ['Hai ricevuto un invito. Controlla la tua email.', 'dashboard']],
  ['admission', ['Hai una richiesta di ingresso in famiglia.', 'account']],
  ['test', ['Le notifiche su questo dispositivo funzionano.', 'account']],
])

self.addEventListener('push', event => {
  const kind = event.data?.text()
  const [body, page] = notices.get(kind) || ['Hai un aggiornamento in sKey.', 'dashboard']
  event.waitUntil(self.registration.showNotification('sKey', {
    body, icon: '/icon-192.png', data: { page },
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const page = event.notification.data?.page
  const destination = [...notices.values()].some(entry => entry[1] === page) ? page : 'dashboard'
  event.waitUntil(self.clients.openWindow('/?page=' + destination))
})
