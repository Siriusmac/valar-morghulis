# Recuperare un conto familiare eliminato con storico conservato

La migrazione 20261225212000 richiede la 20261225210000. Installa una funzione
per il proprietario del database e non importa automaticamente alcun ID.
Le eliminazioni successive con `keep` sono già coperte dalla 20261225210000.

## Quali prove usare

La vecchia `delete_family_account` cancellava la riga di `public.accounts` e
rimuoveva il conto dagli snapshot. Lo schema versionato non contiene un
registro delle eliminazioni con famiglia, ambito e strategia. I riferimenti in
`family_shared_records` possono indicare anche conti personali. Gli snapshot
`family_user_app_data` e `user_app_data` dipendono dal client. La pubblicazione
di un conto personale per i rimborsi non lo rende familiare. Nessuna di queste
fonti, neppure l'assenza del conto attivo, giustifica da sola il recupero.

1. Un operatore autorizzato verifica provenienza, integrità, ambiente e data del
   backup precedente alla cancellazione, ripristinato in isolamento. Cercare
   per ID con parametri associati, senza esportare l'intera tabella.

   ```sql
   select family_id, id, scope from public.accounts where id = $1;
   ```

2. Esigere una riga con `scope = 'family'` e famiglia certa. Confrontare le
   copie disponibili per escludere riuso dell'ID o cambi di ambito. Verificare
   anche la conservazione con una traccia attendibile della scelta `keep`
   oppure copie immediatamente prima e dopo l'operazione che dimostrino
   continuità degli stessi record collegati nella stessa famiglia. In caso di
   lacune, collisioni con conti personali o dubbi fermarsi. Non ricostruire
   ID da nomi, importi, UUID mancanti o dichiarazioni degli utenti.
3. Preparare una copia di sicurezza dello stato corrente e provare su un
   ripristino isolato. Non inviare dati a client, ticket o log. Annotare
   soltanto esito e conteggio. Usare una sessione amministrativa dedicata,
   senza pool, con parametri protetti e senza registrazione dei valori.

## Anteprima e applicazione

La funzione è `SECURITY INVOKER` in uno schema riservato. Non concedere
privilegi a client o servizi. L'operatore attesta la prova nella tabella
temporanea. Il database non può autenticare il backup o verificare la
strategia storica in autonomia.

Eseguire per un solo conto alla volta. I segnaposto sono parametri del driver.
Caricare tutte le righe pertinenti delle copie verificate senza scartare
discordanze. Usare `true` per il quarto parametro solo a verifica completata.

```sql
begin isolation level read committed;
set local lock_timeout = '2s';
create temp table verified_account_history (
  family_id uuid not null, id uuid not null, scope text not null,
  kept_history boolean not null
) on commit drop;

-- Ripetere per ogni prova. $1, $2 e $3 provengono dalla riga del backup.
insert into pg_temp.verified_account_history values ($1, $2, $3, $4);
select skey_recovery.recover_account($1, $2);
rollback;
```

Solo con esito `ready`, ripetere la preparazione in una breve finestra senza
scritture, rieseguire l'anteprima e, prima del rollback, chiamare nella stessa
transazione con gli stessi parametri di famiglia e conto

```sql
select skey_recovery.recover_account($1, $2, true);
select skey_recovery.recover_account($1, $2);
```

Sostituire il rollback finale con `commit` solo dopo `restored` seguito da
`already_archived` e verifica dei saldi attesi in sessione riservata.
La funzione ripete i controlli sotto lock di famiglia e blocca brevemente le
scritture sulle quattro tabelle controllate. In caso di contesa o errore fare
rollback e ripartire dall'anteprima. `already_archived` iniziale non richiede
interventi. Per `invalid`, `unverified`, `conflict` o `no_history` annullare
senza forzare. Restano esclusi anche i casi con soli riferimenti privati.
Vengono inseriti soltanto i due UUID nell'archivio con le policy esistenti.

## Collaudo

`scripts/test-recover-archived-family-accounts.sql` richiede un PostgreSQL
vuoto e isolato con asserzioni PL/pgSQL abilitate. Crea ruoli e dati sintetici
in una transazione conclusa da rollback. Non eseguirlo su un database reale.
