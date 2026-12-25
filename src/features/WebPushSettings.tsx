import { Bell } from 'lucide-react'
import { useEffect, useState } from 'react'
import { disablePush, enablePush, preparePush, pushUnavailable, testPush } from '../lib/webPush'

export function WebPushSettings() {
  const [config, setConfig] = useState<Awaited<ReturnType<typeof preparePush>>>()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const unavailable = pushUnavailable()
  useEffect(() => {
    if (unavailable) return
    let active = true
    preparePush().then(value => {
      if (active) setConfig(value)
    }).catch(() => {
      if (active) setNotice('Servizio notifiche non disponibile. Riprova più tardi.')
    })
    return () => { active = false }
  }, [attempt, unavailable])

  async function run(action: 'enable' | 'disable' | 'test') {
    if (!config || busy) return
    setBusy(true)
    setNotice('')
    try {
      if (action === 'test') {
        await testPush()
        setNotice('Prova inviata. Se non compare, controlla le impostazioni del dispositivo.')
      } else {
        if (action === 'enable') await enablePush(config)
        else await disablePush()
        setConfig({ ...config, enabled: action === 'enable' })
      }
    } catch {
      setConfig(undefined)
      setNotice('Operazione non riuscita. Controlla la connessione e i permessi.')
    } finally { setBusy(false) }
  }

  return <section className="settings-card">
    <div className="settings-card__heading"><span><Bell /></span><div>
      <h2>Notifiche su questo dispositivo</h2>
      <p>Ricevi avvisi per rimborsi, acquisti per altri, prestiti, ricorrenze e inviti anche con sKey chiusa.</p>
    </div></div>
    <div className="settings-form">
      <p className="settings-card__note">Gli avvisi non mostrano nomi, importi o descrizioni. Uscendo dall’account li disattivi su questo browser.</p>
      <p aria-live="polite">{unavailable || notice || (config ? (config.enabled ? 'Notifiche attive' : 'Notifiche disattivate') : 'Verifica in corso…')}</p>
      {!unavailable && (config ? <>
        <button type="button" disabled={busy} className={config.enabled ? 'button button--secondary' : 'button button--primary'} onClick={() => void run(config.enabled ? 'disable' : 'enable')}>{config.enabled ? 'Disattiva notifiche' : 'Attiva notifiche'}</button>
        {config.enabled && <button type="button" disabled={busy} className="button button--ghost" onClick={() => void run('test')}>Invia notifica di prova</button>}
      </> : notice && <button type="button" className="button button--secondary" onClick={() => { setNotice(''); setAttempt(attempt + 1) }}>Riprova</button>)}
    </div>
  </section>
}
