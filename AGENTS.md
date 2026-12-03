# Istruzioni Codex per Nocanty Private

- Lavora sull’applicazione privata separata. Usa il repository del sito pubblico esclusivamente in lettura per la verifica delle integrazioni. Mantieni il brand proprietario Nocanty e l’Academy disattivata.
- Prima di collegare un servizio reale verifica repository, ambiente di staging, schema, policy di accesso, segreti lato server, confini dei dati e impatto sul sito pubblico. Registra l’architettura verificata in PIANO-TECNICO.md.
- Porta avanti un incremento funzionante per volta, seguendo i criteri del piano tecnico. Usa le sei fasi di catalog.js come riferimento dei nomi e dell’ordine. Verifica il comportamento attraverso le normali interfacce cliente e amministratore.
- Conserva una distinzione visibile fra interfacce dimostrative e operazioni collegate alle API. Usa esclusivamente dati fittizi nel prototipo e in collaudo.
- Esegui node --test per il pacchetto locale e aggiungi verifiche d’integrazione per i nuovi flussi e le regressioni. Prova i ruoli con società diverse, i rifiuti per accesso diretto, la revoca, e le operazioni ripetute o concorrenti.
- Valida i due mockup originali quando disponibili. Verifica su desktop e mobile prima del rilascio. Distribuisci solo funzionalità che hanno superato il collaudo in staging e documenta l’attivazione e il ripristino. Mantieni fuori dal pacchetto database locali e credenziali.
