# Come si aggiorna SteadyPost in questo progetto

- Versione installata: `STEADYPOST-VERSIONE`. Valori dei segnaposto: `steadypost-valori.json`.
- Pannello: la sezione Marketing è dentro l'area riservata. Dal pacchetto si copiano solo i file del marketing (src/pages/dashboard/admin/marketing, src/components/admin, src/lib, src/components/AiutoPagina.jsx, public/guida, api/slide.js) con i segnaposto sostituiti. NON si copiano: src/context/AuthContext.jsx, src/lib/permessi.js, src/lib/supabase.js, src/components/layout/AdminLayout.jsx, src/routes/index.jsx, src/index.css (sono uniti a mano con l'area riservata: se il pacchetto li cambia, si riporta la modifica dentro i file di Nocanty).
- Funzioni: si copiano in supabase/functions/mkt-* (compito.ts rigenerato con installatore/genera-compito-ia.py prima di sostituire i segnaposto). Al push su main le pubblica `.github/workflows/pubblica-funzioni.yml` (aggiungere le funzioni nuove alla lista).
- Database: i file nuovi di database/aggiornamenti/ si mettono in supabase/aggiornamenti-steadypost/ (con i segnaposto sostituiti). Al push su main li applica `.github/workflows/applica-sql.yml`, solo quelli aggiunti in quel commit, in ordine di nome.
- Prima del push: `npm run build`, `python3 <pacchetto>/installatore/controlla-pannello.py --progetto .` e il controllo esbuild delle funzioni.
- Escluse le funzioni mkt-pubblicita e mkt-whatsapp (non installate).

## Correzioni fatte qui e non ancora nel pacchetto
- 5/12/2026, mkt_giro(): la chiamata a mkt-pubblica-social non aveva timeout (5 secondi di default) e Allarmi segnava «Rotto» anche quando i post uscivano. Aggiunto `timeout_milliseconds := 120000`. Se un aggiornamento riscrive mkt_giro() senza questa correzione, va rimessa.
- 5/12/2026, mkt-pubblica-social: su Facebook il carosello usciva con la sola prima immagine. Ora carica tutte le immagini (published=false) e pubblica un post con attached_media. Se un aggiornamento riscrive la funzione senza questa correzione, va rimessa.
- 5/12/2026, Facebook: i caroselli escono come Reel (le pagine non possono pubblicare via API un carosello che si scorre). Il video lo crea /api/reel sul pannello (ffmpeg-static) dalle slide; mkt-pubblica-social usa video_reels (start → rupload con file_url → finish). Se un aggiornamento riscrive la funzione facebook(), va rimesso.
