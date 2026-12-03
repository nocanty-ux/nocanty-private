// Each entry supplies useful sections for the first navigation release.
const areaSections = {
 coaching: [
  ['Percorso', 'Il percorso in 6 fasi di chi ha un’idea da valutare.', []],
  ['Laboratorio del sito', 'Le idee presentate nella pagina Laboratorio di nocanty.com.', []]
 ],
 iscritti: [
  ['Iscritti', 'Ogni persona una volta sola, con le liste a cui è iscritta e da dove arriva.', ['Nome ed email', 'Liste', 'Provenienza']]
 ],
 academy: [
  ['Iscritti', 'Chi segue i corsi dell’Academy.', ['Persona', 'Corso', 'Pagamento']],
  ['Avanzamento', 'A che punto è ciascuno.', ['Lezioni completate', 'Ultimo accesso', 'Promemoria']]
 ],
 contabilita: [
  ['Idee da valutare', 'Pagamenti del percorso in 6 fasi.', ['Persona', 'Metodo: Stripe o bonifico', 'Stato']],
  ['Academy', 'Pagamenti dei corsi.', ['Persona', 'Corso', 'Stato']],
  ['Crediti IA', 'Pacchetti di crediti acquistati.', ['Persona', 'Pacchetto', 'Stato']]
 ],
 marketing: [
  ['Resoconto', 'Capire in 10 secondi se il marketing va.', ['Stato', 'Aspetta te', 'Agente di controllo']]
 ],
 'mk-ia': [
  ['Impostazioni', 'Pubblico Imprenditori: chi decide giorni e orari, obiettivi, limiti e indicazioni per l’IA.', ['Interruttore', 'Calendario unico', 'Obiettivi e limiti']]
 ],
 'mk-ia-academy': [
  ['Impostazioni', 'Pubblico Academy: chi decide giorni e orari, obiettivi, limiti e indicazioni per l’IA.', ['Interruttore', 'Calendario unico', 'Obiettivi e limiti']]
 ],
 contenuti: [
  ['Da approvare', 'Tutto ciò che aspetta il tuo sì, giorno per giorno.', ['Contenuto', 'Canale e orario', 'Approva o scarta']],
  ['Articoli del blog', 'Gli articoli di nocanty.com.', ['Titolo', 'Stato', 'Uscita']],
  ['Post social', 'Il calendario dei post, come usciranno.', ['Post', 'Canale', 'Stato']],
  ['Newsletter', 'Le newsletter preparate dall’IA o scritte da te.', ['Oggetto', 'Destinatari con consenso', 'Prova']],
  ['Email automatiche', 'Le email che partono da sole quando succede qualcosa.', ['Evento', 'Testo', 'Interruttore']]
 ],
 gruppi: [
  ['Da pubblicare', 'Post approvati per i gruppi dove si pubblica a mano.', ['Gruppo', 'Testo', 'Copia e apri']],
  ['Trovati dall’IA', 'Gruppi nuovi sul tema, proposti dall’IA ogni settimana.', ['Gruppo', 'Piattaforma', 'Accetta o scarta']],
  ['Gruppi', 'I gruppi e lo stato del contatto.', ['Gruppo', 'Stato', 'Regole']],
  ['Collegati', 'Gruppi e canali Telegram dove il bot pubblica da solo.', ['Canale', 'Iscritti', 'Iscrizioni portate']]
 ],
 risultati: [
  ['Panoramica', 'Chi arriva, da dove, e chi si iscrive.', ['Visite', 'Iscrizioni', 'Provenienza']],
  ['Statistiche', 'Numeri del periodo scelto.', ['Visite', 'Iscrizioni', 'Visite per iscrizione']],
  ['Chi paga', 'Da dove arriva chi paga: si accende con i pagamenti.', ['Fonte', 'Paganti', 'Incasso']],
  ['Google', 'Search Console e Analytics.', ['Ricerche', 'Clic', 'Posizione']]
 ],
 'mk-impostazioni': [
  ['Regole per i contenuti', 'Linee editoriali per pubblico e parole vietate.', ['Linee editoriali', 'Parole vietate', 'Mittenti']],
  ['Formati dei post', 'Modelli grafici e regole per ogni social.', ['Modelli', 'Formato', 'Hashtag e invito']],
  ['Canali social', 'Profili collegati, pubblico e lingue.', ['Profilo', 'Pubblico', 'Stato']],
  ['Gruppi Telegram e altri', 'Il bot Telegram e le piattaforme a mano.', ['Bot', 'Gruppi', 'Piattaforme']]
 ],
 ia: [
  ['Lavori', 'Quale IA fa ogni lavoro, quanto può spendere e quanto ha speso.', ['Lavoro', 'Modello', 'Limite di spesa']],
  ['Crediti', 'Crediti assegnati e consumati dalle persone.', ['Persona', 'Usati', 'Restano']],
  ['Riepilogo del giorno', 'Ogni mattina l’IA ti dice cosa fare.', ['Schede da rivedere', 'Messaggi', 'Contenuti in scadenza']]
 ],
 corsi: [
  ['Corsi', 'I corsi dell’Academy.', ['Titolo', 'Prezzo', 'Iscritti']],
  ['Lezioni', 'Le lezioni di ogni corso.', ['Lezione', 'Materiali', 'Pubblicazione']]
 ],
 meeting: [
  ['Incontri', 'Incontri con chi segue il percorso e lezioni dal vivo.', ['Partecipanti', 'Data e ora', 'Collegamento']],
  ['Consensi', 'Consenso prima di registrare.', ['Partecipanti', 'Finalità', 'Consenso']]
 ],
 messaggi: [
  ['Messaggi', 'I messaggi del modulo contatti di nocanty.com.', ['Mittente', 'Oggetto', 'Letto']]
 ],
 agenda: [
  ['Agenda', 'Gli spazi che apri qui si prenotano dal sito.', ['Giorno e ora', 'Prenotato da', 'Google Calendar']]
 ],
 documenti: [
  ['Documenti', 'Materiali per chi segue il percorso.', ['File', 'Versione', 'Accessi']]
 ],
 kb: [
  ['Knowledge Base', 'Libri, metodo e regole usati dall’IA.', ['Fonte', 'Usata da', 'Attiva']]
 ],
 permessi: [
  ['Ruoli', 'Chi entra nell’area e cosa vede.', ['Persona', 'Ruolo', 'Accessi']]
 ]
};
function visibleAreaModules(role, catalog, clientIds) {
 if (role === 'admin') return catalog;
 if (role === 'client') return catalog.filter(([id]) => clientIds.has(id));
 return catalog.filter(([id]) => ['dashboard', 'documenti', 'agenda', 'meeting'].includes(id));
}
function resolveAreaModule(hash, visible) {
 const id = hash.replace(/^#/, '');
 return visible.find(entry => entry[0] === id) || visible[0];
}
if (typeof module !== 'undefined') module.exports = {areaSections, visibleAreaModules, resolveAreaModule};
