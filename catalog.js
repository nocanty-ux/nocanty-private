const phases = ['Il mercato ricco','La micronicchia','La soluzione','La struttura','Il metodo commerciale','La mentalità in azione'];
// Struttura a reparti decisa il 3 dicembre 2026.
const groups = [
 ['', [
  ['dashboard','Panoramica','⌂','Il tuo spazio di lavoro']
 ]],
 ['Persone', [
  ['iscritti','Iscritti email e newsletter','✉','Chi riceve le tue email e a quali liste è iscritto','Iscritti'],
  ['messaggi','Messaggi dal sito','◎','Messaggi arrivati dal modulo contatti','Messaggi'],
  ['coaching','Idee da valutare','◈','Candidature e percorso in 6 fasi','Percorso','Candidature'],
  ['academy','Academy','◇','Iscritti ai corsi e avanzamento','Iscritti','Avanzamento']
 ]],
 ['Contabilità', [
  ['contabilita','Incassi e pagamenti','€','Incassi per gruppo: idee, Academy, crediti IA','Idee da valutare','Academy','Crediti IA']
 ]],
 // Area Marketing sul modello delle specifiche (dicembre 2026): due pubblici, Imprenditori e Academy.
 ['Marketing', [
  ['marketing','Console marketing','◩','Resoconto: cosa è attivo, cosa aspetta te, l’agente di controllo','Resoconto'],
  ['mk-ia','Marketing automatico IA','✧','Imprenditori: chi decide, calendario unico, obiettivi e limiti','Impostazioni'],
  ['mk-ia-academy','Marketing automatico Academy IA','✧','Academy: chi decide, calendario unico, obiettivi e limiti','Impostazioni'],
  ['contenuti','Contenuti','▤','Da approvare, articoli, post, newsletter, email automatiche','Da approvare','Articoli del blog','Post social','Newsletter','Email automatiche'],
  ['gruppi','Gruppi e community','◎','Telegram automatico; Facebook, WhatsApp e LinkedIn a mano','Da pubblicare','Trovati dall’IA','Gruppi','Collegati'],
  ['risultati','Risultati','▥','Visite, iscrizioni, provenienza, chi paga','Panoramica','Statistiche','Chi paga','Google'],
  ['mk-impostazioni','Impostazioni marketing','⚙','Regole, formati dei post, canali social, gruppi','Regole per i contenuti','Formati dei post','Canali social','Gruppi Telegram e altri']
 ]],
 ['IA', [
  ['ia','IA e crediti','✧','Quale IA fa ogni lavoro, consumi e crediti delle persone','Lavori','Crediti','Riepilogo del giorno'],
  ['kb','Knowledge Base','▱','I materiali che l’IA usa per scrivere','Knowledge Base']
 ]],
 ['Prodotti', [
  ['corsi','Corsi','▤','I corsi dell’Academy','Corsi','Lezioni'],
  ['meeting','Videoconferenze','▷','Incontri e lezioni dal vivo','Incontri','Consensi']
 ]],
 ['Sito e lavoro', [
  ['agenda','Agenda e prenotazioni','▣','Spazi prenotabili dal sito, collegati a Google Calendar','Agenda'],
  ['documenti','Documenti','▱','I materiali per chi segue il percorso','Documenti'],
  ['permessi','Ruoli e accessi','♙','Chi entra nell’area e cosa vede','Ruoli']
 ]]
];
const modules = groups.flatMap(([, entries]) => entries);
const clientModules = new Set(['dashboard','coaching','documenti','agenda','meeting']);
if (typeof module !== 'undefined') module.exports = { phases, groups, modules, clientModules };
