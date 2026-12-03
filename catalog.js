const phases = ['Il mercato ricco','La micronicchia','La soluzione','La struttura','Il metodo commerciale','La mentalità in azione'];
// Struttura a reparti decisa il 3 dicembre 2026.
const groups = [
 ['', [
  ['dashboard','Panoramica','⌂','Il tuo spazio di lavoro']
 ]],
 ['Persone', [
  ['iscritti','Iscritti email e newsletter','✉','Chi riceve le tue email e a quali liste è iscritto','Iscritti'],
  ['coaching','Idee da valutare','◈','Candidature e percorso in 6 fasi','Percorso','Candidature'],
  ['academy','Academy','◇','Iscritti ai corsi e avanzamento','Iscritti','Avanzamento']
 ]],
 ['Contabilità', [
  ['contabilita','Incassi e pagamenti','€','Incassi per gruppo: idee, Academy, crediti IA','Idee da valutare','Academy','Crediti IA']
 ]],
 ['Marketing', [
  ['marketing','Marketing','◩','Contenuti scritti dall’IA, approvati da te, pubblicati da soli','Console','Da approvare','Newsletter','Email automatiche','Social e gruppi','Risultati']
 ]],
 ['IA', [
  ['ia','IA e crediti','✧','Quale IA fa ogni lavoro, consumi e crediti delle persone','Lavori','Crediti','Riepilogo del giorno']
 ]],
 ['Prodotti', [
  ['corsi','Corsi','▤','I corsi dell’Academy','Corsi','Lezioni'],
  ['meeting','Videoconferenze','▷','Incontri e lezioni dal vivo','Incontri','Consensi']
 ]],
 ['Sito e lavoro', [
  ['articoli','Articoli del blog','✎','Gli articoli del sito','Articoli'],
  ['messaggi','Messaggi','◎','Messaggi arrivati dal sito','Messaggi'],
  ['agenda','Agenda e prenotazioni','▣','Spazi prenotabili dal sito, collegati a Google Calendar','Agenda'],
  ['documenti','Documenti e Knowledge Base','▱','I materiali che l’IA usa per rispondere','Documenti','Knowledge Base'],
  ['permessi','Ruoli e accessi','♙','Chi entra nell’area e cosa vede','Ruoli']
 ]]
];
const modules = groups.flatMap(([, entries]) => entries);
const clientModules = new Set(['dashboard','coaching','documenti','agenda','meeting']);
if (typeof module !== 'undefined') module.exports = { phases, groups, modules, clientModules };
