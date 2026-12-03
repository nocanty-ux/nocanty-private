const select = document.querySelector('#company');
const panels = document.querySelector('#panels');
const form = document.querySelector('#login');
const feedback = document.querySelector('#feedback');
const login = document.querySelector('#sign-in');
const workspace = document.querySelector('#workspace');
const heading = document.querySelector('#heading');
const description = document.querySelector('#description');
const api = createNocantyApi(NOCANTY_SUPABASE);
let generation = 0;
let activeData = null;
let companies = [];
let accountEmail = '';
let dirty = false;
let activeRoute = 'dashboard';
let currentTab = 0;
let nextTab = null; // scheda da aprire al prossimo cambio di pagina (per esempio Marketing → Risultati)
const navigation = document.querySelector('#area-navigation');
const sidebar = document.querySelector('#private-sidebar');
const menuButton = document.querySelector('#area-menu');
const search = document.querySelector('#module-search');
const roleLabels = {admin:'Amministratore',client:'Cliente',coach:'Coach'};


function node(tag, value) {
 const element = document.createElement(tag);
 element.textContent = value;
 return element;
}
function section(title) {
 const element = node('section', '');
 element.className = 'card';
 element.append(node('h2', title));
 return element;
}
function showSession(active) {
 generation++;
 document.querySelector('#access-screen').hidden = active;
 workspace.hidden = !active;
 panels.replaceChildren();
 activeData = null;
 dirty = false;
 if (!active) {
  companies = [];
  select.replaceChildren();
  navigation.replaceChildren();
  accountEmail = '';
 }
}
async function run(operation, control, loginAttempt = false) {
 if (control) control.disabled = true;
 feedback.textContent = '';
 document.querySelector('#access-feedback').textContent = '';
 try { await operation(); }
 catch (error) {
  if (error.status === 401 && !loginAttempt) {
   showSession(false);
   feedback.textContent = 'Sessione scaduta. Accedi di nuovo.';
  } else if (loginAttempt && [400,401,422].includes(error.status)) {
   feedback.textContent = 'Accesso non riuscito. Controlla email e password.';
  } else {
   feedback.textContent = ['42501','55000','22023'].includes(error.code) ? error.message : 'Operazione non riuscita. Riprova.';
  }
  if (workspace.hidden) document.querySelector('#access-feedback').textContent = feedback.textContent;
 } finally { if (control) control.disabled = false; }
}
const worksheetLabels = {
 6: ['Quali azioni concrete realizzerai, entro quando e con quali responsabilità?', 'Come verificherai i progressi e come affronterai ostacoli e correzioni?'],
 1: ['Quale mercato ricco hai individuato e quanto vale la spesa che già esiste?', 'Quali segnali mostrano che la domanda c’è già e perché pensi di poterci entrare?'],
 2: ['Quale micronicchia hai scelto?', 'Perché vale la pena approfondirla?'],
 3: ['Quale problema concreto vuoi risolvere per la tua micronicchia?', 'Quale soluzione proponi e come verificherai che funzioni?'],
 5: ['Come raggiungerai i clienti della micronicchia e con quale offerta?', 'Quali passaggi porteranno dalla prima richiesta alla vendita e come ne misurerai i risultati?'],
 4: ['Quali persone, strumenti e risorse servono per realizzare la soluzione?', 'Quali attività avvierai e chi sarà responsabile di ciascuna?']
};
function workEditor(company, record, admin) {
 const work = record.work || {};
 const box = node('div', '');
 box.className = 'niche-editor';
 if (admin && !record.submitted) {
  box.append(node('p', 'In attesa del lavoro del cliente.'));
  return box;
 }
 function field(title, value, editable, limit) {
  const label = node('label', title);
  const area = node('textarea', '');
  area.value = value || '';
  area.readOnly = !editable;
  area.maxLength = limit;
  area.addEventListener('input', () => { dirty = true; });
  label.append(area);
  box.append(label);
  return area;
 }
 const editable = !admin && !record.submitted;
 const [descriptionLabel, rationaleLabel] = worksheetLabels[record.stage];
 const description = field(descriptionLabel, work.description, editable, 8000);
 const rationale = field(rationaleLabel, work.rationale, editable, 8000);
 if (work.feedback) box.append(node('p', 'Ultimo commento del coach · ' + work.feedback));
 const comment = admin ? field('Commento per il cliente', '', true, 4000) : null;
 let writing = false;
 function action(title, kind) {
  const button = node('button', title);
  button.addEventListener('click', () => {
   if (writing) return;
   run(async () => {
    writing = true;
    try {
     await api.editWork(company, record, kind, description.value, rationale.value, comment?.value || '');
     dirty = false;
     if (select.value === company) {
      await load();
      feedback.textContent = {save:'Bozza salvata.',submit:'Lavoro inviato in revisione.',return:'Modifica richiesta al cliente.'}[kind];
     }
    } finally { writing = false; }
   }, button);
  });
  box.append(button);
 }
 if (editable) { action('Salva bozza', 'save'); action('Invia in revisione', 'submit'); }
 if (admin) action('Richiedi modifica', 'return');
 return box;
}
function archiveList(archive) {
 const box = node('details', '');
 box.className = 'work-archive';
 box.append(node('summary', 'Schede approvate (' + archive.length + ')'));
 for (const entry of archive) {
  const item = node('section', '');
  const [first, second] = worksheetLabels[entry.stage] || ['', ''];
  item.append(node('h3', entry.stage + ' · ' + (phases[entry.stage - 1] || '')),
   node('strong', first), node('p', entry.description), node('strong', second), node('p', entry.rationale));
  box.append(item);
 }
 return box;
}
function coachingCard(company, data, admin) {
 const card = section('Business Coaching');
 if (!data.coaching.length) card.append(node('p', 'Nessun percorso assegnato.'));
 for (const record of data.coaching) {
  const row = node('div', '');
  row.className = 'row';
  const phase = phases[record.stage - 1];
  row.append(node('span', (admin ? record.user_id + ' · ' : '') +
   (phase ? record.stage + ' / 6 · ' + phase : 'Percorso completato') +
   (record.submitted ? ' · In revisione' : '')));
  const hasWorksheet = Object.hasOwn(worksheetLabels, record.stage);
  if (phase && (!hasWorksheet || admin) && (admin ? record.submitted : data.role === 'client' && !record.submitted)) {
   const button = node('button', admin ? (record.stage === 6 ? 'Approva e completa il percorso' : 'Approva fase') : 'Invia in revisione');
   button.addEventListener('click', () => run(async () => {
    await api.advance(company, record, admin);
    dirty = false;
    if (select.value === company) await load();
   }, button));
   row.append(button);
  }
  card.append(row);
  if (hasWorksheet && (admin || data.role === 'client')) card.append(workEditor(company, record, admin));
  if (record.archive?.length) card.append(archiveList(record.archive));
 }
 return card;
}
function statusFor(id) {
 if (['dashboard', 'coaching', 'iscritti', 'messaggi', 'marketing', 'kb'].includes(id)) return ['Operativo', 'live'];
 if (id === 'ia') return ['Lavori e consumi operativi', 'live'];
 if (['mk-ia', 'contenuti', 'risultati'].includes(id)) return ['In parte operativo', 'live'];
 return ['In costruzione', 'build'];
}
function statusElement(id) {
 const [text, style] = statusFor(id);
 const element = node('span', text);
 element.className = 'status-label ' + style;
 return element;
}
function visibleModules() {
 return visibleAreaModules(activeData?.role, modules, clientModules);
}
function closeMenu() {
 sidebar.classList.remove('open');
 menuButton.setAttribute('aria-expanded', 'false');
}
function mayLeave() {
 return !dirty || window.confirm('Ci sono modifiche non salvate. Vuoi lasciare questa pagina?');
}
function renderNavigation() {
 const visible = new Set(visibleModules().map(([id]) => id));
 const query = search.value.trim().toLocaleLowerCase('it');
 navigation.replaceChildren();
 for (const [group, entries] of groups) {
  const matches = entries.filter(([id, name]) => visible.has(id) && name.toLocaleLowerCase('it').includes(query));
  if (!matches.length) continue;
  // Reparto (titolo) e, sotto, le sue voci rientrate in un blocco.
  let holder = navigation;
  if (group) {
   const block = node('div', '');
   block.className = 'nav-group';
   block.append(node('h2', group));
   const list = node('div', '');
   list.className = 'nav-items';
   block.append(list);
   navigation.append(block);
   holder = list;
  }
  for (const [id, name, icon] of matches) {
   const link = node('a', '');
   link.href = '#' + id;
   const symbol = node('i', icon);
   symbol.setAttribute('aria-hidden', 'true');
   const label = node('span', name);
   label.className = 'nav-name';
   link.append(symbol, label);
   if (id === activeRoute) link.setAttribute('aria-current', 'page');
   if (holder === navigation) link.className = 'nav-top';
   holder.append(link);
  }
 }
 if (!navigation.children.length) navigation.append(node('p', 'Nessun modulo trovato.'));
}
function routeLink(id, title) {
 const link = node('a', title);
 link.href = '#' + id;
 link.className = 'action';
 return link;
}
function metric(label, value) {
 const card = section(label);
 const number = node('strong', String(value));
 number.className = 'metric';
 card.append(number);
 return card;
}
function overview() {
 const admin = activeData.role === 'admin';
 const summary = section(admin ? 'Il tuo centro operativo' : 'Il tuo percorso, un passo alla volta');
 summary.classList.add('hero');
 summary.append(node('p', admin ? 'Segui il lavoro della società, rivedi le schede inviate e accedi agli strumenti della piattaforma.' : 'Riprendi il lavoro del coaching, rileggi i commenti e segui l’avanzamento delle sei fasi.'));
 const links = node('div', '');
 links.className = 'quick-links';
 links.append(routeLink('coaching', admin ? 'Revisiona i percorsi' : 'Apri il percorso'));
 if (admin) links.append(routeLink('iscritti', 'Iscritti e newsletter'), routeLink('marketing', 'Marketing'));
 else links.append(routeLink('documenti', 'Documenti e materiali'));
 summary.append(links);
 panels.append(summary);
 const metrics = node('div', '');
 metrics.className = 'area-metrics';
 const completed = activeData.coaching.filter(record => record.stage === 7).length;
 if (admin) {
  const unread = metric('Messaggi da leggere', '…');
  run(async () => {
   const messages = await api.table('GET', 'contact_messages?select=id&is_read=eq.false&message=not.like.lab-event-invite:*');
   unread.querySelector('.metric').textContent = String(messages.length);
  });
  metrics.append(unread,
   metric('Schede in revisione', activeData.coaching.filter(record => record.submitted).length),
   metric('Percorsi completati', completed));
 } else {
  const record = activeData.coaching[0];
  metrics.append(metric('Fasi completate', record ? Math.min(record.stage - 1, 6) + ' / 6' : '—'),
   metric('Stato', !record ? 'Da assegnare' : record.stage === 7 ? 'Completato' : record.submitted ? 'In revisione' : 'In corso'),
   metric('Società accessibili', companies.length));
 }
 panels.append(metrics);
 if (admin) panels.append(visitsSummary());
 const columns = node('div', '');
 columns.className = 'area-columns';
 const path = section('Le sei fasi del metodo');
 const steps = node('ol', '');
 steps.className = 'phase-list';
 const record = !admin && activeData.coaching[0];
 phases.forEach((phase, index) => {
  const item = node('li', '');
  item.append(node('span', phase));
  const progress = node('small', record ? (record.stage > index + 1 ? 'Completata' : record.stage === index + 1 ? (record.submitted ? 'In revisione' : 'In corso') : 'Da avviare') : '');
  progress.className = record?.stage === index + 1 ? 'current' : 'muted';
  item.append(progress);
  steps.append(item);
 });
 path.append(steps, routeLink('coaching', 'Business Coaching'));
 const attention = section(admin ? 'Da rivedere' : 'Il tuo spazio');
 const pending = activeData.coaching.filter(record => record.submitted).length;
 attention.append(node('p', admin ? (pending ? pending + ' schede attendono una tua decisione.' : 'Tutte le schede inviate sono state esaminate.') :
  (completed ? 'Hai completato il percorso di collaudo delle sei fasi.' : 'Le tue schede e i commenti del coach sono nel Business Coaching.')));
 attention.append(routeLink('coaching', 'Apri il coaching'));
 attention.append(node('p', 'Consulta lo stato dei moduli qui sotto per vedere quali strumenti sono disponibili.'));
 columns.append(path, attention);
 panels.append(columns, node('h2', 'I tuoi strumenti'));
 const directory = node('div', '');
 directory.className = 'module-directory';
 for (const [id, name, , copy] of visibleModules().filter(([id]) => id !== 'dashboard')) {
  const link = node('a', '');
  link.href = '#' + id;
  link.className = 'card directory-card';
  link.append(node('h3', name), node('p', copy), statusElement(id));
  directory.append(link);
 }
 panels.append(directory);
}
function companyTable() {
 const card = section('Società accessibili');
 const wrapper = node('div', '');
 wrapper.className = 'table-scroll';
 const table = node('table', '');
 const head = node('thead', '');
 const titles = node('tr', '');
 for (const title of ['Società', 'Il tuo ruolo', 'Contesto']) titles.append(node('th', title));
 head.append(titles);
 const body = node('tbody', '');
 for (const company of companies) {
  const row = node('tr', '');
  row.append(node('td', company.name), node('td', roleLabels[company.role] || company.role),
   node('td', company.id === select.value ? 'Selezionata' : 'Disponibile dal selettore in alto'));
  body.append(row);
 }
 table.append(head, body);
 wrapper.append(table);
 card.append(wrapper);
 return card;
}
const dateFormat = new Intl.DateTimeFormat('it-IT', {day: 'numeric', month: 'short', year: 'numeric'});
function contactsCard() {
 const card = section('Iscritti');
 const status = node('p', 'Caricamento degli iscritti…');
 card.append(status);
 run(async () => {
  const contacts = await api.contacts();
  const lists = ['Tutte le liste', ...new Set(contacts.flatMap(contact => contact.lists))];
  const toolbar = node('div', '');
  toolbar.className = 'contacts-toolbar';
  const filter = node('input', '');
  filter.type = 'search';
  filter.placeholder = 'Cerca per nome o email';
  filter.setAttribute('aria-label', 'Cerca iscritti');
  const choose = node('select', '');
  choose.setAttribute('aria-label', 'Filtra per lista');
  choose.append(...lists.map(list => node('option', list)));
  toolbar.append(filter, choose);
  const counter = node('p', '');
  const wrapper = node('div', '');
  wrapper.className = 'table-scroll';
  function show() {
   const query = filter.value.trim().toLocaleLowerCase('it');
   const list = choose.selectedIndex > 0 ? choose.value : null;
   const found = contacts.filter(contact => (!list || contact.lists.includes(list)) &&
    (contact.name + ' ' + contact.email).toLocaleLowerCase('it').includes(query));
   counter.textContent = contacts.length + ' iscritti · ' + contacts.filter(contact => contact.lists.includes('newsletter') && !contact.unsubscribed).length + ' ricevono la newsletter';
   if (!found.length) {
    wrapper.replaceChildren(node('p', contacts.length ? 'Nessuno corrisponde alla ricerca.' : 'Ancora nessun iscritto. Arriveranno dai moduli del sito: avvisi di uscita dei libri, invito a Cria, guide gratuite e newsletter.'));
    return;
   }
   const table = node('table', '');
   const head = node('tr', '');
   for (const title of ['Persona', 'Liste', 'Da dove arriva', 'Dal']) head.append(node('th', title));
   const body = node('tbody', '');
   for (const contact of found) {
    const row = node('tr', '');
    const who = node('td', contact.name || contact.email);
    if (contact.name) { who.append(document.createElement('br'), node('small', contact.email)); }
    row.append(who, node('td', contact.unsubscribed ? 'Disiscritto' : contact.lists.join(', ')), node('td', contact.source || '—'),
     node('td', dateFormat.format(new Date(contact.created_at))));
    body.append(row);
   }
   const thead = node('thead', '');
   thead.append(head);
   table.append(thead, body);
   wrapper.replaceChildren(table);
  }
  filter.addEventListener('input', show);
  choose.addEventListener('change', show);
  status.remove();
  card.append(counter, toolbar, wrapper);
  show();
 });
 return card;
}
function consoleCard() {
 const card = section('Quanto pubblicare ogni settimana');
 const status = node('p', 'Caricamento delle impostazioni…');
 card.append(status);
 run(async () => {
  const settings = await api.marketingSettings();
  status.remove();
  const form = node('form', '');
  form.className = 'limits-form';
  function numberField(label, value, max) {
   const wrap = node('label', label);
   const input = node('input', '');
   input.type = 'number';
   input.min = '0';
   input.max = String(max);
   input.value = String(value);
   input.required = true;
   input.addEventListener('input', () => { dirty = true; });
   wrap.append(input);
   form.append(wrap);
   return input;
  }
  const decideLabel = node('label', 'Chi decide giorni e orari');
  const decide = node('select', '');
  for (const [value, text] of [['ia', 'Decide l’IA, dentro questi limiti'], ['io', 'Decido io, con il calendario']]) {
   const option = node('option', text);
   option.value = value;
   decide.append(option);
  }
  decide.value = settings.decide;
  decide.addEventListener('change', () => { dirty = true; });
  decideLabel.append(decide);
  form.append(decideLabel);
  const articles = numberField('Articoli del blog a settimana', settings.limits.articles, 14);
  const newsletters = numberField('Newsletter a settimana', settings.limits.newsletters, 7);
  const posts = numberField('Post per ogni social a settimana', settings.limits.posts_per_social, 21);
  const save = node('button', 'Salva');
  save.type = 'submit';
  form.append(save);
  form.addEventListener('submit', event => {
   event.preventDefault();
   run(async () => {
    await api.saveMarketingSettings(decide.value, Number(articles.value), Number(newsletters.value), Number(posts.value));
    dirty = false;
    feedback.textContent = 'Limiti salvati: l’IA li userà dal prossimo giro settimanale.';
   }, save);
  });
  card.append(node('p', 'L’IA prepara i contenuti nel giro settimanale e non supera questi numeri. Tutto arriva da approvare prima di uscire.'), form);
 });
 return card;
}
// Giro settimanale: quando l'IA prepara, entro quando approvare, da quando si esce.
const weekdayNames = ['lunedì','martedì','mercoledì','giovedì','venerdì','sabato','domenica'];
function cycleCard() {
 const card = section('Giro settimanale');
 const status = node('p', 'Caricamento delle impostazioni…');
 card.append(status);
 run(async () => {
  const settings = await api.marketingSettings();
  const cycle = settings.cycle || {prepare_day: 5, prepare_time: '09:00', approve_day: 7, approve_time: '23:59', start_day: 1};
  status.textContent = 'L’IA prepara articoli, newsletter e post della settimana dopo; tu approvi entro la scadenza. Ciò che non è approvato in tempo non esce.';
  const form = node('form', '');
  form.className = 'limits-form';
  function dayField(label, value) {
   const wrap = node('label', label);
   const select = node('select', '');
   weekdayNames.forEach((name, i) => { const option = node('option', name); option.value = String(i + 1); select.append(option); });
   select.value = String(value);
   select.addEventListener('change', () => { dirty = true; });
   wrap.append(select); form.append(wrap);
   return select;
  }
  function timeField(label, value) {
   const wrap = node('label', label);
   const input = node('input', ''); input.type = 'time'; input.value = value; input.required = true;
   input.addEventListener('input', () => { dirty = true; });
   wrap.append(input); form.append(wrap);
   return input;
  }
  const prepareDay = dayField('L’IA prepara il', cycle.prepare_day);
  const prepareTime = timeField('alle', cycle.prepare_time);
  const approveDay = dayField('Approvi entro il', cycle.approve_day);
  const approveTime = timeField('alle', cycle.approve_time);
  const startDay = dayField('Si esce da', cycle.start_day);
  const save = node('button', 'Salva');
  save.type = 'submit';
  form.append(save);
  form.addEventListener('submit', event => {
   event.preventDefault();
   run(async () => {
    await api.saveMarketingCycle({prepare_day: Number(prepareDay.value), prepare_time: prepareTime.value, approve_day: Number(approveDay.value), approve_time: approveTime.value, start_day: Number(startDay.value)});
    dirty = false;
    feedback.textContent = 'Giro settimanale salvato: vale dal prossimo giro.';
   }, save);
  });
  card.append(form);
 });
 return card;
}
const kindLabels = {article: 'Articolo del blog', newsletter: 'Newsletter', post: 'Post'};
const statusLabels = {waiting: 'Da approvare', approved: 'Approvato: esce da solo', discarded: 'Scartato', sent: 'Uscito', failed: 'Non uscito', expired: 'Scaduto: non approvato in tempo'};
const whenFormat = new Intl.DateTimeFormat('it-IT', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich'});
function pipelineCard(items, state) {
 const card = section('Questa settimana');
 const counts = [
  ['Aspetta te', items.filter(item => item.status === 'waiting').length],
  ['In coda', items.filter(item => item.status === 'approved').length],
  ['Uscito', items.filter(item => item.status === 'sent').length],
  ['Non uscito', items.filter(item => item.status === 'failed').length]
 ];
 const row = node('div', '');
 row.className = 'pipeline';
 for (const [label, count] of counts) {
  const cell = node('div', '');
  cell.append(node('b', String(count)), node('small', label));
  row.append(cell);
 }
 card.append(row, node('p', state.run_requested
  ? 'Preparazione richiesta: l’IA scrive i contenuti entro una decina di minuti.'
  : 'L’IA prepara i contenuti nel giro settimanale (giorni e scadenza qui sotto)' + (state.last_run ? ' (ultimo giro: settimana ' + state.last_run.split('-W')[1] + ')' : '') + '.'));
 if (!state.run_requested) {
  const button = node('button', 'Prepara adesso la settimana');
  button.addEventListener('click', () => run(async () => {
   await api.requestMarketingRun();
   button.replaceWith(node('p', 'Fatto: tra una decina di minuti trovi i contenuti in «Da approvare».'));
  }, button));
  card.append(button);
 }
 return card;
}
function itemCard(item, refresh) {
 const card = node('article', '');
 card.className = 'review-item';
 const meta = node('p', kindLabels[item.kind] + ' · ' + whenFormat.format(new Date(item.scheduled_at)) + ' · ' + statusLabels[item.status]);
 meta.className = 'review-meta';
 const title = node('h3', item.title);
 const body = node('div', item.body);
 body.className = 'review-body';
 card.append(meta, title);
 if (item.kind === 'article') {
  if (item.extra?.cover) {
   const cover = node('img', '');
   cover.src = item.extra.cover; cover.alt = 'Copertina dell’articolo'; cover.className = 'item-cover zoomable'; cover.loading = 'lazy';
   card.append(cover);
  } else card.append(node('p', 'Copertina: ChatGPT la sta preparando, compare qui a breve.'));
 }
 if (item.excerpt) card.append(node('p', item.excerpt));
 card.append(body);
 if (item.status === 'failed' && item.result) card.append(node('p', 'Motivo: ' + item.result));
 if (item.status === 'waiting' || item.status === 'approved') {
  const actions = node('div', '');
  actions.className = 'review-actions';
  const approve = node('button', item.status === 'waiting' ? 'Approva' : 'Approvato');
  approve.disabled = item.status === 'approved';
  const edit = node('button', 'Correggi');
  const discard = node('button', 'Scarta');
  approve.addEventListener('click', () => run(async () => { await api.reviewItem(item.id, 'approve'); refresh(); }, approve));
  discard.addEventListener('click', () => run(async () => { await api.reviewItem(item.id, 'discard'); refresh(); }, discard));
  edit.addEventListener('click', () => {
   const titleInput = node('input', '');
   titleInput.value = item.title;
   const bodyInput = node('textarea', '');
   bodyInput.value = item.body;
   bodyInput.rows = 14;
   const save = node('button', 'Salva e approva');
   save.addEventListener('click', () => run(async () => { await api.reviewItem(item.id, 'edit', titleInput.value, bodyInput.value); refresh(); }, save));
   title.replaceWith(titleInput);
   body.replaceWith(bodyInput);
   actions.replaceChildren(save);
  });
  actions.append(approve, edit, discard);
  card.append(actions);
 }
 return card;
}
function marketingReviewPanel(withPipeline) {
 const wrap = node('div', '');
 function load() {
  run(async () => {
   const state = await api.marketingItems();
   const items = state.items;
   const children = [];
   if (withPipeline) children.push(pipelineCard(items, state));
   const list = section(withPipeline ? 'Calendario' : 'Da approvare');
   const shown = withPipeline ? items : items.filter(item => item.status === 'waiting' || item.status === 'approved');
   if (!shown.length) list.append(node('p', withPipeline ? 'Nessun contenuto in calendario.' : 'Niente da approvare. I prossimi contenuti arrivano al giro settimanale.'));
   for (const item of shown) list.append(itemCard(item, load));
   children.push(list);
   wrap.replaceChildren(...children);
  });
 }
 load();
 return wrap;
}
function plannedPanel(id, definition) {
 const [title, copy, fields] = definition;
 const card = section(title);
 card.append(node('p', copy));
 const list = node('ul', '');
 list.className = 'planned-list';
 for (const field of fields) list.append(node('li', field));
 card.append(list);
 const notice = node('p',
  'Reparto in costruzione: arriva nelle prossime fasi.');
 notice.className = 'module-notice';
 card.append(notice);
 return card;
}
function moduleSections(id) {
 const definitions = areaSections[id];
 if (!definitions) return;
 const tabs = node('div', '');
 tabs.className = 'area-tabs';
 tabs.setAttribute('role', 'tablist');
 tabs.setAttribute('aria-label', 'Sezioni del modulo');
 const content = node('div', '');
 content.id = 'area-tab-panel';
 content.setAttribute('role', 'tabpanel');
 function activate(index, focus = false) {
  currentTab = index;
  [...tabs.children].forEach((button, i) => {
   button.setAttribute('aria-selected', String(i === index));
   button.tabIndex = i === index ? 0 : -1;
  });
  content.setAttribute('aria-labelledby', 'area-tab-' + index);
  content.replaceChildren();
  if (id === 'coaching' && index === 0) content.append(coachingCard(select.value, activeData, activeData.role === 'admin'));
  else if (id === 'coaching' && index === 1) content.append(labPanel());
  else if (id === 'societa' && index === 0) content.append(companyTable());
  else if (id === 'iscritti' && index === 0) content.append(contactsCard());
  else if (id === 'marketing') content.append(marketingOverview(), marketingReviewPanel(true));
  else if (id === 'mk-ia') content.append(marketingAudiencePage(index === 1 ? 'academy' : 'imprenditori'), cycleCard());
  else if (id === 'contenuti' && index === 0) content.append(marketingReviewPanel(false));
  else if (id === 'contenuti' && index === 1) content.append(articlesPanel());
  else if (id === 'contenuti' && index === 2) content.append(socialPanel());
  else if (id === 'risultati' && index === 0) content.append(resultsPanel());
  else if (id === 'mk-impostazioni' && index === 0) content.append(marketingRulesPanel());
  else if (id === 'mk-impostazioni' && index === 1) content.append(marketingFormatsPanel());
  else if (id === 'ia' && index === 0) content.append(aiJobsPanel());
  else if (id === 'kb') content.append(kbPanel());
  else if (id === 'messaggi') content.append(messagesPanel());
  else content.append(plannedPanel(id, definitions[index]));
  if (focus) tabs.children[index].focus();
 }
 definitions.forEach(([title], index) => {
  const button = node('button', title);
  button.id = 'area-tab-' + index;
  button.type = 'button';
  button.setAttribute('role', 'tab');
  button.setAttribute('aria-controls', content.id);
  button.addEventListener('click', () => activate(index));
  button.addEventListener('keydown', event => {
   const direction = {ArrowRight:1, ArrowLeft:-1}[event.key];
   if (!direction && !['Home', 'End'].includes(event.key)) return;
   event.preventDefault();
   activate(direction ? (currentTab + direction + definitions.length) % definitions.length : event.key === 'Home' ? 0 : definitions.length - 1, true);
  });
  tabs.append(button);
 });
 panels.append(tabs, content);
 activate(Math.min(currentTab, definitions.length - 1));
}
function renderPage() {
 if (!activeData) return;
 // Ritorno dal collegamento di Facebook e Instagram: si apre la pagina dei post, dove c'è l'esito.
 if (new URLSearchParams(location.search).has('esito') && location.hash === '#marketing') {
  history.replaceState(null, '', location.search + '#contenuti');
  currentTab = 2;
 }
 const entry = resolveAreaModule(location.hash, visibleModules());
 const [id, name, , copy] = entry;
 activeRoute = id;
 if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
 heading.textContent = id === 'dashboard' ? (activeData.role === 'admin' ? 'Dashboard amministratore' : 'Dashboard cliente') : name;
 description.textContent = id === 'dashboard' ? select.selectedOptions[0]?.textContent : copy;
 document.title = name + ' · Nocanty Private';
 document.querySelector('#area-crumb').textContent = name;
 document.querySelector('#area-context').textContent = roleLabels[activeData.role] || 'Collaboratore';
 document.querySelector('#role-label').textContent = roleLabels[activeData.role] || 'Collaboratore';
 document.querySelector('#account-label').textContent = accountEmail;
 document.querySelector('#module-status').replaceChildren(statusElement(id));
 panels.replaceChildren();
 renderNavigation();
 if (id === 'dashboard') overview();
 else if (id === 'coaching' && activeData.role !== 'admin') panels.append(coachingCard(select.value, activeData, false));
 else moduleSections(id);
}
async function load() {
 const version = ++generation;
 const company = select.value;
 activeData = null;
 panels.replaceChildren();
 navigation.replaceChildren();
 if (!company) {
  heading.textContent = 'Il tuo spazio';
  description.textContent = 'Il tuo account non è ancora assegnato a una società.';
  return;
 }
 panels.append(node('p', 'Caricamento dello spazio di lavoro…'));
 const data = await api.dashboard(company);
 if (version !== generation) return;
 activeData = data;
 renderPage();
}
form.addEventListener('submit', event => {
 event.preventDefault();
 run(async () => {
  const credentials = new FormData(form);
  const user = await api.login(credentials.get('email').trim(), credentials.get('password'));
  form.reset();
  await enter(user);
 }, form.querySelector('button'), true);
});
async function enter(user) {
  const assigned = await api.companies();
  showSession(true);
  accountEmail = user.email || '';
  companies = assigned;
  select.replaceChildren(...companies.map(company => {
   const option = node('option', company.name);
   option.value = company.id;
   return option;
  }));
  await load();
}
// Ricaricando la pagina si rientra con la sessione salvata, senza rifare l'accesso.
api.restore().then(user => { if (user) run(() => enter(user)); }).catch(() => {});
let previousCompany = '';
select.addEventListener('focus', () => { previousCompany = select.value; });
select.addEventListener('change', () => {
 if (!mayLeave()) { select.value = previousCompany; return; }
 dirty = false;
 previousCompany = select.value;
 run(load);
});
document.querySelector('#logout').addEventListener('click', event => {
 if (!mayLeave()) return;
 run(async () => {
  try { await api.logout(); } finally { showSession(false); }
 }, event.currentTarget);
});
window.addEventListener('hashchange', () => {
 if (!activeData) return;
 if (!mayLeave()) { history.replaceState(null, '', '#' + activeRoute); return; }
 dirty = false;
 currentTab = nextTab ?? 0;
 nextTab = null;
 feedback.textContent = '';
 renderPage();
 closeMenu();
 document.querySelector('#main').focus();
});
window.addEventListener('beforeunload', event => {
 if (dirty) { event.preventDefault(); event.returnValue = ''; }
});
search.addEventListener('input', renderNavigation);
menuButton.addEventListener('click', () => {
 menuButton.setAttribute('aria-expanded', String(sidebar.classList.toggle('open')));
});
document.addEventListener('keydown', event => {
 if (event.key === 'Escape') closeMenu();
});
// Tema chiaro di partenza; la scelta resta salvata nel browser.
const themeButton = document.querySelector('#area-theme');
function setTheme(light) {
 document.body.classList.toggle('light', light);
 themeButton.setAttribute('aria-label', light ? 'Attiva tema scuro' : 'Attiva tema chiaro');
}
setTheme((() => { try { return localStorage.getItem('nocanty-private-theme') !== 'scuro'; } catch { return true; } })());
themeButton.addEventListener('click', () => {
 const light = !document.body.classList.contains('light');
 setTheme(light);
 try { localStorage.setItem('nocanty-private-theme', light ? 'chiaro' : 'scuro'); } catch {}
});

navigation.addEventListener('click', event => {
 const link = event.target.closest('a');
 if (link && link.hash === location.hash) closeMenu();
});
document.querySelector('.skip-link').addEventListener('click', event => {
 event.preventDefault();
 document.querySelector('#main').focus();
});

// Clic su un'immagine (post o copertina): si apre grande; si chiude con un clic o con Esc.
const viewer = document.createElement('dialog');
viewer.className = 'image-viewer';
const viewerImage = document.createElement('img');
viewer.append(viewerImage);
document.body.append(viewer);
viewer.addEventListener('click', () => viewer.close());
document.addEventListener('click', event => {
 const image = event.target.closest?.('img.zoomable');
 if (!image) return;
 viewerImage.src = image.src;
 viewerImage.alt = image.alt;
 viewer.showModal();
});
