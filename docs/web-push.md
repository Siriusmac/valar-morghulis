# Notifiche Web Push di sKey

Canale separato da APNs nativo. Il browser si iscrive soltanto dopo un clic nelle impostazioni. Sullo schermo bloccato si vede il tipo di avviso. Il server invia il tipo di evento e un UUID opaco di consegna, senza dati contabili, identificativi di persone o token di invito.

## Attivazione in produzione

1. Applicare la migrazione `supabase/migrations/20261225190000_web_push.sql` e poi `20261225211000_web_push_events.sql` rispettando l’ordine delle migrazioni. Prima di aggiornare la funzione controllare che `claim_web_push` restituisca anche `event_id`. Verificare che soltanto il ruolo di servizio possa accedere a dispositivi, consegne e funzione di prenotazione.
2. Generare una coppia VAPID una sola volta con `npx web-push@3.6.7 generate-vapid-keys` in un terminale privato e una chiave casuale dedicata con `openssl rand -hex 32`. Conservare i valori nel gestore dei segreti. La rotazione VAPID richiede una nuova iscrizione dei dispositivi.
3. In Supabase Edge Functions → Secrets salvare `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY` e `WEB_PUSH_CRON_KEY`. In Vault salvare lo stesso valore cron come `skey_push_cron` e l’URL completo della funzione come `skey_push_url` (`https://<project-ref>.supabase.co/functions/v1/web-push`). Non inserire i segreti in variabili VITE, log, commit o query memorizzate nella cronologia.
4. Pubblicare solo questa funzione con `supabase functions deploy web-push --no-verify-jwt`. La funzione gestisce internamente i due accessi. Verifica utente e MFA per le azioni del browser. Accetta la distribuzione automatica solo con la chiave privata del job in `x-skey-cron`. Non cambiare le altre funzioni.
5. Eseguire `supabase/functions/web-push/schedule.sql` dal pannello SQL di Supabase. Il job verifica ogni minuto se ci sono dispositivi registrati. La pulizia giornaliera rimuove le consegne dopo 30 giorni. Per sospendere gli invii eseguire `select cron.unschedule('skey-web-push')`.
6. Pubblicare il frontend dal pannello Cloudflare in Safari come da HANDOFF. Controllare che `/push-sw.js` sia servito come JavaScript via HTTPS. Nessuna chiave privata deve comparire nella build.

## Collaudo

- Da Impostazioni attivare e inviare la prova. Su iPhone e iPad usare l’icona aggiunta alla schermata Home. Verificare su due account di test che una richiesta arrivi al solo destinatario anche a pagina chiusa. Aprire l’avviso e verificare la sezione. Gli inviti richiedono ancora il link ricevuto per email.
- Verificare il secondo minuto senza duplicati e la disattivazione per browser. Le richieste anteriori all’iscrizione sono escluse. Le ricorrenze attive generano un avviso per scadenza, nei tre giorni precedenti o il giorno stesso, dalle 9 alle 20.59 in Italia.
- Una chiamata prenota fino a 40 invii. Dopo un errore temporaneo riprova dopo cinque minuti, fino a cinque tentativi. Gli endpoint scaduti (404/410) vengono rimossi. Controllare gli esiti nelle funzioni Edge e nei job Cron senza registrare endpoint e chiavi. Un esito positivo indica accettazione dal servizio push, la visualizzazione dipende dal dispositivo.
