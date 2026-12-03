const main = document.querySelector('#main');
const view = document.querySelector('#view');
const menu = document.querySelector('#menu');
const sidebar = document.querySelector('#sidebar');
const allowed = ([id]) => view.value === 'admin' || clientModules.has(id);
const badge = '<div class="notice">Ambiente dimostrativo · dati di esempio</div>';
const phaseNotes = ['Individua un mercato in cui la domanda e la spesa sono già presenti.','Confronta segmenti specifici e scegli quale approfondire.','Definisci l’offerta a partire dalle esigenze del segmento scelto.','Organizza risorse, attività e responsabilità operative.','Definisci come acquisire clienti e vendere con continuità.','Traduci le decisioni in azioni, misurazioni e correzioni.'];
const labels = {
 societa:['Nocanty Demo','Società Esempio'],permessi:['Amministratore società','Coach','Cliente'],
 crm:['Contatto dimostrativo','Candidatura dimostrativa'],mercati:['Analisi di mercato dimostrativa'],
 piani:['Piano imprenditoriale demo'],laboratorio:['Esperimento dimostrativo'],investitori:['Candidatura investitore demo'],
 manager:['Profilo manager demo'],progetti:['Validare le ipotesi','Preparare il piano operativo'],
 documenti:['Scheda di progetto demo','Griglia di analisi demo'],contratti:['Preventivo dimostrativo'],
 fatture:['Scadenza dimostrativa'],agenda:['Revisione del progetto'],meeting:['Sessione di coaching demo'],
 marketing:['Campagna dimostrativa'],ia:['OpenAI','Anthropic','Google'],crediti:['Assegnazione iniziale demo'],
 automazioni:['Preparazione scheda candidatura'],director:['Esaminare due analisi di mercato','Rivedere il piano operativo']
};
function rows(items, status = 'Esempio') {
 return items.map(item => '<div class="row"><span>'+item+'</span><span class="status">'+status+'</span></div>').join('');
}
function link(id, label) { return '<a class="action" href="#'+id+'">'+label+' ↗</a>'; }
function title(label, heading, copy, action = '') {
 return '<section class="hero"><p class="eyebrow">'+label+'</p><h1>'+heading+'</h1><p>'+copy+'</p>'+action+'</section>';
}
function dashboard() {
 const admin = view.value === 'admin';
 const stats = admin ? [['Società','02','Società demo'],['Clienti','08','Clienti demo'],['Progetti','04','In lavorazione · demo']] :
 [['Fase del metodo','01 / 06','Il mercato ricco'],['Attività','02','In programma · demo'],['Incontri','01','Sessione di coaching demo']];
 return title(admin ? 'Direzione' : 'Area cliente',admin ? 'Panoramica direzionale' : 'Il tuo percorso imprenditoriale',
 admin ? 'Società, progetti e priorità operative in un unico spazio.' : 'Riprendi il percorso, consulta i materiali e organizza i prossimi passi.',
 admin ? link('director','Apri AI Director') : link('coaching','Riprendi il percorso')) +
 '<div class="grid">'+stats.map(([label,value,detail])=>'<section class="card"><span class="eyebrow">'+label+'</span><strong class="metric">'+value+'</strong><span class="muted">'+detail+'</span></section>').join('')+'</div>'+
 '<div class="split"><section class="card"><h2>'+(admin ? 'Priorità operative' : 'Prossime attività')+'</h2>'+rows(admin ? labels.director : labels.progetti)+link('progetti','Apri progetti')+'</section>'+
 '<section class="card"><h2>'+(admin ? 'Controllo operativo' : 'Materiali e incontri')+'</h2>'+rows(admin ? ['Fatturato demo · CHF 24.500','1 automazione in bozza'] : ['Scheda di progetto demo','Sessione di coaching demo'])+ (admin ? link('fatture','Apri fatturazione') : link('documenti','Apri documenti'))+'</section></div>';
}
function coaching(index = 0) {
 const area = document.querySelector('#module-content');
 area.innerHTML = '<div class="split"><section class="card"><h2>Le sei fasi</h2>'+phases.map((name,i)=>'<button class="phase" data-phase="'+i+'" aria-pressed="'+(i===index)+'"><small>0'+(i+1)+'</small>'+name+'</button>').join('')+
 '</section><section class="card"><p class="eyebrow">Fase '+(index+1)+' di 6</p><h2>'+phases[index]+'</h2><p>'+phaseNotes[index]+'</p><div class="row"><span>Stato del percorso demo</span><span class="status">'+(index===0?'In corso':'Da avviare')+'</span></div></section></div>';
 area.querySelectorAll('[data-phase]').forEach(button=>button.addEventListener('click',()=>{coaching(Number(button.dataset.phase));area.querySelector('[data-phase="'+button.dataset.phase+'"]').focus();}));
}
function panel(entry, index) {
 const [id,,,,...tabs] = entry;
 if (id==='coaching' && index===0) {coaching();return;}
 const data = index===0 ? labels[id] : [];
 const status = ['ia','meeting','automazioni','marketing','crediti'].includes(id) ? 'Demo · inattivo' : 'Esempio';
 document.querySelector('#module-content').innerHTML = '<section class="card"><h2>'+tabs[index]+'</h2>'+
 (data?.length ? rows(data,status) : '<p class="empty">'+(id==='coaching' ? 'Nessuna approvazione dimostrativa in attesa.' : 'Nessun elemento in questa sezione dimostrativa.')+'</p>')+'</section>';
}
function render() {
 const requested = location.hash.slice(1);
 const entry = modules.find(value=>value[0]===requested && allowed(value)) || modules[0];
 const [id,label,,description,...tabs] = entry;
 document.querySelector('#crumb').textContent = label;
 document.querySelector('#navigation').innerHTML = groups.map(([group, entries])=>{
  const visible = entries.filter(allowed);
  return visible.length ? '<h2>'+group+'</h2>'+visible.map(([key,name,icon])=>'<a href="#'+key+'" '+(key===id?'aria-current="page"':'')+'><i aria-hidden="true">'+icon+'</i>'+name+(key==='academy'?'<span class="disabled">Disattivata</span>':'')+'</a>').join('') : '';
 }).join('');
 sidebar.classList.remove('open');
 menu.setAttribute('aria-expanded','false');
 if(id==='dashboard'){main.innerHTML=badge+dashboard();return;}
 main.innerHTML=badge+title('Nocanty Private',label,description)+(id==='academy'?
 '<section class="card module"><h2>Academy disattivata</h2><p>Iscrizioni, corsi e contenuti formativi sono disabilitati.</p></section>' :
 '<div class="tabs" role="tablist">'+tabs.map((name,i)=>'<button type="button" role="tab" aria-controls="module-content" id="tab-'+i+'" aria-selected="'+(i===0)+'">'+name+'</button>').join('')+'</div><div id="module-content" role="tabpanel" aria-labelledby="tab-0"></div>');
 if(!tabs.length)return;
 const buttons = [...main.querySelectorAll('[role=tab]')];
 function activate(i) {
  buttons.forEach((button,j)=>{button.setAttribute('aria-selected',String(i===j));button.tabIndex=i===j?0:-1;});
  document.querySelector('#module-content').setAttribute('aria-labelledby','tab-'+i);
  panel(entry,i);
 }
 buttons.forEach((button,i)=>{
  button.addEventListener('click',()=>activate(i));
  button.addEventListener('keydown',event=>{
   const step={ArrowLeft:-1,ArrowRight:1}[event.key];
   if(!step && !['Home','End'].includes(event.key))return;
   event.preventDefault();
   const target=step?(i+step+buttons.length)%buttons.length:event.key==='Home'?0:buttons.length-1;
   activate(target);buttons[target].focus();
  });
 });
 activate(0);
}
menu.addEventListener('click',()=>menu.setAttribute('aria-expanded',String(sidebar.classList.toggle('open'))));
document.querySelector('#navigation').addEventListener('click',event=>{
 if(!event.target.closest('a'))return;
 sidebar.classList.remove('open');menu.setAttribute('aria-expanded','false');
});
document.querySelector('#theme').addEventListener('click',()=>document.body.classList.toggle('light'));
view.addEventListener('change',()=>{
 const entry=modules.find(([id])=>id===location.hash.slice(1));
 if(entry&&!allowed(entry))location.hash='dashboard';else render();
});
window.addEventListener('hashchange',render);
render();

if(location.protocol.startsWith('http')) document.querySelector('.local-link').hidden=false;
