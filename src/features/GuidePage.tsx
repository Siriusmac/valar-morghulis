import {
  ArrowRightLeft, BookOpen, CalendarClock, ContactRound, CreditCard, HandCoins,
  LayoutDashboard, ReceiptText, Scale, SearchCheck, ShieldCheck, Tags, Users,
} from 'lucide-react'

// Gli ID già pubblicati restano stabili: indice e collegamenti esterni possono usarli come destinazioni.
const chapters = [
  { id: 'iniziare', label: 'Primi passi e Bacheca', icon: LayoutDashboard },
  { id: 'movimenti', label: 'Nuovo movimento', icon: ReceiptText },
  { id: 'analisi', label: 'Consultare e correggere i movimenti', icon: Scale },
  { id: 'condivisione', label: 'Spese condivise e saldi', icon: Users },
  { id: 'conti', label: 'Conti e giro fondi', icon: CreditCard },
  { id: 'rate-rimborsi', label: 'Ricorrenze e rate', icon: CalendarClock },
  { id: 'rimborsi', label: 'Rimborsi e prestiti', icon: HandCoins },
  { id: 'contatti', label: 'Contatti e acquisti per altri', icon: ContactRound },
  { id: 'anagrafiche', label: 'Categorie, beneficiari, mittenti e tag', icon: Tags },
  { id: 'famiglia', label: 'Account, famiglie e privacy', icon: ShieldCheck },
  { id: 'ricerca-report', label: 'Ricerca e report', icon: SearchCheck },
]

export function GuidePage() {
  return (
    <div className="page guide-page">
      <header className="page-heading guide-heading">
        <div>
          <h1>Guida</h1>
          <p>sKey è l’app che mette insieme finanze personali, conti condivisi, scadenze e rapporti economici tra persone in un unico sistema coerente.</p>
        </div>
        <span className="guide-heading__icon" aria-hidden="true"><BookOpen /></span>
      </header>

      <section className="guide-intro" aria-labelledby="guide-intro-title">
        <h2 id="guide-intro-title">Perché sKey è diversa</h2>
        <p>
          Il nome sKey, letto in italiano, suona come <strong>SCHEI</strong>, il termine veneto
          per dire “soldi”, nasce dall’esigenza di non dover usare — e far usare a chi
          collabora con noi — app diverse per funzioni diverse. Il cuore rimane la
          rendicontazione personale: esistono migliaia di app dedicate, ma nessuna
          racchiude tutti i casi d’uso. Spesso si finisce quindi per ricorrere ad accrocchi
          per registrare movimenti particolari, falsando rendiconti e statistiche.
        </p>
        <p>
          Esistono molte app per gestire le finanze personali e molte altre per dividere
          un conto tra più persone. sKey riunisce entrambe le esigenze in un
          solo spazio: contabilità personale, conti e spese familiari, acquisti fatti per
          altri e rimborsi tra utenti restano collegati senza confondere ciò che è privato
          con ciò che deve essere condiviso.
        </p>
        <p>
          In questo modo ogni persona conserva una contabilità completa, mentre famiglie
          e contatti dispongono di regole trasparenti e coerenti per capire chi ha pagato,
          per chi lo ha fatto e come il debito è stato compensato. L’app registra gli
          accordi e aggiorna i saldi, ma non accede ai conti bancari e non trasferisce denaro.
        </p>
        <p>
          sKey considera inoltre i casi d’uso che, nelle app tradizionali, costringono
          spesso a stratagemmi macchinosi: pagamenti a rate come Klarna o PayPal,
          movimenti ricorrenti, spese bancarie nelle operazioni di giro fondi e pagamenti misti con le
          tessere Wellfare.
        </p>
        <p>
          Un solo movimento — nella realtà, un unico scontrino o una sola fattura — può
          comprendere tutti questi casi in una registrazione. Il pagamento può avvenire
          in un’unica soluzione, con più fonti oppure a rate; l’acquisto può essere
          suddiviso in parte personale, parte condivisa e parte effettuata per un’altra
          persona, con il relativo percorso di rimborso. L’acquisto stesso, o una sua
          parte, può anche compensare un debito verso un altro familiare.
        </p>
        <p>
          sKey permette inoltre di pianificare pagamenti ed entrate ricorrenti e di
          confermarli prima di ogni scadenza, fissare budget mensili per categoria,
          impostare limiti di spesa mensile sui conti e generare report dettagliati con
          grafici.
        </p>
        <p>
          Sono previste due forme di relazione tra gli utenti dell’app: i contatti
          semplici, i cosiddetti “amici”, per acquisti su richiesta, rimborsi e prestiti;
          e i “familiari”, con i quali viene condivisa la parte di contabilità relativa
          alle spese comuni. In questo contesto “familiare” non indica necessariamente
          una parentela: può trattarsi, per esempio, anche di coinquilini.
        </p>
        <p>
          Tutti i movimenti che coinvolgono altre persone sono pensati per mantenere
          coerenti categorie e report. Se, per esempio, in una spesa al supermercato di
          100 € ci sono 10 € di prodotti acquistati per un amico, la mia rendicontazione
          considera 90 € di spesa alimentare. Quando l’amico conferma e classifica la
          propria quota, i 10 € vengono registrati nella sua contabilità con la categoria
          corretta. Addebito, debito e rimborso restano comunque tracciati separatamente,
          senza creare incoerenze nel saldo del conto o nelle statistiche.
        </p>
      </section>

      <nav className="guide-index" aria-label="Indice della guida">
        <div>
          <span>Indice</span>
          <p>Seleziona un capitolo per raggiungerlo subito.</p>
        </div>
        <ol>
          {chapters.map(({ id, label, icon: Icon }, index) => (
            <li key={id}>
              <a href={`#${id}`}>
                <span className="guide-index__number">{String(index + 1).padStart(2, '0')}</span>
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="guide-content">
        <section id="iniziare" className="guide-chapter">
          <ChapterHeading number="01" title="Primi passi e Bacheca" icon={LayoutDashboard} />
          <p>
            In <strong>Bacheca</strong> trovi il saldo complessivo della famiglia, le notifiche e i tuoi conti.
            Se appartieni a più famiglie, scegli quella da consultare accanto al titolo.
            Seleziona <strong>Solo personale</strong> per vedere i tuoi dati privati.
          </p>
          <ul>
            <li>Per registrare una spesa o un’entrata, premi <strong>Aggiungi movimento</strong> in alto a destra. Sullo smartphone cerca il pulsante <strong>+</strong>.</li>
            <li>In <strong>Spese condivise</strong> scegli separatamente mese e anno. Il primo menu contiene sempre i dodici mesi. Passa da <strong>Per giorno</strong> a <strong>Per persona</strong> per confrontare gli importi anticipati dai familiari.</li>
            <li>Il saldo complessivo comprende tutti i mesi, anche quando cambi il periodo del grafico.</li>
            <li>Apri il menu laterale per raggiungere tutte le sezioni. Puoi scegliere le quattro scorciatoie in basso sul telefono dal profilo, nella sezione <strong>Barra smartphone</strong>.</li>
            <li>Premi la luna o il sole in alto per passare dal tema chiaro a quello scuro. La scelta resta sul dispositivo.</li>
          </ul>
        </section>

        <section id="movimenti" className="guide-chapter">
          <ChapterHeading number="02" title="Nuovo movimento" icon={ReceiptText} />
          <p>
            All’apertura compaiono soltanto quattro grandi scelte in colonna:
            <strong> Spesa</strong>, <strong>Entrata</strong>, <strong>Giro fondi</strong> e
            <strong> Paga alla romana</strong>. Dopo la scelta i pulsanti lasciano posto alla
            scheda relativa. Per una spesa o un’entrata inserisci importo, conto,
            beneficiario o mittente e data; descrizione, commenti e fino a tre tag aiutano
            a riconoscere e ritrovare l’operazione.
          </p>
          <div className="guide-note">
            <strong>Acquisto unico</strong>
            <p>
              “Tipo di acquisto” distingue l’acquisto unico da quello multiplo. Nel primo,
              “Tipo di spesa” permette di scegliere fra spesa personale, spesa condivisa,
              acquisto per conto di un’altra persona e rimborso tramite acquisto. La famiglia
              viene scelta soltanto per una spesa condivisa.
            </p>
          </div>
          <div className="guide-note">
            <strong>Acquisto multiplo</strong>
            <p>
              Usa più voci quando uno stesso scontrino contiene destinazioni diverse. Ogni
              riga ha importo, tipo di spesa, categoria, tag e condivisione indipendenti;
              può quindi essere personale, familiare, fatta per un contatto o usata come
              rimborso. Il beneficiario rimane unico a monte e il residuo genera automaticamente
              la riga successiva fino a esaurire il totale.
            </p>
          </div>
          <div className="guide-note">
            <strong>Paga alla romana</strong>
            <p>
              Indica l’importo della spesa e aggiungi i contatti: sKey ricalcola in parti
              uguali la quota del pagante e quella di ogni partecipante. Per i contatti
              genera una normale richiesta di rimborso; per un familiare puoi invece
              compensare la sua quota con un debito già esistente nei suoi confronti.
            </p>
          </div>
          <p>
            Se attivi il pagamento a rate, l’importo del movimento e delle sue voci resta
            sempre il totale. Prima di salvare puoi vedere tutte le rate successive e
            modificare le singole date; le rate regolano soltanto gli addebiti sul conto.
          </p>
        </section>

        <section id="analisi" className="guide-chapter">
          <ChapterHeading number="03" title="Consultare e correggere i movimenti" icon={Scale} />
          <p>
            In <strong>Movimenti</strong> scegli il mese e l’anno con i due menu separati.
            Il periodo resta selezionato quando passi da Spese a Entrate, Condivise o Giro fondi.
            Per ritrovare una voce di un altro periodo puoi usare <strong>Ricerca e report</strong>.
          </p>
          <ul>
            <li>Apri un movimento per controllarne conto, autore, categoria, tag, condivisione e parziali.</li>
            <li>Ogni elenco di movimenti — anche quello filtrato per conto, categoria, beneficiario, mittente o tag — offre all’autore modifica ed eliminazione senza dover ritrovare la voce nello storico.</li>
            <li>Con <strong>Ripeti</strong> nel menu di una tua spesa o entrata apri un nuovo movimento con gli stessi dati e la data di oggi. Puoi correggerlo e confermarlo con “Salva movimento”; con “Annulla” non viene registrato nulla. La ripetizione di una rata crea un movimento indipendente dal piano originale.</li>
            <li>Dopo la modifica si torna all’elenco dal quale si era aperto il movimento; saldi, statistiche e dati familiari vengono ricalcolati.</li>
            <li>Apri il menu con i tre punti accanto al movimento per vedere le azioni disponibili.</li>
            <li>Eliminando la prima rata puoi rimuovere l’intero piano; le modifiche alle anagrafiche raggiungono anche le rate future.</li>
            <li>I movimenti anteriori al saldo iniziale possono restare nelle statistiche senza modificare il conto.</li>
          </ul>
        </section>

        <section id="condivisione" className="guide-chapter">
          <ChapterHeading number="04" title="Spese condivise e saldi" icon={Users} />
          <p>
            Per condividere una spesa scegli la famiglia interessata. Se ne fai parte di
            una sola viene proposta automaticamente; con più famiglie la destinazione deve
            restare esplicita. Ogni quota condivisa è visibile ai membri dello spazio scelto,
            mentre il resto del movimento rimane privato.
          </p>
          <ul>
            <li>La quota viene ripartita in parti uguali fra tutti i membri della famiglia.</li>
            <li>Una spesa pagata da un conto personale genera crediti e debiti fra i membri.</li>
            <li>Un movimento effettuato direttamente su un conto condiviso non genera debiti o crediti personali.</li>
            <li>In un acquisto multiplo vengono pubblicate soltanto le righe marcate come condivise.</li>
            <li>Il saldo familiare di un acquisto rateizzato considera subito il totale e non viene duplicato alle scadenze successive.</li>
          </ul>
        </section>

        <section id="conti" className="guide-chapter">
          <ChapterHeading number="05" title="Conti e giro fondi" icon={CreditCard} />
          <p>
            In <strong>Conti</strong> gestisci banca, carte, contanti, PayPal, conti
            Wellfare e conti
            familiari. Puoi crearli, modificarli o eliminarli senza cancellare lo storico;
            il saldo deriva dal valore iniziale e dalle operazioni successive.
          </p>
          <ul>
            <li>Imposta il saldo iniziale e la sua data di riferimento quando crei o aggiorni un conto.</li>
            <li>Ogni conto mostra il <strong>saldo globale</strong> e il <strong>saldo del mese corrente</strong>, cioè la variazione netta prodotta nel mese da movimenti, giro fondi, rimborsi e prestiti confermati.</li>
            <li>Da <strong>Modifica conto e limite</strong> puoi impostare un limite mensile di spesa oppure lasciare il campo vuoto per non applicarlo. I giro fondi non vengono conteggiati come spesa.</li>
            <li>La pagina mostra quanto hai già speso rispetto al limite; dal 90% compare anche un avviso in Bacheca e il superamento viene evidenziato.</li>
            <li>Il conto <strong>Wellfare</strong> raccoglie tessere e buoni aziendali: in una spesa puoi usarne una quota e addebitare automaticamente il residuo sul conto principale.</li>
            <li>Quando paghi con <strong>PayPal</strong> puoi attivare <strong>Utilizza conto collegato</strong>, scegliere un secondo conto personale e indicare la quota prelevata da quel conto; il residuo resta addebitato a PayPal.</li>
            <li>Puoi aggiungere un conto anche a una famiglia già creata. Premi <strong>Aggiungi conto</strong>, scegli <strong>Conto condiviso</strong> nel menu <strong>Tipo</strong> e verifica la famiglia indicata. Inserisci il nome, il saldo iniziale e la data, poi premi <strong>Crea conto</strong>.</li>
            <li>Su desktop, sotto i saldi di ogni conto, la freccia apre l’elenco delle operazioni. I tre punti mostrano le azioni di gestione per chi ha i permessi.</li>
            <li>Per un conto personale scegli separatamente le famiglie alle quali rendere visibile soltanto il nome come destinazione di rimborso; saldo, istituto e movimenti restano privati.</li>
            <li>L’icona di visibilità identifica i conti pubblicati ad almeno una famiglia.</li>
            <li>Da <strong>Nuovo movimento</strong> scegli <strong>Giro fondi</strong> per spostare denaro fra due conti senza creare una spesa.</li>
            <li>Nel profilo puoi scegliere il conto personale predefinito, che viene preselezionato nei nuovi movimenti.</li>
            <li>Puoi annotare eventuali spese bancarie: il conto di origine diminuisce dell’importo trasferito più la commissione, mentre quello di destinazione riceve soltanto l’importo.</li>
            <li>I giro fondi sono modificabili o eliminabili dallo storico generale e dall’elenco del conto interessato.</li>
            <li>Un trasferimento dal conto familiare a uno personale genera il debito relativo alle quote degli altri membri.</li>
            <li>Un trasferimento da un conto personale a uno familiare riduce il debito verso la famiglia per la quota che appartiene agli altri membri.</li>
          </ul>
        </section>

        <section id="rate-rimborsi" className="guide-chapter">
          <ChapterHeading number="06" title="Ricorrenze e rate" icon={CalendarClock} />
          <p>
            Attiva <strong>Pagamento a rate</strong> nel nuovo movimento, indica intermediario e
            numero di rate. La prima rata incide subito sul conto; le altre vengono raccolte
            per acquisto in <strong>Ricorrenze e rate</strong>. Intestazione e riepilogo
            mostrano data di inizio, importo totale dell’acquisto, totale residuo, rate
            pagate e prossime scadenze.
          </p>
          <ul>
            <li>Da <strong>Ricorrenze e rate</strong> puoi creare anche spese ed entrate ricorrenti, indicando importo orientativo, frequenza, conto, categoria, beneficiario o mittente e prossima scadenza.</li>
            <li>Tre giorni prima della scadenza compare una notifica in Bacheca. La ricorrenza apre il normale modulo del movimento: puoi correggere importo, data e altri dettagli e soltanto la conferma aggiorna saldi, budget e report.</li>
            <li>Le ricorrenze possono essere modificate, sospese, riattivate, saltate per una singola scadenza o eliminate; i movimenti già registrati restano invariati.</li>
            <li>Sono disponibili piani in 3, 5, 6 o 12 rate e un intermediario personalizzabile.</li>
            <li>Il pagamento a rate non viene proposto quando il conto principale è Contanti o Wellfare, né quando la spesa usa due conti, incluso un pagamento PayPal con conto collegato.</li>
            <li>Le scadenze future diventano automaticamente movimenti alla data prevista.</li>
            <li>Gli arrotondamenti vengono distribuiti senza perdere centesimi.</li>
            <li>Categorie, tag e destinazioni di un acquisto multiplo vengono preservati in ogni rata.</li>
            <li>Un piano si modifica con la stessa scheda usata per crearlo, mantenendo parziali, acquisti per altre persone e condivisioni originali.</li>
            <li>Puoi modificare le date delle rate successive oppure eliminare il piano dall’intestazione del pagamento programmato.</li>
            <li>Dal menu della singola rata futura scegli <strong>Cambia conto</strong> per modificare solo il suo conto di addebito. Le altre rate e i movimenti già registrati restano invariati; il conto scelto viene mantenuto anche modificando il piano. Sono disponibili conti dello stesso ambito, personale o familiare, esclusi quelli Wellfare. Il cambio è una registrazione contabile: aggiorna il metodo di pagamento anche presso l’intermediario, se necessario.</li>
          </ul>
        </section>

        <section id="rimborsi" className="guide-chapter">
          <ChapterHeading number="07" title="Rimborsi e prestiti" icon={HandCoins} />
          <p>
            Dalla Bacheca puoi registrare un rimborso del debito familiare. In una famiglia
            con più persone l’app mostra i singoli creditori: puoi sceglierne uno o più,
            indicare importi diversi e selezionare i rispettivi conti di destinazione.
          </p>
          <div className="guide-note guide-note--green">
            <ArrowRightLeft aria-hidden="true" />
            <div>
              <strong>Tre modi per rimborsare</strong>
              <p>
                Se devi restituire una quota, premi <strong>Registra rimborso</strong> in Bacheca.
                In <strong>Modalità</strong> scegli il rimborso in denaro, la compensazione con un acquisto
                o la compensazione con un lavoro. Puoi indicare un acquisto anche mentre registri la spesa,
                per l’intero importo o per una singola voce dello scontrino.
              </p>
            </div>
          </div>
          <ul>
            <li>Seleziona <strong>Compensa con un lavoro</strong> e descrivi l’attività svolta. Indica il valore concordato con il creditore, entro il debito residuo. Se devi 200 € e avete valutato il taglio dell’erba 80 €, dopo la sua conferma restano da rimborsare 120 €. Il saldo dei conti bancari resta invariato.</li>
            <li>Ogni rimborso resta in attesa finché la controparte prevista per quella fase non lo conferma o rifiuta.</li>
            <li>Il destinatario può completare il proprio conto personale se non era visibile al pagatore.</li>
            <li>Per il rimborso tramite acquisto, il creditore sceglie la categoria: l’intero acquisto entra nelle sue statistiche e riduce il debito senza transitare da un conto.</li>
            <li>I rimborsi confermati possono essere corretti o annullati dall’autore, ma la rettifica diventa effettiva soltanto dopo la conferma reciproca.</li>
            <li>Lo storico indica esplicitamente richieste confermate o annullate e la data dell’ultima interazione; annullare un rimborso rimuove anche i movimenti contabili collegati per entrambe le parti.</li>
            <li>La sezione <strong>Rimborsi e prestiti</strong> separa quelli <strong>Attesi</strong> da quelli <strong>Dovuti</strong>.</li>
            <li><strong>Archivia</strong> nasconde dal tuo elenco un rimborso confermato o un prestito restituito per intero. I saldi restano invariati. Ritrovi le operazioni in <strong>Ricerca personalizzata</strong> per data o descrizione. Per i rimborsi familiari puoi richiedere l’annullamento dallo storico. Per i prestiti saldati e i rimborsi per acquisti ordinari puoi rimuovere la voce dal tuo storico personale.</li>
            <li>Se un rimborso è già annullato, <strong>Elimina</strong> lo rimuove dal tuo elenco senza modificare quello dell’altra persona.</li>
            <li>Un prestito sposta il capitale soltanto dopo la conferma del beneficiario e mostra sempre quanto resta da restituire.</li>
            <li>La restituzione può essere parziale, in denaro, tramite un acquisto catalogato dal prestatore oppure compensando un credito familiare realmente disponibile.</li>
            <li>La notifica viene inviata soltanto alla persona interessata e apre direttamente la conferma nel client Apple.</li>
          </ul>
        </section>

        <section id="contatti" className="guide-chapter">
          <ChapterHeading number="08" title="Contatti e acquisti per altri" icon={ContactRound} />
          <p>
            La sezione <strong>Contatti</strong> raccoglie automaticamente i membri delle
            tue famiglie e gli amici che accettano un invito. Un contatto non entra nella
            famiglia e non può vedere i suoi dati condivisi.
          </p>
          <ul>
            <li>Invita un amico tramite email, anche in occasione del primo acquisto fatto per lui.</li>
            <li>Nel nuovo movimento scegli “Acquisto per conto di un’altra persona” e indica il committente.</li>
            <li>Il tuo conto viene addebitato, ma la voce resta fuori dalle tue statistiche personali e familiari.</li>
            <li>Il destinatario conferma di avere ricevuto l’acquisto e sceglie la categoria con cui catalogarlo.</li>
            <li>Dopo la ricezione compare <strong>Emetti rimborso</strong>: il destinatario sceglie il proprio conto di origine e registra il pagamento.</li>
            <li>Infine chi aveva anticipato la spesa conferma l’incasso e sceglie il conto di destinazione; soltanto allora l’entrata viene contabilizzata.</li>
            <li>Seleziona un contatto per vedere i movimenti che lo coinvolgono e, quando sei l’autore, modificarli o eliminarli direttamente.</li>
            <li>Rimuovere un amico interrompe il collegamento ma conserva lo storico per entrambi.</li>
          </ul>
        </section>

        <section id="anagrafiche" className="guide-chapter">
          <ChapterHeading number="09" title="Categorie, beneficiari, mittenti e tag" icon={Tags} />
          <p>
            Le anagrafiche rendono ordinati movimenti, grafici e ricerche. Puoi crearle
            dalle rispettive pagine; categorie, beneficiari e mittenti possono essere
            aggiunti anche mentre registri o modifichi un movimento. Tutti i menu usano
            la stessa ricerca progressiva e propongono <strong>Aggiungi…</strong> quando la
            voce digitata non esiste.
          </p>
          <ul>
            <li>Le <strong>categorie</strong> alimentano importi e percentuali dei grafici mensili.</li>
            <li>Da una categoria di spesa o dalla pagina <strong>Budget</strong> puoi fissare, modificare o eliminare un limite mensile. La pagina riunisce tutti i budget e mostra la percentuale già utilizzata.</li>
            <li>I budget familiari conteggiano le quote condivise; dal 90% compare un avviso in Bacheca e l’eventuale eccedenza può essere sottratta dal mese successivo.</li>
            <li>I <strong>beneficiari</strong> indicano a chi hai pagato; i <strong>mittenti</strong> da chi hai ricevuto un’entrata.</li>
            <li>I <strong>tag</strong> collegano movimenti diversi e producono un bilancio dedicato; puoi assegnarne fino a tre al movimento e fino a tre a ogni voce di un acquisto multiplo.</li>
            <li>Seleziona una voce per vedere i relativi movimenti, il totale e la data dell’operazione più vecchia, con modifica ed eliminazione disponibili per l’autore.</li>
            <li>Puoi rinominare tutte le anagrafiche mantenendo aggiornati movimenti e rate.</li>
            <li>Quando elimini una categoria, un beneficiario o un mittente puoi riassegnare lo storico oppure lasciarlo senza classificazione; eliminando un tag viene rimosso il solo collegamento.</li>
          </ul>
        </section>

        <section id="famiglia" className="guide-chapter">
          <ChapterHeading number="10" title="Account, famiglie e privacy" icon={ShieldCheck} />
          <p>
            Seleziona il profilo per modificare nome, cognome, email e password e per
            gestire le famiglie. Puoi iniziare con la sola contabilità personale, creare
            più famiglie in seguito e avere un ruolo diverso in ciascuna.
          </p>
          <ul>
            <li>Dal profilo scegli <strong>Notifiche su questo dispositivo</strong> e premi <strong>Attiva notifiche</strong>. Autorizza il browser e invia una prova. Su iPhone e iPad aggiungi prima sKey alla schermata Home e aprila dall’icona. Ripeti su ciascun dispositivo. Gli avvisi delle ricorrenze arrivano fino a tre giorni prima della scadenza.</li>
            <li>Per personalizzare la <strong>Barra smartphone</strong>, apri il profilo in fondo al menu laterale. Scegli una voce per ciascuna delle quattro posizioni, da sinistra a destra. Se scegli una voce già presente, le due posizioni si scambiano.</li>
            <li>La scelta si salva nel tuo profilo. Puoi configurare la barra anche dal computer e ritrovarla sul telefono dopo la sincronizzazione. Per tornare alle quattro voci iniziali premi <strong>Ripristina barra predefinita</strong>.</li>
            <li>Gli amministratori possono rinominare la famiglia, invitare membri e reinviare o rimuovere inviti.</li>
            <li>L’amministratore può revocare l’accesso di un membro mantenendo invariati movimenti e quote storiche oppure eliminando i suoi record familiari e ricalcolando quelli rimasti. L’account personale del membro non viene cancellato.</li>
            <li>Chi riceve un invito sceglie esplicitamente se accettarlo o rifiutarlo.</li>
            <li>Lo spazio personale rimane unico passando fra le famiglie; ogni spazio condiviso conserva separatamente membri, conti e movimenti.</li>
            <li>I dati personali restano privati: vengono condivisi soltanto record familiari, nomi dei conti autorizzati e operazioni che coinvolgono un altro utente.</li>
            <li>L’amministratore può eliminare una famiglia conservando come personali i movimenti creati dai singoli membri oppure cancellando i dati condivisi.</li>
            <li>Prima di eliminare definitivamente l’account puoi esportare i dati in JSON, CSV o XML.</li>
            <li>Le modifiche vengono prima conservate in una coda locale e sincronizzate con retry automatico; l’indicatore in alto segnala dati in attesa e consente di riprovare manualmente.</li>
            <li>La console utenti è riservata all’amministratore globale della piattaforma e mostra soltanto iscrizione e attività essenziali, senza movimenti né dati contabili. Avvisi ed eliminazione automatica degli inattivi non sono ancora attivi.</li>
            <li>Esci dall’app dal pulsante <strong>Esci</strong> nel menù laterale.</li>
          </ul>
        </section>

        <section id="ricerca-report" className="guide-chapter">
          <ChapterHeading number="11" title="Ricerca e report" icon={SearchCheck} />
          <p>
            Per ritrovare una bolletta, imposta le date <strong>Dal</strong> e <strong>Al</strong>,
            scrivi “bolletta” in <strong>Parola da cercare</strong> e premi <strong>Cerca</strong>.
            sKey cerca nella descrizione e nei commenti. Puoi restringere i risultati per tipo,
            beneficiario o mittente, categoria e tag.
          </p>
          <ul>
            <li>Apri i tre punti accanto a un tuo movimento. Scegli <strong>Modifica</strong> per correggerlo oppure <strong>Elimina</strong> per cancellarlo dallo storico dopo la conferma.</li>
            <li>Con <strong>Duplica</strong> apri una copia con la data di oggi. Controlla importo, data e conto, poi premi <strong>Salva movimento</strong>. Se annulli, l’originale resta invariato e non viene creata alcuna copia.</li>
            <li>In <strong>Report per anno</strong> scegli l’anno e premi <strong>Crea report</strong> per vedere tutte le spese da gennaio a dicembre. Per filtrare le spese o cambiare le date usa <strong>Ricerca personalizzata</strong>.</li>
            <li>Per confrontare le spese mese per mese, scegli <strong>Crea report</strong> nei risultati, assegna un nome e premi <strong>Salva report</strong>. Quando riapri il report, sKey applica i filtri salvati allo storico aggiornato.</li>
            <li>Nel report, <strong>Elimina solo dal report</strong> esclude la voce dal calcolo e la conserva nello storico. <strong>Elimina completamente</strong> cancella il movimento anche dallo storico. Se elimini il report, i movimenti restano registrati.</li>
          </ul>
        </section>
      </div>
    </div>
  )
}

function ChapterHeading({
  number,
  title,
  icon: Icon,
}: {
  number: string
  title: string
  icon: typeof LayoutDashboard
}) {
  return (
    <header className="guide-chapter__heading">
      <span>{number}</span>
      <span className="guide-chapter__icon" aria-hidden="true"><Icon /></span>
      <h2>{title}</h2>
    </header>
  )
}
