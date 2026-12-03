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
  ['Console', 'Cosa succede oggi e nei prossimi 7 giorni, e quanti contenuti fare.', ['Limiti della settimana', 'Calendario', 'Flusso']],
  ['Da approvare', 'Tutto ciò che l’IA ha scritto e aspetta il tuo sì.', ['Contenuto', 'Canale e orario', 'Approva, correggi o scarta']],
  ['Newsletter', 'Le newsletter inviate e programmate.', ['Oggetto', 'Destinatari con consenso', 'Aperture e clic']],
  ['Email automatiche', 'Le email che partono da sole quando succede qualcosa.', ['Evento', 'Testo', 'Interruttore']],
  ['Social e gruppi', 'Canali collegati e gruppi dove pubblicare a mano.', ['Canale', 'Collegamento', 'Post da pubblicare']],
  ['Risultati', 'Chi arriva, da dove, e chi si iscrive.', ['Visite', 'Iscrizioni', 'Provenienza']]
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
 articoli: [
  ['Articoli', 'Gli articoli del blog di nocanty.com.', ['Titolo', 'Stato', 'Uscita']]
 ],
 messaggi: [
  ['Messaggi', 'I messaggi del modulo contatti di nocanty.com.', ['Mittente', 'Oggetto', 'Letto']]
 ],
 agenda: [
  ['Agenda', 'Gli spazi che apri qui si prenotano dal sito.', ['Giorno e ora', 'Prenotato da', 'Google Calendar']]
 ],
 documenti: [
  ['Documenti', 'Materiali per chi segue il percorso.', ['File', 'Versione', 'Accessi']],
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
