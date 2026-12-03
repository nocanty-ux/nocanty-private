// Each entry supplies useful sections for the first navigation release.
const areaSections = {
 societa: [
  ['Società accessibili', 'I contesti aziendali a cui il tuo account è assegnato.', ['Nome della società', 'Ruolo assegnato']],
  ['Report consolidati', 'Riunire i risultati delle società autorizzate.', ['Periodo e valuta', 'Ricavi e costi', 'Cambi applicati']]
 ],
 permessi: [
  ['Collaboratori', 'Organizzare il gruppo di lavoro per società.', ['Utente', 'Società', 'Ruoli e assegnazioni']],
  ['Ruoli e accessi', 'Definire le operazioni consentite sulle risorse.', ['Permessi per modulo', 'Progetti assegnati', 'Revoca degli accessi']],
  ['Sicurezza', 'Controllare gli accessi e le operazioni sensibili.', ['Autenticazione a due fattori', 'Sessioni', 'Registro delle operazioni']]
 ],
 crm: [
  ['Contatti', 'Anagrafiche della società selezionata.', ['Nome del contatto']],
  ['Candidature', 'Raccogliere e valutare le richieste di collaborazione.', ['Profilo e obiettivi', 'Valutazione', 'Responsabile']],
  ['Pipeline', 'Seguire le opportunità dal primo contatto alla proposta.', ['Opportunità', 'Fase commerciale', 'Prossima attività']]
 ],
 mercati: [
  ['Ricerche', 'Valutare il mercato e la domanda esistente.', ['Mercato di riferimento', 'Domanda e spesa', 'Ipotesi da verificare']],
  ['Micronicchie', 'Confrontare i segmenti e scegliere cosa approfondire.', ['Segmento', 'Esigenze specifiche', 'Criteri di scelta']],
  ['Fonti', 'Documentare le evidenze utilizzate nelle analisi.', ['Fonte e data', 'Evidenza', 'Attendibilità']]
 ],
 piani: [
  ['Business plan', 'Riunire la strategia e il modello economico del progetto.', ['Offerta', 'Modello di ricavo', 'Risorse e costi']],
  ['Scenari', 'Confrontare ipotesi economiche e operative.', ['Ipotesi', 'Flussi di cassa', 'Punto di pareggio']],
  ['Revisioni', 'Conservare le versioni e le osservazioni del coach.', ['Versione', 'Commenti', 'Approvazione']]
 ],
 laboratorio: [
  ['Idee', 'Raccogliere le idee imprenditoriali da esplorare.', ['Idea', 'Mercato', 'Obiettivo']],
  ['Esperimenti', 'Definire prove concrete per verificare le ipotesi.', ['Ipotesi', 'Esperimento', 'Risultato']],
  ['Progetti', 'Trasformare le idee validate in iniziative operative.', ['Progetto', 'Società', 'Responsabile']]
 ],
 investitori: [
  ['Candidature', 'Valutare i profili degli investitori.', ['Profilo', 'Interessi', 'Disponibilità']],
  ['Opportunità', 'Associare interessi e progetti compatibili.', ['Progetto', 'Criteri di compatibilità', 'Valutazione']],
  ['Condivisioni', 'Gestire l’accesso ai singoli progetti.', ['Materiali condivisi', 'Autorizzazioni', 'Revoca']]
 ],
 manager: [
  ['Profili', 'Raccogliere competenze ed esperienze dei manager.', ['Esperienza', 'Competenze', 'Disponibilità']],
  ['Assegnazioni', 'Affidare ruoli operativi nei progetti autorizzati.', ['Progetto', 'Responsabilità', 'Obiettivi']]
 ],
 progetti: [
  ['Progetti', 'Seguire le iniziative della società.', ['Obiettivo', 'Responsabile', 'Avanzamento']],
  ['Attività', 'Organizzare il lavoro e le responsabilità.', ['Attività', 'Assegnatario', 'Scadenza']],
  ['Traguardi', 'Verificare i risultati attesi.', ['Traguardo', 'Evidenza', 'Approvazione']]
 ],
 documenti: [
  ['Documenti', 'Raccogliere i materiali per società e progetto.', ['File', 'Versione', 'Accessi']],
  ['Knowledge Base', 'Organizzare le fonti autorizzate per il lavoro e l’IA.', ['Metodo e materiali condivisi', 'Conoscenza riservata', 'Fonti esterne']],
  ['Revisioni', 'Controllare aggiornamenti e validità delle fonti.', ['Versioni', 'Responsabile', 'Attivazione delle fonti']]
 ],
 contratti: [
  ['Preventivi', 'Preparare e seguire le proposte commerciali.', ['Cliente', 'Servizi', 'Condizioni']],
  ['Contratti', 'Gestire documenti e revisioni contrattuali.', ['Controparte', 'Versione', 'Stato']],
  ['Firme', 'Seguire le richieste di firma.', ['Firmatari', 'Provider', 'Esito']]
 ],
 fatture: [
  ['Fatture', 'Organizzare fatture e scadenze della società.', ['Documento', 'Valuta e importo', 'Scadenza']],
  ['Pagamenti', 'Riconciliare gli incassi.', ['Transazione', 'Documento associato', 'Esito']],
  ['Report', 'Esaminare ricavi, incassi e scaduti.', ['Periodo', 'Valute', 'Riconciliazione']]
 ],
 agenda: [
  ['Agenda', 'Organizzare incontri e scadenze.', ['Appuntamento', 'Partecipanti', 'Data e ora']],
  ['Comunicazioni', 'Seguire le conversazioni autorizzate.', ['Destinatari', 'Oggetto', 'Storico']]
 ],
 meeting: [
  ['Incontri', 'Preparare le riunioni interne ed esterne.', ['Partecipanti', 'Sala o piattaforma', 'Ordine del giorno']],
  ['Consensi', 'Raccogliere i consensi per registrazione e trascrizione.', ['Partecipanti', 'Finalità', 'Consenso']],
  ['Verbali', 'Rivedere decisioni e attività emerse.', ['Trascrizione', 'Decisioni', 'Azioni da approvare']]
 ],
 ia: [
  ['Provider', 'Configurare i fornitori IA autorizzati.', ['OpenAI', 'Anthropic', 'Google']],
  ['Modelli e assistenti', 'Scegliere gli strumenti per ciascuna attività.', ['Modello', 'Istruzioni', 'Fonti e strumenti autorizzati']],
  ['Budget', 'Controllare limiti e consumi.', ['Budget per società', 'Limiti per utente', 'Costi registrati']]
 ],
 crediti: [
  ['Saldo', 'Consultare i crediti assegnati e disponibili.', ['Crediti assegnati', 'Prenotati', 'Disponibili']],
  ['Movimenti', 'Verificare assegnazioni, consumi e rimborsi.', ['Operazione', 'Consumo', 'Saldo risultante']],
  ['Pacchetti', 'Organizzare le offerte di crediti IA.', ['Crediti inclusi', 'Prezzo', 'Condizioni']]
 ],
 automazioni: [
  ['Flussi', 'Definire eventi, condizioni e azioni.', ['Evento', 'Condizione', 'Azione']],
  ['Agenti', 'Configurare gli assistenti operativi.', ['Istruzioni', 'Strumenti', 'Budget e autonomia']],
  ['Approvazioni', 'Rivedere le azioni che richiedono una decisione.', ['Proposta', 'Responsabile', 'Esito']],
  ['Registro', 'Seguire esecuzioni ed errori.', ['Esecuzione', 'Operazioni', 'Esito e tentativi']]
 ],
 marketing: [
  ['Campagne', 'Organizzare campagne e canali di acquisizione.', ['Pubblico', 'Canale', 'Budget e approvazione']],
  ['Contenuti', 'Preparare testi e materiali da revisionare.', ['Bozza', 'Revisione', 'Calendario editoriale']],
  ['Funnel', 'Progettare i percorsi dal primo contatto alla vendita.', ['Landing page', 'Lead magnet', 'Sequenza']],
  ['Risultati', 'Valutare conversioni e costi dei canali.', ['Conversioni', 'Costo di acquisizione', 'Confronti']]
 ],
 academy: [
  ['Academy', 'Attivazione prevista in una fase futura.', ['Corsi', 'Classi', 'Partecipanti']]
 ],
 director: [
  ['Briefing', 'Riunire priorità e criticità delle attività autorizzate.', ['Società', 'Progetti', 'Scadenze']],
  ['Decisioni', 'Rivedere le proposte che richiedono il tuo intervento.', ['Proposta', 'Fonti', 'Decisione']],
  ['Opportunità', 'Valutare i suggerimenti strategici.', ['Opportunità', 'Evidenze', 'Prossimi passi']]
 ]
};
function visibleAreaModules(role, catalog, clientIds) {
 if (role === 'admin') return catalog;
 if (role === 'client') return catalog.filter(([id]) => clientIds.has(id));
 return catalog.filter(([id]) => ['dashboard', 'coaching', 'documenti', 'agenda', 'meeting'].includes(id));
}
function resolveAreaModule(hash, visible) {
 const id = hash.replace(/^#/, '');
 return visible.find(entry => entry[0] === id) || visible[0];
}
if (typeof module !== 'undefined') module.exports = {areaSections, visibleAreaModules, resolveAreaModule};
