# Piano tecnico Nocanty Private

## Backend esistente

La lettura di `package.json` nel repository GitHub `nocanty-ux/nocanty-professional-portfolio` conferma TanStack Start e la dipendenza `@supabase/supabase-js`. Non è stato possibile verificare percorsi dei client Supabase, migrazioni, policy RLS o configurazione Vercel. Nei due archivi della conversazione ci sono materiali per l’audit del sito e copertine. Per definire l’integrazione occorrono checkout aggiornato, inventario delle route e delle funzioni, schema e policy in sola lettura, configurazione ambienti e proprietari dei dati. Verificare in staging autenticazione, revoca, associazioni utente-società, servizi condivisibili e regressioni del sito pubblico. Conservare le evidenze e le decisioni nel repository privato.

## Prima implementazione locale

SQLite contiene `users`, `sessions`, `companies`, `memberships`, `contacts`, `coaching` e `audit`. Il server deriva l’identità dalla sessione e verifica l’appartenenza alla società a ogni richiesta. Il cliente può leggere e inviare il proprio percorso. L’amministratore può leggere i percorsi della società, approvare il passaggio di fase e creare o leggere contatti della società. Le transizioni concorrenti o ripetute vengono respinte quando lo stato atteso è cambiato. Gli aggiornamenti e il registro avvengono nella stessa transazione. Il profilo coach locale non ha assegnazioni operative.

| Metodo | Risorsa locale | Azione |
|---|---|---|
| POST | /api/login e /api/logout | Sessione locale |
| GET | /api/session | Profilo e società assegnate |
| GET / POST | /api/companies/{id}/contacts | Elenco o creazione di contatti |
| GET | /api/companies/{id}/coaching | Fasi e percorsi autorizzati |
| POST | /api/companies/{id}/coaching/submit | Invia la fase corrente per approvazione |
| POST | /api/companies/{id}/coaching/approve | Approva la fase corrente per il cliente indicato |

## Sequenza di sviluppo

| Incremento | Moduli e criteri di accettazione |
|---|---|
| Fondazioni | Dashboard, multisocietà, utenti e autorizzazioni. MFA, revoca, ruoli componibili per società, permessi per azione e risorsa, assegnazioni esplicite di progetti, audit. Collaudare letture e scritture incrociate tra società per dati, file, API e lavori in coda. |
| Coaching e vendite | CRM, coaching, mercati e micronicchie, business plan e progetti. Candidature, pipeline e assegnazioni. Configurare per cliente, progetto e fase accesso all’IA e approvazione del passaggio. Versionare analisi, fonti, scenari e revisioni. |
| Dati e IA | Knowledge Base, AI Control Center, crediti e AI Director. Distinguere fonti condivise, riservate e riferimenti esterni. Filtrare permessi prima del recupero dei documenti. Adattatori OpenAI, Anthropic e Google, configurazione per attività e fase, limiti e registrazione dei costi. Prenotare e consuntivare crediti con operazioni idempotenti, gestire errori e rimborsi. Briefing e proposte del Director soggetti a decisione umana. |
| Ecosistema | Laboratorio, investitori e manager. Tracciare idee, esperimenti, candidature, compatibilità e assegnazioni. Una condivisione esplicita abilita l’accesso al singolo progetto e può essere revocata. |
| Amministrazione | Preventivi, contratti, firme, fatture, pagamenti e agenda. Usare ambienti di prova dei fornitori e verificare webhook, riconciliazione e idempotenza. Conservare valute e cambi dei report consolidati. |
| Automazioni e marketing | Automation Studio con bozze, simulazione, eventi, condizioni, agenti, limiti e approvazioni. Marketing Center con campagne, contenuti, funnel, acquisizione, SEO, analytics e autorizzazione per pubblicazioni e modifiche di budget. |
| Meeting | Videoconferenza interna tramite WebRTC gestito e collegamenti Zoom, Google Meet e Teams. Consenso esplicito prima di registrare, autorizzazioni specifiche per file e trascrizioni, approvazione dei verbali e delle attività proposte. |
| Academy | Flag disattivato lato server. Verificare che corsi, iscrizioni, materiali e accessi diretti restino disabilitati. |

Per il backend finale, ogni risorsa riservata deve avere una società e, quando previsto, un progetto. Definire un controllo di accesso riutilizzabile per API, database, archiviazione e processi in coda. Elaborare le operazioni esterne dopo il commit con identificatori idempotenti. Le credenziali dei provider sono disponibili solo al server. L’applicazione usa l’identità Nocanty, senza white label.

Il prototipo visuale degli altri moduli mostra sezioni e dati etichettati come esempi. La sandbox SQLite è dedicata al collaudo locale. L’ambiente di staging per le integrazioni reali va configurato dopo il completamento della verifica del backend esistente.

## Pannello del sito nell'area privata (3 dicembre 2026)
- Articoli (`blog_posts`), messaggi (`contact_messages`), laboratorio (`lab_projects`) e post social (`social_posts`) si gestiscono da qui, con lettura e scrittura dirette via REST sulle tabelle del sito.
- Nessuna funzione nuova nel database: le policy esistenti concedono queste tabelle solo a chi ha `has_role(..., 'admin')`, cioè lo stesso utente amministratore dell'area privata.
- Restano sul sito (server Vercel di nocanty.com) il giro del lunedì, la scrittura dell'IA, l'uscita programmata e l'invio delle email.
- Regole pure in `site-helpers.js` (test in `site-helpers.test.js`), interfaccia in `site-panel.js`.
