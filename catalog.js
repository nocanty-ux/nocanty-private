const phases = ['Il mercato ricco','La micronicchia','La soluzione','La struttura','Il metodo commerciale','La mentalità in azione'];
const groups = [
 ['Spazio di lavoro', [
  ['dashboard','Panoramica','⌂','Il tuo spazio di lavoro'],
  ['societa','Gestione multisocietà','▥','Società e contesti operativi','Società attive','Report consolidati'],
  ['permessi','Utenti e autorizzazioni','♙','Utenti, collaboratori e ruoli','Collaboratori','Ruoli e accessi'],
  ['crm','CRM','◎','Contatti e opportunità commerciali','Contatti','Candidature','Pipeline']
 ]],
 ['Strategia e progetti', [
  ['coaching','Business Coaching','◈','Le sei fasi del metodo imprenditoriale','Percorso','Approvazioni'],
  ['mercati','Mercati e micronicchie','◉','Valuta mercati e individua le opportunità da approfondire','Ricerche','Fonti','Confronti'],
  ['piani','Business plan','▤','Organizza ipotesi, scenari e piani economici','Piani','Scenari','Revisioni'],
  ['laboratorio','Laboratorio','◇','Sperimentazioni e progetti imprenditoriali','Idee','Esperimenti','Progetti'],
  ['investitori','Investitori','♧','Candidature, opportunità e accessi ai progetti','Candidature','Progetti condivisi'],
  ['manager','Manager','♙','Profili manageriali e assegnazioni operative','Profili','Assegnazioni'],
  ['progetti','Progetti','▦','Attività, scadenze e responsabilità','Attività','Traguardi'],
  ['documenti','Documenti e Knowledge Base','▱','Materiali, fonti e conoscenza autorizzata','Documenti','Fonti condivise','Fonti riservate']
 ]],
 ['Operazioni', [
  ['contratti','Preventivi e contratti','▧','Preventivi, contratti e firme','Preventivi','Contratti','Firme'],
  ['fatture','Fatturazione e pagamenti','€','Fatture, incassi e scadenze','Fatture','Pagamenti'],
  ['agenda','Agenda e comunicazioni','▣','Appuntamenti e comunicazioni','Agenda','Comunicazioni'],
  ['meeting','Videoconferenze intelligenti','▷','Sale riunioni, consenso e verbali','Incontri','Verbali'],
  ['marketing','Marketing Center','◩','Campagne, contenuti e acquisizione','Campagne','Funnel','Contenuti'],
  ['academy','Corsi e Academy','◇','Formazione sul metodo imprenditoriale']
 ]],
 ['Intelligenza artificiale', [
  ['ia','AI Control Center','✧','Modelli, fornitori e politiche di utilizzo','Provider','Modelli','Budget'],
  ['crediti','Crediti IA','◌','Saldo, assegnazioni e storico consumi','Saldo','Movimenti','Pacchetti'],
  ['automazioni','Automation Studio','⌁','Flussi, agenti e approvazioni','Flussi','Agenti','Registro'],
  ['director','AI Director','✦','Briefing strategico, priorità e decisioni','Briefing','Decisioni','Opportunità']
 ]]
];
const modules = groups.flatMap(([, entries]) => entries);
const clientModules = new Set(['dashboard','coaching','mercati','piani','progetti','documenti','agenda','meeting','crediti','academy']);
if (typeof module !== 'undefined') module.exports = { phases, groups, modules, clientModules };
