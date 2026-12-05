# Come si aggiorna SteadyPost in questo progetto

- Versione installata: `STEADYPOST-VERSIONE`. Valori dei segnaposto: `steadypost-valori.json`.
- Pannello: la sezione Marketing è dentro l'area riservata. Dal pacchetto si copiano solo i file del marketing (src/pages/dashboard/admin/marketing, src/components/admin, src/lib, src/components/AiutoPagina.jsx, public/guida, api/slide.js) con i segnaposto sostituiti. NON si copiano: src/context/AuthContext.jsx, src/lib/permessi.js, src/lib/supabase.js, src/components/layout/AdminLayout.jsx, src/routes/index.jsx, src/index.css (sono uniti a mano con l'area riservata: se il pacchetto li cambia, si riporta la modifica dentro i file di Nocanty).
- Funzioni: si copiano in supabase/functions/mkt-* (compito.ts rigenerato con installatore/genera-compito-ia.py prima di sostituire i segnaposto). Al push su main le pubblica `.github/workflows/pubblica-funzioni.yml` (aggiungere le funzioni nuove alla lista).
- Database: i file nuovi di database/aggiornamenti/ si mettono in supabase/aggiornamenti-steadypost/ (con i segnaposto sostituiti). Al push su main li applica `.github/workflows/applica-sql.yml`, solo quelli aggiunti in quel commit, in ordine di nome.
- Prima del push: `npm run build`, `python3 <pacchetto>/installatore/controlla-pannello.py --progetto .` e il controllo esbuild delle funzioni.
- Escluse le funzioni mkt-pubblicita e mkt-whatsapp (non installate).
