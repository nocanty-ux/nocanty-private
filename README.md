# Nocanty Private

Prototipo italiano per l’applicazione separata destinata a `private.nocanty.com`. L’ingresso principale è `index.html`, con lo stesso accesso di `supabase.html`. Dopo l’autenticazione il menu e la dashboard seguono il ruolo assegnato in Supabase. Il vecchio prototipo con dati di esempio è disponibile in `demo.html`. L’Academy mostra lo stato disattivato. Le due viste sono esempi di interfaccia e il selettore serve solo a confrontarle.

Il prototipo usa nero, rame e avorio, con tema chiaro selezionabile. Il layout deriva dalle descrizioni recuperate dalla conversazione. I due mockup originali della dashboard dovranno essere forniti per il confronto visivo.

## Collaudo locale

Richiede Node.js 24. Apri un terminale nella cartella del progetto ed esegui:

```sh
node --test
printf '%s' 'Demo-locale-admin-123' | node server.js seed admin@example.test admin 1
printf '%s' 'Demo-locale-cliente-123' | node server.js seed cliente@example.test client 1
printf '%s' 'Demo-locale-admin-123' | node server.js seed admin@example.test admin 2
node server.js
```

Apri **http://127.0.0.1:4173** e scegli **Collaudo locale**. Usa esclusivamente account `@example.test` e dati fittizi. Il server ascolta sull’interfaccia locale. Si può impostare una porta diversa con `NOCANTY_PORT` e un file database diverso con `NOCANTY_DB`.

1. Accedi come amministratore, crea un contatto CRM nella società 1 e verifica che sia assente dalla società 2.
2. Accedi come cliente e invia la prima fase in revisione.
3. Accedi come amministratore nella società 1, approva la fase, quindi accedi come cliente per vedere la seconda.
4. Ripeti fino a completare le sei fasi. L’azione richiede invio e approvazione in ordine.

Le API locali implementano accesso e uscita, sessioni, appartenenze societarie, separazione dei contatti CRM, invio e approvazione delle sei fasi e registro interno delle modifiche. La procedura di test esercita le richieste sul gestore HTTP in memoria. Il browser e la connessione al server locale vanno collaudati sulla macchina di lavoro.

Per lo stato degli altri moduli consulta [il piano tecnico](PIANO-TECNICO.md). Le istruzioni operative per proseguire sono in [AGENTS.md](AGENTS.md).

## Dashboard con Supabase

La voce **Area riservata** apre `supabase.html`. Questa pagina usa Supabase Auth e le quattro funzioni `public.nocanty_private_*` della migrazione dashboard. La dashboard richiede un utente Supabase Auth e almeno una relativa assegnazione in `nocanty_private.memberships`. Il profilo e la società arrivano dal database. Il CRM è disponibile agli amministratori e il cliente può inviare le proprie fasi per revisione.

Per il collaudo in browser serve un'anteprima privata su HTTPS con questi file. La sessione del browser è in memoria: ricaricare la pagina richiede un nuovo accesso. Il file di configurazione contiene la chiave pubblicabile Supabase. Il percorso dimostrativo locale descritto sopra usa credenziali diverse.

Per provare i flussi in sequenza, assegnare in una società di collaudo un amministratore e un cliente già presenti in Supabase Auth, creare il percorso del cliente, quindi accedere nei due ruoli. Verificare anche l’assenza di accesso da una società estranea. Le assegnazioni vanno autorizzate esplicitamente e il sito pubblico usa le proprie tabelle e impostazioni.

### Scheda «La micronicchia»

Nella fase 2 il cliente può salvare anche una bozza parziale, riaprirla dopo l’accesso e inviarla compilando entrambi i campi. L’amministratore legge la scheda inviata e può approvarla oppure richiedere una modifica con un commento. Il cliente vede l’ultimo commento, modifica il lavoro e lo reinvia. La revisione numerica protegge da aggiornamenti contemporanei. La migrazione incrementale è nocanty-private-micronicchia.sql. Il flusso è stato verificato sul database in una transazione annullata.

### Fase 3 · La soluzione

Il cliente descrive il problema concreto della micronicchia e la soluzione proposta, indicando come verificarne l’efficacia. Può salvare una bozza parziale. L’invio richiede entrambi i campi. Il coach può approvare oppure richiedere una modifica con un commento. Dopo l’approvazione si apre la fase 4. La migrazione nocanty-private-soluzione.sql segue quella della micronicchia.

### Fase 4 · La struttura

La scheda raccoglie persone, strumenti e risorse, poi le attività da avviare con i rispettivi responsabili. Il cliente può salvare una bozza parziale. Per inviare il lavoro al coach occorre completare entrambi i campi. Il coach può chiedere modifiche oppure approvare il passaggio alla fase 5. Applicare nocanty-private-struttura.sql dopo la migrazione della soluzione.

### Fase 5 · Il metodo commerciale

La scheda raccoglie i canali per raggiungere i clienti, l’offerta e i passaggi dalla prima richiesta alla vendita, con la misurazione dei risultati. Sono disponibili bozza parziale, invio, commento del coach, reinvio e approvazione verso la fase 6. Applicare nocanty-private-commerciale.sql dopo la migrazione della struttura.

### Fase 6 · La mentalità in azione

La scheda raccoglie azioni, scadenze e responsabilità, poi verifica dei progressi e gestione di ostacoli e correzioni. Il coach può richiedere modifiche oppure usare «Approva e completa il percorso». Dopo l’approvazione la dashboard mostra «Percorso completato». Il valore tecnico 7 rappresenta il completamento delle sei fasi. Applicare nocanty-private-mentalita.sql dopo la migrazione commerciale.


## Struttura completa dell’area riservata

La versione attuale include menu con ricerca dei moduli, società attiva, ruolo e account, dashboard con dati Supabase, navigazione dei 22 moduli per amministratore e un insieme ridotto per cliente. Le sezioni prive di API sono contrassegnate «Da implementare». Academy è disattivata. Per il CRM sono operativi elenco, ricerca e aggiunta dei contatti. Per il coaching sono conservati i flussi collaudati. Le modifiche non salvate nelle schede chiedono conferma prima di cambiare pagina o uscire.

La navigazione è controllata in area-structure.js. I controlli del database continuano a essere l’autorità per leggere o modificare dati. Questo aggiornamento aggiunge la struttura delle interfacce. Le integrazioni, i moduli IA e i servizi esterni seguono il piano tecnico. Le sessioni rimangono in memoria e richiedono un nuovo accesso dopo il ricaricamento.

Verificati con dati isolati di collaudo nel browser il menu su schermo piccolo, la navigazione desktop, le schede IA, la vista cliente e il suo editor coaching. Eseguiti i cinque test automatici del pacchetto. La prova con gli account reali dopo la pubblicazione va eseguita dall’utente.

## Pubblicazione Vercel

Progetto Nocanty/nocanty-private, distinto dal progetto del sito pubblico. Indirizzo disponibile su Internet: https://nocanty-private.vercel.app. Ingresso alternativo /supabase. L’accesso ai dati richiede Supabase Auth e l’assegnazione alla società.

Il sottodominio https://private.nocanty.com è attivo. Il record A private su SiteGround punta a 76.76.21.21. Il 2 dicembre 2026 sono stati verificati risoluzione DNS, certificato HTTPS, reindirizzamento automatico da HTTP a HTTPS e caricamento della pagina di accesso e dei file della nuova area riservata.

La distribuzione usa Build Output API v3 con soli asset browser in .vercel/output/static. Sono configurati no-store, noindex e una Content Security Policy che permette le richieste al progetto Supabase configurato. Database locali, test e documenti sono esclusi dalla distribuzione. Il codice è nel repository GitHub nocanty-ux/nocanty-private. `node build.mjs` copia in dist/ i soli file del browser; intestazioni e reindirizzamenti sono in vercel.json.
