# sKey

<img src="public/skey-logo.png" alt="Logo sKey" width="120" />

Web app mobile-first che riunisce contabilità personale, conti e spese
familiari, acquisti fatti per altre persone e rimborsi tra utenti. I dati
personali restano privati; le operazioni condivise seguono regole trasparenti e
aggiornano automaticamente quote e saldi fra i membri della famiglia.

![Spese ed Entrate di sKey](docs/movements-desktop.png)

**Nuovo dominio:** [www.skeyapp.com](https://www.skeyapp.com/)

## Funzioni della prima versione

Protezione dagli archivi obsoleti, collaudata su skey-test e rilasciata nella webapp:
salvataggi versionati obbligatori, isolamento delle schede e revisione esplicita
dei conflitti con copia locale di recupero. Stato e ordine di rilascio nel
[passaggio di consegne](HANDOFF.md).

Sicurezza della webapp con autenticatore facoltativo consigliato e passkey
sperimentali, mantenendo email e password. Chi attiva l’autenticatore deve
usare la webapp: il client Apple nativo non gestisce ancora il secondo passaggio.
Non è disponibile il recupero assistito se si perdono tutti gli autenticatori:
configurare una riserva su un altro dispositivo sicuro. Limiti e collaudi in
[Autenticazione facoltativa](docs/autenticazione-facoltativa.md).

- iscrizione e accesso tramite email e password;
- entrate e spese personali private, oppure condivise con la famiglia;
- grafici mensili per categoria su spese, entrate e movimenti condivisi;
- grafico della bacheca navigabile per mese, alternabile tra spese condivise per giorno e per persona;
- confronto mensile in bacheca degli importi anticipati da ciascun membro per le spese condivise, escludendo i pagamenti effettuati direttamente da un conto condiviso;
- saldo automatico proporzionale al numero di membri e conti condivisi esclusi dal debito/credito;
- movimenti, rimborsi e operazioni familiari sincronizzati in tempo reale tra tutti i membri, mantenendo privati i dati personali;
- movimenti ricorrenti in uscita e in entrata con importo fisso o da verificare, notifica in Bacheca tre giorni prima e conferma modificabile prima della registrazione;
- dati dei conti (nome, istituto o dettaglio per i contanti, tipo, saldo iniziale e data di riferimento) modificabili; ogni conto mostra saldo globale e saldo netto del mese corrente e può avere un limite mensile di spesa con avviso dal 90%;
- movimenti antecedenti al saldo iniziale mantenibili solo nelle statistiche;
- rimborsi sottoposti alla conferma della controparte: soltanto dopo l’accettazione aggiornano saldo familiare e conti; per un rimborso diretto chi invia la richiesta sceglie il proprio conto e chi la riceve può completare il proprio conto prima della conferma;
- rimborsi già confermati modificabili o annullabili con una richiesta di rettifica: il valore originale resta efficace finché l'altra parte non approva, mentre richieste rifiutate o ritirate e annullamenti approvati restano nello storico;
- scelta esplicita della famiglia proprietaria quando si crea un conto familiare e, per i conti personali, selezione indipendente delle famiglie alle quali pubblicare il solo nome utilizzabile nei rimborsi; saldo, istituto e movimenti restano privati;
- destinazione del rimborso selezionabile anche su un conto condiviso; in questo caso compensa soltanto la quota appartenente agli altri membri;
- nuovo movimento aperto soltanto da quattro grandi scelte in colonna: “Spesa”, “Entrata”, “Giro fondi” e “Paga alla romana”; dopo la scelta i tasti lasciano posto alla scheda relativa, con transizione animata sulla web app; un prelievo dal conto condiviso verso un conto personale genera un debito proporzionale alle quote degli altri membri;
- conto personale predefinito configurabile nel profilo e preselezionato nei nuovi movimenti;
- eliminazione di un conto con scelta esplicita fra storico conservato, movimenti eliminati o movimenti ricondotti a un conto compatibile; i conti familiari richiedono un amministratore e le operazioni reciproche devono essere rettificate prima di poterle eliminare o riassegnare;
- giro fondi modificabili ed eliminabili dallo storico e dai dettagli dei conti, con data sempre visibile e spese bancarie opzionali sottratte dal solo conto di origine e classificate automaticamente in “Commissioni &lt;Istituto&gt;”;
- PayPal come conto personale, con pagamento misto facoltativo: una quota può essere prelevata da un secondo conto personale collegato e il residuo resta addebitato a PayPal;
- conto personale “Wellfare” per tessere e buoni aziendali; una spesa può usare una quota Wellfare e addebitare il residuo sul conto principale oppure partire dal Wellfare e completare con un altro conto, mantenendo importo e statistiche unitari;
- commissioni bancarie opzionali sulle spese da conto bancario, con scelta fra Bonifico, Bollettino, CBILL, F24 e PagoPA: il conto sostiene importo netto e commissione, mentre le categorie mantengono separati beni e costo bancario; se manca l'istituto, prima del salvataggio viene richiesto in una finestra che ne spiega l'uso e aggiorna il conto;
- budget mensile configurabile dal menu di ogni categoria di spesa, personale o familiare; la bacheca avvisa dal 90% e, in caso di superamento, consente di riportare l’eccedenza sul budget del mese successivo;
- categorie, beneficiari, mittenti e tag ricercabili mentre si scrive attraverso lo stesso menu; quando il nome non esiste compare il comando “Aggiungi …” e la voce viene creata con il movimento; la web app accetta fino a tre tag per movimento e, negli acquisti multipli, fino a tre tag indipendenti per ogni parziale;
- beneficiari per le spese e mittenti per le entrate, gestiti in due schede della stessa pagina e selezionabili anche durante la modifica dei movimenti storici;
- nomi di categorie, beneficiari e mittenti modificabili, con aggiornamento automatico dei movimenti già registrati, e commenti facoltativi sui movimenti;
- beneficiari e mittenti eliminabili scegliendo se riassegnare movimenti e rate a un'altra anagrafica oppure raggrupparli come “Nessun beneficiario” o “Nessun mittente”;
- nuovo movimento ordinato per importo, conto/rate, beneficiario e data, seguito dal “Tipo di acquisto” (unico o multiplo); l’acquisto unico e ogni parziale usano “Tipo di spesa” con le opzioni personale, condivisa, per conto di un’altra persona o rimborso tramite acquisto;
- suddivisione facoltativa di uno scontrino in più categorie, con beneficiario unico a monte e importo, categoria, fino a tre tag e destinazione indipendenti per ogni parziale; una stessa spesa può contenere quote personali, familiari, acquisti per conto di contatti e acquisti che compensano debiti verso membri diversi, con residuo automatico in coda;
- “Paga alla romana” per dividere automaticamente ai centesimi una spesa occasionale fra il pagante e i contatti aggiunti; ogni quota genera una richiesta ordinaria, oppure per un familiare può compensare un debito sufficiente verso di lui;
- movimenti modificabili ed eliminabili dal loro autore in ogni elenco, inclusi dettagli del conto e filtri per categoria, beneficiario, mittente o tag; dopo la modifica si ritorna alla vista di origine, con possibilità di cambiare la condivisione e ricalcolo immediato di conti, statistiche e saldo condiviso;
- azioni di modifica, eliminazione e configurazione raccolte nei menu a tre puntini; l’apertura degli elenchi collegati usa una freccia verso destra separata, coerente con la navigazione iOS;
- eliminazione della prima rata estesa all’intero piano collegato e propagazione delle modifiche anagrafiche alle rate future;
- creazione del beneficiario direttamente dal modulo del movimento, con validazione del nome;
- bilancio e grafico delle spese per ogni tag;
- righe di riepilogo della pagina Tag configurabili senza nascondere i tag dai movimenti;
- tag eliminabili con conferma dal menu a tre puntini: si rimuovono i collegamenti da movimenti, parziali, rate e ricorrenze e il relativo riepilogo, conservando importi, storico e altri tag;
- pagina “Ricerca e report” per impostare descrizione o commenti, intervallo di date, tipo, beneficiario o mittente, categoria e tag e avviare esplicitamente la ricerca; risultati e comando di creazione compaiono soltanto dopo “Cerca”, quindi il report mensile mostra totale ed elenco dei movimenti, consente di modificarli o eliminarli soltanto dal report oppure dall’intero storico, e può essere salvato, riaperto, modificato o eliminato;
- spese in 3, 5, 6 o 12 rate, anche suddivise in più categorie, con prima rata immediata, anteprima delle scadenze modificabili e pagamenti successivi programmati;
- modifica di un piano rateale basata sull'importo totale dell'acquisto, con la stessa struttura della creazione e conservazione di categorie, acquisti per conto terzi e date delle rate;
- conto di addebito modificabile per ogni singola rata futura dal menu “Cambia conto”, conservando gli altri pagamenti e la scelta individuale nelle successive modifiche del piano;
- saldo familiare calcolato subito sull'intero acquisto condiviso, senza duplicarlo nelle rate future;
- piano rateale privato e visibile soltanto all'autore, sempre calcolato sul totale dello scontrino anche quando contiene quote personali, condivise o acquistate per altri;
- sezione “Rimborsi e prestiti” con viste “Attesi” e “Dovuti” separate;
- prestiti tra membri della famiglia con conferma del beneficiario, capitale residuo sempre visibile e restituzioni parziali confermate singolarmente in denaro, tramite acquisto o compensando un credito familiare disponibile;
- acquisti per conto terzi presenti anche in “Rimborsi e prestiti”: il destinatario conferma e cataloga l’acquisto, poi emette il rimborso scegliendo il conto di origine; il pagante registra l’entrata soltanto dopo avere confermato l’incasso e scelto il conto di destinazione;
- comando “Ripeti” nei menu di spese ed entrate, anche nei dettagli e nei report: apre un nuovo movimento precompilato con la data corrente, modificabile e da confermare prima del salvataggio;
- modifica consentita solo all'autore del movimento;
- creazione della famiglia, conto condiviso facoltativo e inviti email ai membri;
- scelta esplicita tra accettazione e rifiuto dell’invito; nelle impostazioni gli amministratori vedono membri, possono ritirare o reinviare gli inviti in attesa, reinviare quelli scaduti e rimuovere quelli rifiutati;
- revoca amministrativa dell’accesso di un membro senza cancellarne l’account personale, scegliendo se conservare movimenti e quote storiche oppure eliminare i suoi record familiari e ricalcolare quelli rimasti;
- gestione account dal profilo nella barra laterale, con modifica di nome, cognome, email e password;
- appartenenza a più famiglie, selezione della famiglia attiva e ruoli amministratore/membro indipendenti per ciascuna;
- archivio personale unico fra tutte le famiglie e selettore della vista condivisa direttamente in bacheca;
- possibilità di iniziare senza creare una famiglia e aggiungerla in seguito dalle impostazioni;
- esportazione completa in JSON, CSV o XML prima della cancellazione definitiva dell’account;
- cancellazione amministrativa della famiglia, eliminando i dati condivisi oppure conservando come personali i movimenti creati da ciascun membro;
- creazione di ulteriori famiglie; l’autore ne diventa amministratore e può rinominarle e invitare membri;
- interfaccia italiana, euro e date italiane, ottimizzata per smartphone;
- totale aggregato degli utenti iscritti visibile sotto il logo dopo l’accesso, senza esporre profili o dati personali;
- guida integrata raggiungibile dal menù laterale, con premessa sul rapporto fra
  contabilità personale e condivisa, indice navigabile e dieci capitoli su
  bacheca, composizione dei movimenti, analisi, condivisione, conti, rate,
  rimborsi, contatti, anagrafiche, famiglie e privacy;
- campi mobile ottimizzati per la tastiera virtuale senza zoom automatico invasivo.
- favicon, icona iOS e manifest per salvare la web app nella schermata Home.

## Configurare iscrizione e famiglie

Dal 7 settembre gli inviti familiari richiedono anche l'approvazione
dell'amministratore dopo il consenso dell'invitato. La migration
`20260907120000_family_admission_approval.sql` è applicata in produzione. Gli inviti ai contatti
restano distinti e non concedono accesso alla famiglia. La rimozione dei membri
è disponibile tramite la migration applicata in produzione
`20260908120000_family_member_removal.sql`: l’amministratore sceglie se
mantenere movimenti e quote storiche oppure eliminare i record familiari del
membro e ricalcolare fra i membri rimasti. Account e dati personali non vengono
cancellati. Ogni record finanziario conserva inoltre la composizione familiare
usata per la ripartizione, evitando variazioni retroattive involontarie.

I cinque template Auth sKey sono pubblicati e il mittente SMTP è “Attivazione
sKey”. La migration degli avvisi di inattività e la funzione server sono
distribuite, ma l'invio resta disattivato: non esistono scheduler o cancellazioni
automatiche e la policy nasce disabilitata. La proposta resta 180 giorni + 30
di preavviso, con annullamento al ritorno nell'app. Vedi
[Email e inattività](docs/email-e-inattivita.md).

L’ambiente di produzione utilizza Supabase per autenticazione, famiglie, inviti
e conti condivisi. Per configurare un nuovo ambiente:

1. crea un progetto Supabase;
2. collega il repository e applica la migration in
   `supabase/migrations/20260722193000_family_onboarding.sql` e
   `supabase/migrations/20260723183000_account_opening_balance_date.sql` e
   `supabase/migrations/20260724130000_multi_family_accounts.sql`,
   `supabase/migrations/20260725123000_private_family_app_data.sql` e
   `supabase/migrations/20260726110000_family_shared_records.sql` e
   `supabase/migrations/20260727100000_personal_workspace_and_deletion.sql` e
   `supabase/migrations/20260727150000_invitation_lifecycle.sql` e
   `supabase/migrations/20260727170000_movement_senders.sql`,
   `supabase/migrations/20260727233000_private_reimbursement_accounts.sql` e
   `supabase/migrations/20260803120000_registered_user_count.sql`,
   `supabase/migrations/20260815143000_push_notifications.sql`,
   `supabase/migrations/20260815160000_multi_member_reimbursements.sql`,
   `supabase/migrations/20260816010000_category_directory_deletion.sql`,
   `supabase/migrations/20260816020000_tag_and_account_deletion.sql`,
   `supabase/migrations/20260816030000_multi_family_reimbursement_accounts.sql` e
   `supabase/migrations/20260816120000_contacts_and_commissioned_purchases.sql` e
   `supabase/migrations/20260816170000_multiple_commissioned_purchase_allocations.sql` e
   `supabase/migrations/20260829160000_withdraw_invitations.sql` e
   `supabase/migrations/20260829230000_repair_reimbursement_responses.sql` e
   `supabase/migrations/20260830100000_confirmed_reimbursement_changes.sql`,
   `supabase/migrations/20260830110000_fix_reimbursement_change_account_validation.sql`,
   `supabase/migrations/20260909010000_account_deletion_strategies.sql`,
   `supabase/migrations/20260909013000_account_deletion_function_volatility.sql`,
   `supabase/migrations/20260901100000_family_loans.sql`,
   `supabase/migrations/20260904120000_platform_admin_console.sql` e
   `supabase/migrations/20260905130000_resilient_app_data_sync.sql` e
   `supabase/migrations/20260905150000_commissioned_reimbursement_confirmation.sql`,
   `supabase/migrations/20260905220000_inactivity_notices.sql`,
   `supabase/migrations/20260907120000_family_admission_approval.sql` e
   `supabase/migrations/20261002120000_account_monthly_spending_limit.sql`;
3. pubblica le funzioni `invite-family-member`, `notify-family-reimbursement`
   e `invite-contact`; `send-inactivity-notices` va pubblicata senza verifica
   JWT soltanto insieme alle protezioni descritte nella documentazione;
4. configura il segreto della funzione con
   `APP_URL=https://www.skeyapp.com`;
5. copia `.env.example` in `.env.local` e inserisci URL e chiave pubblica del
   progetto;
6. aggiungi l'URL Cloudflare e `http://127.0.0.1:5173` agli URL di redirect
   consentiti in Supabase Auth.

Con Supabase CLI già configurata, i passaggi centrali sono:

```bash
supabase link --project-ref ID_PROGETTO
supabase db push
supabase functions deploy invite-family-member
supabase functions deploy notify-family-reimbursement
supabase functions deploy invite-contact
supabase secrets set APP_URL=https://www.skeyapp.com
```

Gli inviti usano due flussi separati: il template Supabase Auth **Magic Link**
per chi possiede già un account e il template **Invite user** per chi deve
crearlo. I contenuti HTML versionati in `supabase/email-templates/` sono
pubblicati nei corrispondenti template del progetto Supabase ospitato. In questo
modo la mail propone rispettivamente “Usa il tuo account esistente” oppure
“Crea il tuo account”, senza chiedere una seconda registrazione allo stesso
indirizzo.

La revoca elimina il record non ancora risolto e rende immediatamente
inutilizzabile il link già consegnato. Per gli inviti ai contatti vengono
annullate anche le richieste d’acquisto ancora pendenti e prive di destinatario;
il movimento del pagante resta nella sua contabilità.

Per le notifiche push Apple occorre inoltre abilitare la capability Push
Notifications per l'App ID `com.skeyapp.skey` e impostare come segreti
della funzione `APNS_KEY_ID`, `APNS_TEAM_ID` e `APNS_PRIVATE_KEY` (contenuto
della chiave APNs `.p8`). Non inserire questi valori nel client o nei file
`.xcconfig`.

La chiave `service_role` rimane esclusivamente nella funzione Supabase e non deve
mai essere inserita in file `VITE_*` o commessa nella repository.

## Avvio locale

```bash
pnpm install
pnpm dev
```

## Deploy su Cloudflare

L'app è configurata come SPA statica su Cloudflare Pages. Dopo aver effettuato
l'accesso a Cloudflare con Wrangler, assicurati che
`.env.production.local` contenga `VITE_SUPABASE_URL` e
`VITE_SUPABASE_ANON_KEY`, quindi:

```bash
pnpm cloudflare:check
pnpm cloudflare:deploy
```

`cloudflare:check` interrompe il rilascio se la build non contiene la
configurazione Supabase oppure produce un chunk JavaScript superiore a 500 kB,
evitando di pubblicare accidentalmente la modalità locale o di reintrodurre un
bundle iniziale eccessivo.

Produzione: [www.skeyapp.com](https://www.skeyapp.com/). Il dominio
personalizzato è attivo sul progetto Cloudflare Pages e in Tophost il CNAME
`www` punta al sottodominio storico `valar-morghulis-web.pages.dev`. Il progetto
Pages si chiama `skey`, ma Cloudflare non consente di cambiare il sottodominio
`*.pages.dev` di un progetto esistente.
`valarmorghulis.it` resta collegato alla stessa applicazione e il middleware
Pages lo reindirizza permanentemente al nuovo host, conservando percorso e
parametri. DNS ed email restano presso Tophost.

Il backend gestisce account, appartenenze multiple, ruoli per famiglia, inviti e
conti condivisi. La famiglia attiva, oppure la vista solo personale, viene
ricordata localmente per ogni utente. Conti e movimenti personali vengono
salvati in uno snapshot privato Supabase unico per utente, così restano
invariati passando da una famiglia all’altra. Movimenti condivisi, rimborsi, operazioni sui
conti familiari e relative anagrafiche sono invece conservati come record
familiari normalizzati e aggiornati in tempo reale. Entrambi i livelli sono
protetti da RLS. Il browser conserva una copia locale come cache.

La web app conserva inoltre una coda locale persistente per ogni utente e
famiglia. Se la rete o Supabase non rispondono, il dato resta marcato “Da
sincronizzare” e viene ritentato automaticamente al ritorno online, al focus e
alla riapertura dell’app; l’indicatore nella barra superiore permette anche il
retry manuale. Ogni salvataggio usa un identificatore idempotente e aggiorna in
un’unica transazione snapshot personale, snapshot familiare e record condivisi.
Le revisioni impediscono a un aggiornamento Realtime o a un altro dispositivo
di sovrascrivere silenziosamente modifiche locali ancora pendenti.

La sezione “Account e famiglie” include una console utenti esclusivamente per
gli amministratori globali della piattaforma, separati dagli amministratori
delle singole famiglie. Espone soltanto iscrizione, conferma, ultima apertura e
numero di famiglie; movimenti e dati contabili non sono consultabili. Avvisi ed
eliminazione degli account inattivi restano disattivati.

Controlli prima di pubblicare:

```bash
pnpm test
pnpm lint
pnpm run build
```

Ultima verifica web completata il 10 settembre 2026: 252 test, lint e build Vite.
I test coprono anche la distinzione fra account esistente, account nuovo e
account creato da un invito ma non ancora completato, i rimborsi diretti o
tramite acquisto, la modifica dei piani rateali sul totale e i menu ricercabili
uniformi per categorie, beneficiari, mittenti e tag, la console amministrativa
globale e le spese bancarie opzionali dei giri fondi. La verifica Apple comprende
build iOS Simulator e 31 test unitari. Il precedente collaudo browser desktop e
mobile ha confermato il menu unificato per acquisto ordinario, per conto terzi e
rimborso tramite acquisto, disponibile sia sul movimento singolo sia su ogni
voce dell'acquisto multiplo. Il nuovo controllo visuale dei menu ricercabili è
rimasto bloccato dalla policy amministrativa del browser integrato e va ripetuto
quando l'accesso sarà nuovamente disponibile.

Per lo stato tecnico, le decisioni di prodotto e i prossimi passi consulta [HANDOFF.md](HANDOFF.md).

## Nota tecnica

La versione nativa Apple `sKey` è in sviluppo nel progetto
[`apple/SKey/SKey.xcodeproj`](apple/SKey/SKey.xcodeproj). Usa SwiftUI e i
controlli di sistema per iPhone, iPad e macOS, mantenendo Supabase e AppData v3
compatibili con la web app. Sono già operativi accesso, ripristino della
sessione, selezione dello spazio personale o familiare, lettura di profilo e
conti con creazione e modifica, configurazione di account e famiglie, inserimento
e modifica di spese ed entrate personali o condivise, acquisti singoli o multipli
con categoria, tag e destinazione indipendenti per parziale, acquisti in 3 o 5 rate,
azioni contestuali touch o Mac, anagrafiche di categorie, beneficiari, mittenti
e tag modificabili con accesso ai relativi movimenti, elenco mensile dei
movimenti, sezione Rimborsi e prestiti “Attesi/Dovuti”, conferma delle richieste, saldi calcolati di conti e famiglia e
grafici mensili condivisi/per categoria tramite Swift Charts. Le rate future
sono raggruppate per acquisto in “Ricorrenze e rate” e vengono materializzate
alla scadenza.
I conti possono anche essere eliminati con azioni adattive al dispositivo. Alla
creazione di un conto familiare si sceglie esplicitamente la famiglia
proprietaria; per ogni conto personale si possono invece selezionare una o più
famiglie alle quali pubblicare soltanto il nome come destinazione di un
rimborso. L'interfaccia identifica i conti pubblicati con una piccola icona,
senza esporre saldo o movimenti.
Nelle famiglie con
più di due persone il debitore può ripartire il totale fra uno o più creditori,
con importi e conti di destinazione distinti; ogni rimborso viene confermato
separatamente. iOS e macOS registrano il token APNs dell'utente autenticato;
quando viene creato un rimborso, app Apple e web richiedono un avviso push
generico soltanto alla controparte interessata, senza esporre importi o conti
nella schermata bloccata. Toccando l'avviso si apre direttamente la conferma.

Web app e client Apple includono anche “Contatti”: i membri delle famiglie sono
presenti automaticamente e possono essere affiancati da amici invitati via
email, senza concedere loro accesso ai dati familiari. Una spesa personale può
essere registrata per conto di un contatto; resta fuori dai riepiloghi del
pagante ma modifica il suo conto, mentre il destinatario la conferma e la
classifica nella propria contabilità senza duplicare il saldo. Lo stesso flusso
può compensare un rimborso familiare con un acquisto, scegliendo questa modalità
direttamente nel nuovo movimento intero o in una singola riga di uno scontrino
multiplo. Il destinatario è limitato ai membri con credito disponibile e la
somma assegnata non può superarlo. Rimuovere un amico elimina
soltanto il collegamento: lo storico resta a entrambi i partecipanti.

La configurazione pubblica Supabase viene letta da file `.xcconfig`; il file
locale `apple/SKey/Configuration/Secrets.xcconfig` è ignorato da Git. Per
configurazione, architettura, parità funzionale e roadmap consulta
[`docs/xcode/`](docs/xcode/README.md).


Questa versione è un MVP con onboarding e persistenza cloud attivi. Lo snapshot
privato evita la perdita dei dati personali, mentre i record familiari
normalizzati mantengono allineati in tempo reale saldi e movimenti condivisi tra
tutti i membri.
