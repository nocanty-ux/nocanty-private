// Sezioni portate qui dal pannello del sito: articoli, messaggi, laboratorio, post social.
// Leggono e scrivono le tabelle del sito con l'accesso dell'amministratore: è il database a concederlo.
const siteDate = new Intl.DateTimeFormat('it-IT', {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich'});

function labeled(title, control) {
 const label = node('label', title);
 label.className = 'site-field';
 label.append(control);
 control.addEventListener('input', () => { dirty = true; });
 return label;
}
function textInput(value, max) {
 const input = node('input', '');
 input.value = value || '';
 if (max) input.maxLength = max;
 return input;
}
function textArea(value, rows, max) {
 const area = node('textarea', '');
 area.value = value || '';
 area.rows = rows;
 if (max) area.maxLength = max;
 return area;
}
function choice(options, value) {
 const select = node('select', '');
 for (const [key, text] of options) {
  const option = node('option', text);
  option.value = key;
  select.append(option);
 }
 select.value = value;
 return select;
}
function button(title, action, kind) {
 const element = node('button', title);
 element.type = 'button';
 if (kind) element.className = kind;
 element.addEventListener('click', () => run(() => action(element), element));
 return element;
}

/* ---------- Articoli del blog ---------- */
const articleColumns = 'id,slug,status,publish_at,topic_id,title_it,excerpt_it,body_it,title_en,excerpt_en,body_en,cover_image_url,is_example';
function articlesPanel() {
 const wrap = node('div', '');
 async function showList() {
  const [articles, topics] = await Promise.all([
   api.table('GET', 'blog_posts?select=' + articleColumns + '&order=publish_at.desc'),
   api.table('GET', 'blog_topics?select=id,name_it&order=name_it')
  ]);
  const card = section('Articoli del blog');
  card.append(button('Nuovo articolo', () => showEditor(null, topics), 'primary'));
  if (!articles.length) card.append(node('p', 'Nessun articolo. Crea il primo con «Nuovo articolo».'));
  const list = node('ul', '');
  list.className = 'site-list';
  for (const article of articles) {
   const item = node('li', '');
   const text = node('div', '');
   const topic = topics.find(entry => entry.id === article.topic_id)?.name_it || '—';
   text.append(node('strong', article.title_it + (article.is_example ? ' · esempio' : '')),
    node('small', [articleState(article), siteDate.format(new Date(article.publish_at)), topic, article.title_en ? 'IT + EN' : 'solo IT'].join(' · ')));
   item.append(text, button('Modifica', () => showEditor(article, topics)));
   list.append(item);
  }
  card.append(list);
  wrap.replaceChildren(card);
 }
 function showEditor(article, topics) {
  if (!mayLeave()) return;
  dirty = false;
  const card = section(article ? 'Modifica articolo' : 'Nuovo articolo');
  const f = {
   titleIt: textInput(article?.title_it, 200),
   slug: textInput(article?.slug, 120),
   status: choice([['draft', 'Bozza'], ['published', 'Pubblicato']], article?.status || 'draft'),
   publishAt: textInput(toZoneInput(article ? new Date(article.publish_at) : new Date())),
   topicId: choice([['', 'Nessun argomento'], ...topics.map(topic => [topic.id, topic.name_it])], article?.topic_id || ''),
   excerptIt: textArea(article?.excerpt_it, 3, 600),
   bodyIt: textArea(article?.body_it, 16),
   titleEn: textInput(article?.title_en, 200),
   excerptEn: textArea(article?.excerpt_en, 3, 600),
   bodyEn: textArea(article?.body_en, 12),
   cover: textInput(article?.cover_image_url, 500),
   isExample: node('input', '')
  };
  f.publishAt.type = 'datetime-local';
  f.isExample.type = 'checkbox';
  f.isExample.checked = Boolean(article?.is_example);
  f.slug.placeholder = 'Si crea dal titolo se lo lasci vuoto';
  f.cover.placeholder = 'https://…';
  const form = node('div', '');
  form.className = 'site-form';
  const english = node('details', '');
  english.append(node('summary', 'Versione inglese (facoltativa)'), labeled('Titolo', f.titleEn), labeled('Riassunto', f.excerptEn), labeled('Testo', f.bodyEn));
  if (article?.title_en) english.open = true;
  const example = labeled('Articolo di esempio (non compare sul sito)', f.isExample);
  example.classList.add('site-check');
  form.append(labeled('Titolo', f.titleIt), labeled('Indirizzo', f.slug), labeled('Stato', f.status), labeled('Uscita (ora di Lugano)', f.publishAt),
   labeled('Argomento', f.topicId), labeled('Riassunto', f.excerptIt), labeled('Testo', f.bodyIt), english, labeled('Immagine di copertina', f.cover), example);
  const actions = node('div', '');
  actions.className = 'review-actions';
  actions.append(button('Salva', async () => {
   const values = Object.fromEntries(Object.entries(f).map(([key, input]) => [key, input.type === 'checkbox' ? input.checked : input.value]));
   const input = articleInput(values);
   if (typeof input === 'string') { feedback.textContent = input; return; }
   if (article) await api.table('PATCH', 'blog_posts?id=eq.' + article.id, input);
   else await api.table('POST', 'blog_posts', input);
   dirty = false;
   await showList();
   feedback.textContent = 'Articolo salvato.';
  }, 'primary'), button('Torna all’elenco', async () => { if (mayLeave()) { dirty = false; await showList(); } }));
  if (article) actions.append(button('Elimina', async () => {
   if (!window.confirm('Eliminare questo articolo? Spariscono anche i suoi post social.')) return;
   await api.table('DELETE', 'blog_posts?id=eq.' + article.id);
   dirty = false;
   await showList();
   feedback.textContent = 'Articolo eliminato.';
  }, 'danger'));
  card.append(form, actions);
  wrap.replaceChildren(card);
 }
 run(showList);
 return wrap;
}

/* ---------- Messaggi dal modulo contatti ---------- */
function messagesPanel() {
 const wrap = node('div', '');
 async function show() {
  // Le iscrizioni all'invito Cria passano dalla stessa tabella: qui restano solo i messaggi veri.
  const messages = await api.table('GET', 'contact_messages?select=id,name,email,message,locale,is_read,created_at&message=not.like.lab-event-invite:*&order=created_at.desc&limit=500');
  const card = section('Messaggi ricevuti');
  card.append(node('p', messages.length + ' messaggi · ' + messages.filter(message => !message.is_read).length + ' da leggere'));
  if (!messages.length) card.append(node('p', 'Nessun messaggio dal modulo contatti.'));
  for (const message of messages) {
   const item = node('article', '');
   item.className = 'review-item' + (message.is_read ? '' : ' unread');
   const who = node('p', message.name + ' · ');
   const mail = node('a', message.email);
   mail.href = 'mailto:' + message.email;
   who.append(mail);
   const meta = node('p', siteDate.format(new Date(message.created_at)) + ' · ' + message.locale + (message.is_read ? '' : ' · nuovo'));
   meta.className = 'review-meta';
   const body = node('div', message.message);
   body.className = 'review-body';
   const actions = node('div', '');
   actions.className = 'review-actions';
   actions.append(button(message.is_read ? 'Segna da leggere' : 'Segna come letto', async () => {
    await api.table('PATCH', 'contact_messages?id=eq.' + message.id, {is_read: !message.is_read});
    await show();
   }), button('Elimina', async () => {
    if (!window.confirm('Eliminare questo messaggio?')) return;
    await api.table('DELETE', 'contact_messages?id=eq.' + message.id);
    await show();
   }, 'danger'));
   item.append(meta, who, body, actions);
   card.append(item);
  }
  wrap.replaceChildren(card);
 }
 run(show);
 return wrap;
}

/* ---------- Laboratorio: le idee mostrate sul sito ---------- */
function labPanel() {
 const wrap = node('div', '');
 async function showList() {
  const projects = await api.table('GET', 'lab_projects?select=slug,public_copy,image_url,status&order=slug');
  const card = section('Laboratorio del sito');
  card.append(node('p', 'Le idee presentate nella pagina Laboratorio di nocanty.com, in quattro lingue.'), button('Nuova scheda', () => showEditor(null), 'primary'));
  const list = node('ul', '');
  list.className = 'site-list';
  for (const project of projects) {
   const item = node('li', '');
   const text = node('div', '');
   text.append(node('strong', project.public_copy?.it?.title || project.slug), node('small', (project.status === 'published' ? 'Pubblicata' : 'Bozza') + ' · ' + project.slug));
   item.append(text, button('Modifica', () => showEditor(project)));
   list.append(item);
  }
  if (!projects.length) card.append(node('p', 'Nessuna scheda.'));
  card.append(list);
  wrap.replaceChildren(card);
 }
 function showEditor(project) {
  if (!mayLeave()) return;
  dirty = false;
  const card = section(project ? 'Modifica scheda' : 'Nuova scheda');
  const slug = textInput(project?.slug, 120);
  slug.readOnly = Boolean(project);
  const image = textInput(project?.image_url, 500);
  const status = choice([['draft', 'Bozza'], ['published', 'Pubblicata']], project?.status || 'draft');
  const copy = {};
  const form = node('div', '');
  form.className = 'site-form';
  form.append(labeled('Indirizzo', slug), labeled('Immagine', image), labeled('Stato', status));
  for (const [locale, language] of labLocales) {
   const box = node('details', '');
   box.open = locale === 'it';
   box.append(node('summary', language));
   copy[locale] = {};
   for (const [field, label, long] of labFields) {
    const value = project?.public_copy?.[locale]?.[field];
    copy[locale][field] = long ? textArea(value, 4, 1200) : textInput(value, 180);
    box.append(labeled(label, copy[locale][field]));
   }
   form.append(box);
  }
  const actions = node('div', '');
  actions.className = 'review-actions';
  actions.append(button('Salva', async () => {
   const values = Object.fromEntries(Object.entries(copy).map(([locale, fields]) => [locale, Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value]))]));
   const input = labInput({slug: slug.value, image_url: image.value, status: status.value, public_copy: values});
   if (typeof input === 'string') { feedback.textContent = input; return; }
   await api.table('POST', 'lab_projects?on_conflict=slug', {...input, updated_at: new Date().toISOString()}, {Prefer: 'return=representation,resolution=merge-duplicates'});
   dirty = false;
   await showList();
   feedback.textContent = 'Scheda salvata.';
  }, 'primary'), button('Torna all’elenco', async () => { if (mayLeave()) { dirty = false; await showList(); } }));
  card.append(form, actions);
  wrap.replaceChildren(card);
 }
 run(showList);
 return wrap;
}

/* ---------- Post social: impostazioni dei post quotidiani, account collegati, calendario ---------- */
const kindNames = {articolo: 'Dall’articolo', grafico: 'Grafico', scritta: 'Scritta'};
const outcomeText = {collegato: 'Account collegati.', rifiutato: 'Collegamento annullato su Facebook.', 'non-valido': 'Collegamento scaduto: riprova.',
 'manca-app': 'Manca l’app Meta sul sito: va creata prima di collegare.', errore: 'Collegamento non riuscito: riprova.'};
function socialDailyCard(settings) {
 const daily = settings.social_daily || {enabled: true, channels: ['facebook'], auto_publish: true, graphic: {per_day: 1, time: '07:30'}, text: {per_day: 1, time: '18:30'}};
 const card = section('Post quotidiani');
 card.append(node('p', 'Nel giro settimanale l’IA prepara i post di ogni giorno della settimana: il mattino uno grafico (immagine di ChatGPT), la sera uno di sola scritta su sfondo. Firma: logo AN e #nocanty. Giorni del giro e scadenza si cambiano in Marketing → Console.'));
 const form = node('div', '');
 form.className = 'limits-form';
 const enabled = node('input', ''); enabled.type = 'checkbox'; enabled.checked = daily.enabled;
 const auto = node('input', ''); auto.type = 'checkbox'; auto.checked = daily.auto_publish;
 const number = value => { const input = textInput(String(value)); input.type = 'number'; input.min = '0'; input.max = '3'; return input; };
 const time = value => { const input = textInput(value); input.type = 'time'; return input; };
 const gCount = number(daily.graphic.per_day), gTime = time(daily.graphic.time), tCount = number(daily.text.per_day), tTime = time(daily.text.time);
 const channelBoxes = Object.entries(socialLabels).map(([id, label]) => {
  const box = node('input', ''); box.type = 'checkbox'; box.checked = daily.channels.includes(id);
  const wrapLabel = labeled(label, box); wrapLabel.classList.add('site-check');
  return [id, box, wrapLabel];
 });
 const e = labeled('Attivi', enabled); e.classList.add('site-check');
 const a = labeled('Escono da soli, senza approvazione', auto); a.classList.add('site-check');
 form.append(labeled('Grafici al giorno', gCount), labeled('Orario dei grafici', gTime), labeled('Scritte al giorno', tCount), labeled('Orario delle scritte', tTime));
 const channels = node('div', ''); channels.className = 'channel-checks'; channels.append(node('strong', 'Dove escono'), ...channelBoxes.map(([, , label]) => label));
 const actions = node('div', ''); actions.className = 'review-actions';
 actions.append(button('Salva', async () => {
  await api.saveSocialDaily({enabled: enabled.checked, auto_publish: auto.checked, channels: channelBoxes.filter(([, box]) => box.checked).map(([id]) => id),
   graphic: {per_day: Number(gCount.value), time: gTime.value}, text: {per_day: Number(tCount.value), time: tTime.value}});
  dirty = false;
  feedback.textContent = 'Impostazioni salvate: valgono dai prossimi post preparati.';
 }, 'primary'));
 card.append(e, a, form, channels, actions);
 return card;
}
function socialPanel() {
 const wrap = node('div', '');
 async function show() {
  const [posts, accounts, settings] = await Promise.all([
   api.table('GET', 'social_posts?select=id,kind,channel,body,image_url,scheduled_at,status,error,note,blog_posts(title_it)&order=scheduled_at.desc&limit=200'),
   api.table('GET', 'social_accounts?select=channel,account_name,status'),
   api.marketingSettings()
  ]);
  const outcome = new URLSearchParams(location.search).get('esito');
  if (outcome) { feedback.textContent = outcomeText[outcome] || ''; history.replaceState(null, '', location.pathname + location.hash); }
  const connect = section('Account collegati');
  connect.append(node('p', accounts.length ? accounts.map(account => (socialLabels[account.channel] || account.channel) + ': ' + (account.account_name || '') + (account.status === 'connected' ? '' : ' (' + account.status + ')')).join(' · ') : 'Nessun account collegato: i post si preparano ma non possono uscire.'));
  connect.append(button(accounts.some(account => account.channel === 'facebook') ? 'Ricollega Facebook e Instagram' : 'Collega Facebook e Instagram', async () => {
   const ticket = await api.connectTicket('meta');
   location.href = 'https://www.nocanty.com/api/public/oauth/meta/start?ticket=' + encodeURIComponent(ticket);
  }, 'primary'));
  const list = section('Calendario dei post');
  if (!posts.length) list.append(node('p', 'Nessun post in calendario.'));
  for (const post of posts) {
   const item = node('article', '');
   item.className = 'review-item social-item';
   if (post.image_url) { const img = node('img', ''); img.src = post.image_url; img.alt = 'Immagine del post'; img.loading = 'lazy'; img.className = 'zoomable'; item.append(img); }
   else if (post.kind === 'grafico' || post.kind === 'scritta') item.append(node('p', 'Immagine in preparazione…'));
   const text = node('div', '');
   const meta = node('p', [kindNames[post.kind] || '', socialLabels[post.channel] || post.channel, siteDate.format(new Date(post.scheduled_at)), socialStatusLabels[post.status] || post.status].filter(Boolean).join(' · '));
   meta.className = 'review-meta';
   const body = node('div', post.body);
   body.className = 'review-body';
   text.append(meta);
   if (post.blog_posts?.title_it) text.append(node('h3', post.blog_posts.title_it));
   text.append(body);
   if (post.status === 'error' && post.error) text.append(node('p', 'Motivo: ' + post.error));
   if (post.note) text.append(node('p', post.note));
   if (['needs_approval', 'scheduled', 'error'].includes(post.status)) {
    const actions = node('div', '');
    actions.className = 'review-actions';
    if (post.status !== 'scheduled') actions.append(button('Approva', async () => {
     await api.table('PATCH', 'social_posts?id=eq.' + post.id, {status: 'scheduled', error: null, note: null});
     await show();
    }, 'primary'));
    actions.append(button('Correggi', () => {
     const area = textArea(post.body, 8);
     const when = textInput(toZoneInput(new Date(post.scheduled_at)));
     when.type = 'datetime-local';
     body.replaceWith(labeled('Testo', area));
     actions.replaceChildren(labeled('Uscita (ora di Lugano)', when), button('Salva e approva', async () => {
      const date = fromZoneInput(when.value);
      if (!area.value.trim() || !date) { feedback.textContent = 'Servono testo e data validi.'; return; }
      await api.table('PATCH', 'social_posts?id=eq.' + post.id, {body: area.value, scheduled_at: date.toISOString(), status: 'scheduled', error: null, note: null});
      dirty = false;
      await show();
     }, 'primary'));
    }), button('Elimina', async () => {
     if (!window.confirm('Eliminare questo post?')) return;
     await api.table('DELETE', 'social_posts?id=eq.' + post.id);
     await show();
    }, 'danger'));
    text.append(actions);
   }
   item.append(text);
   list.append(item);
  }
  wrap.replaceChildren(connect, socialDailyCard(settings), list);
 }
 run(show);
 return wrap;
}

/* ---------- Marketing → Risultati: Google Analytics + Iscritti ---------- */
const channelLabels = {'Organic Search': 'Google e motori di ricerca', Direct: 'Diretto (indirizzo scritto o salvato)', Referral: 'Altri siti',
 'Organic Social': 'Social', Email: 'Email e newsletter', 'Paid Search': 'Annunci a pagamento', Unassigned: 'Non attribuito', 'Organic Video': 'Video'};
const formLabels = {newsletter: 'Newsletter', guida: 'Guida gratuita', 'avviso-libro': 'Avviso libro', candidatura: 'Candidatura', contatto: 'Messaggio', 'invito-cria': 'Invito Cria', '(not set)': '—'};
function simpleTable(titles, rows) {
 const wrapper = node('div', '');
 wrapper.className = 'table-scroll';
 if (!rows.length) { wrapper.append(node('p', 'Ancora nessun dato in questo periodo.')); return wrapper; }
 const table = node('table', '');
 const head = node('tr', '');
 for (const title of titles) head.append(node('th', title));
 const thead = node('thead', '');
 thead.append(head);
 const body = node('tbody', '');
 for (const cells of rows) {
  const row = node('tr', '');
  for (const cell of cells) row.append(node('td', String(cell)));
  body.append(row);
 }
 table.append(thead, body);
 wrapper.append(table);
 return wrapper;
}
function resultsPanel() {
 const wrap = node('div', '');
 let days = 28;
 async function show() {
  wrap.replaceChildren(node('p', 'Caricamento dei risultati…'));
  const [ga, contacts] = await Promise.all([api.fn('nocanty-risultati', {days}).catch(error => ({connected: true, error: error.message})), api.contacts()]);
  const since = Date.now() - days * 86400000;
  const recent = contacts.filter(contact => new Date(contact.created_at).getTime() >= since);
  const children = [];
  const period = section('Periodo');
  const choose = choice([['7', 'Ultimi 7 giorni'], ['28', 'Ultimi 28 giorni'], ['90', 'Ultimi 90 giorni'], ['365', 'Ultimo anno']], String(days));
  choose.addEventListener('change', () => { days = Number(choose.value); run(show); });
  period.append(choose);
  children.push(period);
  const metrics = node('div', '');
  metrics.className = 'area-metrics';
  const leads = (ga.leads || []).reduce((sum, row) => sum + row.eventCount, 0);
  metrics.append(metric('Persone', ga.totals?.activeUsers ?? '—'), metric('Visite', ga.totals?.sessions ?? '—'),
   metric('Nuovi iscritti', recent.length), metric('Iscrizioni e contatti misurati', ga.connected && !ga.error ? leads : '—'));
  children.push(metrics);
  if (!ga.connected) {
   const card = section('Google Analytics');
   card.append(node('p', 'Il sito misura già le visite (con il consenso del visitatore). Manca il collegamento per leggerle qui: appena è attivo compaiono provenienza, pagine più lette e da dove arrivano gli iscritti.'));
   children.push(card);
  } else if (ga.error) {
   const card = section('Google Analytics');
   card.append(node('p', 'I dati di Google Analytics non sono disponibili in questo momento: ' + ga.error));
   children.push(card);
  } else {
   const sources = section('Da dove arrivano le visite');
   sources.append(simpleTable(['Canale', 'Fonte', 'Visite', 'Persone'], ga.sources.map(row => [channelLabels[row.sessionDefaultChannelGroup] || row.sessionDefaultChannelGroup, row.sessionSource, row.sessions, row.activeUsers])));
   const leadCard = section('Chi si iscrive o scrive, e da dove arriva');
   leadCard.append(simpleTable(['Fonte della visita', 'Modulo', 'Quante volte'], ga.leads.map(row => [row.sessionSource, formLabels[row['customEvent:form_name']] || row['customEvent:form_name'], row.eventCount])));
   const pages = section('Pagine più lette');
   pages.append(simpleTable(['Pagina', 'Visualizzazioni'], ga.pages.map(row => [row.pagePath, row.screenPageViews])));
   children.push(sources, leadCard, pages);
  }
  const lists = new Map();
  for (const contact of recent) for (const list of contact.lists) lists.set(list, (lists.get(list) || 0) + 1);
  const sourcesDb = new Map();
  for (const contact of recent) sourcesDb.set(contact.source || '—', (sourcesDb.get(contact.source || '—') || 0) + 1);
  const db = section('Nuovi iscritti nel periodo');
  db.append(node('p', 'Contati direttamente negli Iscritti, anche quando il visitatore non ha accettato le statistiche.'),
   simpleTable(['Lista', 'Persone'], [...lists].sort((a, b) => b[1] - a[1])),
   simpleTable(['Modulo di provenienza', 'Persone'], [...sourcesDb].sort((a, b) => b[1] - a[1])));
  children.push(db);
  wrap.replaceChildren(...children);
 }
 run(show);
 return wrap;
}

/* Panoramica: le visite degli ultimi 28 giorni, con rimando ai Risultati */
function visitsSummary() {
 const card = section('Visite al sito · ultimi 28 giorni');
 const status = node('p', 'Caricamento…');
 card.append(status);
 run(async () => {
  const [ga, contacts] = await Promise.all([api.fn('nocanty-risultati', {days: 28}).catch(() => ({error: true})), api.contacts()]);
  const since = Date.now() - 28 * 86400000;
  const row = node('div', '');
  row.className = 'pipeline';
  const top = (ga.sources || [])[0];
  for (const [label, value] of [
   ['Persone', ga.totals?.activeUsers ?? '—'], ['Visite', ga.totals?.sessions ?? '—'],
   ['Nuovi iscritti', contacts.filter(contact => new Date(contact.created_at).getTime() >= since).length],
   ['Prima fonte', top ? top.sessionSource : '—']
  ]) {
   const cell = node('div', '');
   cell.append(node('b', String(value)), node('small', label));
   row.append(cell);
  }
  status.replaceWith(row);
  if (!ga.connected || ga.error) card.append(node('p', 'Google Analytics non risponde in questo momento.'));
  const link = routeLink('risultati', 'Apri i Risultati completi');
  card.append(link);
 });
 return card;
}

/* ---------- IA e crediti → Lavori: modello, limite di spesa, istruzioni e consumi ---------- */
const modelOptions = {
 anthropic: [['claude-sonnet-5-5', 'Claude Sonnet 5.5 · consigliato'], ['claude-opus-5-5', 'Claude Opus 5.5 · più bravo, costa il doppio'], ['claude-haiku-5-5', 'Claude Haiku 5.5 · economico']],
 openai: [['gpt-image-1.5', 'ChatGPT · GPT Image 1.5']]
};
const money = value => '$ ' + Number(value || 0).toFixed(2);
function aiJobsPanel() {
 const wrap = node('div', '');
 async function show() {
  const state = await api.aiSettings();
  const children = [];
  const intro = section('Chi fa cosa');
  intro.append(node('p', 'I testi li scrive Claude, le immagini ChatGPT. Ogni lavoro ha un limite di spesa al mese: se lo raggiunge si ferma fino al mese dopo. Le cifre sono in dollari, come li addebitano Anthropic e OpenAI.'));
  const total = Object.values(state.spent).reduce((sum, value) => sum + Number(value), 0);
  const limit = Object.values(state.jobs).reduce((sum, job) => sum + Number(job.limit_usd), 0);
  intro.append(node('p', 'Questo mese: ' + money(total) + ' su ' + money(limit) + '.'));
  children.push(intro);
  for (const [id, job] of Object.entries(state.jobs)) {
   const card = section(job.label);
   const spent = Number(state.spent[id] || 0);
   const bar = node('div', '');
   bar.className = 'spend-bar';
   const fill = node('span', '');
   fill.style.width = Math.min(100, job.limit_usd ? spent / job.limit_usd * 100 : 100) + '%';
   bar.append(fill);
   card.append(node('p', 'Speso questo mese: ' + money(spent) + ' su ' + money(job.limit_usd) + (spent >= job.limit_usd ? ' · fermo fino al mese prossimo' : '')), bar);
   const form = node('div', '');
   form.className = 'site-form';
   const model = choice(modelOptions[job.provider] || [[job.model, job.model]], job.model);
   const limitInput = textInput(String(job.limit_usd));
   limitInput.type = 'number';
   limitInput.min = '0';
   limitInput.max = '1000';
   limitInput.step = '1';
   const instructions = textArea(job.instructions, 4, 4000);
   instructions.placeholder = id === 'immagini' ? 'Stile delle immagini' : 'Linee editoriali, tono, cose da evitare';
   form.append(labeled('Modello', model), labeled('Limite al mese (dollari)', limitInput), labeled('Istruzioni', instructions));
   const actions = node('div', '');
   actions.className = 'review-actions';
   actions.append(button('Salva', async () => {
    await api.saveAiJob(id, model.value, Number(limitInput.value), instructions.value);
    dirty = false;
    await show();
    feedback.textContent = 'Impostazioni salvate: valgono dal prossimo lavoro.';
   }, 'primary'));
   card.append(form, actions);
   children.push(card);
  }
  const history = section('Consumi dei mesi');
  const names = Object.fromEntries(Object.entries(state.jobs).map(([id, job]) => [id, job.label]));
  history.append(simpleTable(['Mese', 'Lavoro', 'Chiamate', 'Spesa'], state.history.map(row => [row.month, names[row.job] || row.job, row.calls, money(row.cost)])));
  children.push(history);
  wrap.replaceChildren(...children);
 }
 run(show);
 return wrap;
}

/* ---------- Documenti e Knowledge Base → Knowledge Base ---------- */
const kbJobs = [['articoli', 'Articoli e newsletter'], ['social', 'Post per i social']];
function kbPanel() {
 const wrap = node('div', '');
 async function showList() {
  const sources = await api.kbList();
  const card = section('Knowledge Base');
  card.append(node('p', 'I testi da cui l’IA scrive: capitoli dei tuoi libri, il metodo, appunti. Incolla il testo o carica un file .txt o .md. Accendi una fonte e scegli quali lavori la usano.'),
   button('Nuova fonte', () => showEditor(null), 'primary'));
  const list = node('ul', '');
  list.className = 'site-list';
  for (const source of sources) {
   const item = node('li', '');
   const text = node('div', '');
   const used = kbJobs.filter(([id]) => source.jobs.includes(id)).map(([, label]) => label).join(', ') || 'nessun lavoro';
   text.append(node('strong', source.title), node('small', (source.active ? 'Attiva' : 'Spenta') + ' · ' + Math.round(source.content.length / 1000) + ' mila caratteri · usata da: ' + used));
   item.append(text, button('Modifica', () => showEditor(source)));
   list.append(item);
  }
  if (!sources.length) card.append(node('p', 'Ancora nessuna fonte: per ora l’IA usa i riassunti delle 6 fasi del metodo.'));
  card.append(list);
  wrap.replaceChildren(card);
 }
 function showEditor(source) {
  if (!mayLeave()) return;
  dirty = false;
  const card = section(source ? 'Modifica fonte' : 'Nuova fonte');
  const title = textInput(source?.title, 200);
  const content = textArea(source?.content, 18, 400000);
  const file = node('input', '');
  file.type = 'file';
  file.accept = '.txt,.md,text/plain,text/markdown';
  file.addEventListener('change', async () => {
   const chosen = file.files?.[0];
   if (!chosen) return;
   content.value = await chosen.text();
   if (!title.value) title.value = chosen.name.replace(/\.(txt|md)$/i, '');
   dirty = true;
  });
  const active = node('input', '');
  active.type = 'checkbox';
  active.checked = source ? source.active : true;
  const activeLabel = labeled('Fonte attiva', active);
  activeLabel.classList.add('site-check');
  const jobChecks = kbJobs.map(([id, label]) => {
   const box = node('input', '');
   box.type = 'checkbox';
   box.checked = source ? source.jobs.includes(id) : true;
   const wrapLabel = labeled('Usata da: ' + label, box);
   wrapLabel.classList.add('site-check');
   return [id, box, wrapLabel];
  });
  const form = node('div', '');
  form.className = 'site-form';
  form.append(labeled('Titolo', title), labeled('Carica un file (facoltativo)', file), labeled('Testo', content), activeLabel, ...jobChecks.map(([, , label]) => label));
  const actions = node('div', '');
  actions.className = 'review-actions';
  actions.append(button('Salva', async () => {
   if (!title.value.trim()) { feedback.textContent = 'Serve un titolo.'; return; }
   await api.kbSave(source?.id || null, title.value, content.value, active.checked, jobChecks.filter(([, box]) => box.checked).map(([id]) => id));
   dirty = false;
   await showList();
   feedback.textContent = 'Fonte salvata.';
  }, 'primary'), button('Torna all’elenco', async () => { if (mayLeave()) { dirty = false; await showList(); } }));
  if (source) actions.append(button('Elimina', async () => {
   if (!window.confirm('Eliminare questa fonte?')) return;
   await api.kbDelete(source.id);
   dirty = false;
   await showList();
  }, 'danger'));
  card.append(form, actions);
  wrap.replaceChildren(card);
 }
 run(showList);
 return wrap;
}

/* ---------- Console marketing: resoconto di ciò che è attivo, interruttore IA, controllo dell'agente ---------- */
const dayNames = ['lunedì','martedì','mercoledì','giovedì','venerdì','sabato','domenica'];
function marketingOverview() {
 const wrap = node('div', '');
 async function show() {
  const [settings, items, posts, accounts, check] = await Promise.all([
   api.marketingSettings(),
   api.marketingItems(),
   api.table('GET', 'social_posts?select=kind,status,scheduled_at&scheduled_at=gte.' + encodeURIComponent(new Date().toISOString()) + '&limit=500'),
   api.table('GET', 'social_accounts?select=channel,account_name,status'),
   api.lastMarketingCheck()
  ]);
  const on = settings.ai_enabled !== false;
  const children = [];
  const head = section('Resoconto del marketing');
  const toggle = node('input', ''); toggle.type = 'checkbox'; toggle.checked = on;
  toggle.addEventListener('change', () => run(async () => {
   await api.saveMarketingAi(toggle.checked);
   feedback.textContent = toggle.checked ? 'Marketing IA acceso: l’IA riprende a preparare i contenuti.' : 'Marketing IA spento: l’IA non prepara più niente, escono solo i contenuti che programmi tu.';
   await show();
  }));
  const switchLabel = labeled(on ? 'Marketing IA acceso' : 'Marketing IA spento: tutto manuale', toggle); switchLabel.classList.add('site-check', 'ai-switch');
  head.append(switchLabel);
  const cycle = settings.cycle || {prepare_day: 5, prepare_time: '09:00', approve_day: 7, approve_time: '23:59', start_day: 1};
  const daily = settings.social_daily || {};
  const waitingItems = (items.items || []).filter(item => item.status === 'waiting').length;
  const waitingPosts = posts.filter(post => post.status === 'needs_approval').length;
  const scheduled = posts.filter(post => post.status === 'scheduled').length + (items.items || []).filter(item => item.status === 'approved').length;
  const connected = accounts.filter(account => account.status === 'connected').map(account => socialLabels[account.channel] || account.channel);
  const lines = [
   ['Giro settimanale', on ? 'L’IA prepara il ' + dayNames[cycle.prepare_day - 1] + ' alle ' + cycle.prepare_time + ', approvi entro ' + dayNames[cycle.approve_day - 1] + ' alle ' + cycle.approve_time + ', si esce da ' + dayNames[cycle.start_day - 1] + '.' : 'Fermo: Marketing IA spento.'],
   ['Ogni settimana', (settings.limits?.articles ?? 0) + ' articoli, ' + (settings.limits?.newsletters ?? 0) + ' newsletter.'],
   ['Post quotidiani', daily.enabled ? (daily.graphic?.per_day ?? 0) + ' grafici alle ' + (daily.graphic?.time || '') + ', ' + (daily.text?.per_day ?? 0) + ' scritte alle ' + (daily.text?.time || '') + ' su ' + (daily.channels || []).map(id => socialLabels[id] || id).join(' e ') + (daily.auto_publish ? ', escono senza approvazione.' : ', da approvare.') : 'Spenti.'],
   ['Account collegati', connected.length ? connected.join(', ') : 'Nessuno: i post si preparano ma non possono uscire.'],
   ['Da approvare', (waitingItems + waitingPosts) + ' (' + waitingItems + ' tra articoli e newsletter, ' + waitingPosts + ' post).'],
   ['In programma', scheduled + ' contenuti approvati che escono da soli.']
  ];
  for (const [label, text] of lines) {
   const row = node('div', ''); row.className = 'row';
   row.append(node('strong', label), node('span', text));
   head.append(row);
  }
  children.push(head);
  const agent = section('Agente di controllo');
  agent.append(node('p', 'Ogni mattina alle 08:00 controlla che i compiti siano fatti: giro della settimana, post pronti, scadenze di approvazione, uscite non riuscite, account social, limiti e credito delle IA. Se qualcosa non va ti scrive un’email.'));
  if (check) {
   agent.append(node('p', 'Ultimo controllo: ' + siteDate.format(new Date(check.checked_at)) + (check.emailed ? ' · email inviata' : '')));
   const list = node('ul', ''); list.className = 'check-list';
   for (const finding of check.findings || []) {
    const item = node('li', finding.text); item.className = 'check-' + finding.level;
    list.append(item);
   }
   agent.append(list);
  } else agent.append(node('p', 'Nessun controllo ancora: il primo è domani alle 08:00.'));
  const actions = node('div', ''); actions.className = 'review-actions';
  actions.append(button('Controlla adesso', async () => {
   await api.requestMarketingCheck();
   feedback.textContent = 'Controllo richiesto: il resoconto si aggiorna entro una decina di minuti.';
  }));
  agent.append(actions);
  children.push(agent);
  wrap.replaceChildren(...children);
 }
 run(show);
 return wrap;
}

/* ---------- Marketing automatico IA (Imprenditori) e Academy IA: chi decide, calendario unico, obiettivi e limiti ---------- */
const audienceNames = {imprenditori: 'Imprenditori', academy: 'Academy'};
const planChannels = [['blog','Blog'],['newsletter','Newsletter'],['facebook','Facebook'],['instagram','Instagram'],['linkedin','LinkedIn'],['tiktok','TikTok'],['x','X'],['telegram','Telegram']];
const planDays = ['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const goalLabels = {
 imprenditori: [['iscrizioni','Iscrizioni alla newsletter'],['candidature','Idee presentate da valutare'],['visite','Visite da Google e social'],['contatti','Messaggi dal sito']],
 academy: [['iscrizioni_academy','Iscrizioni all’Academy'],['guida','Download della guida gratuita'],['visite_academy','Visite alle pagine Academy'],['paganti','Corsi pagati']]
};
const weightOptions = [['alta','Alta'],['media','Media'],['bassa','Bassa'],['no','Non conta']];
const minutesOf = time => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
// Controlli dal vivo del calendario: rosso = due pubblici a meno di 2 ore lo stesso giorno (non si salva), giallo = stesso social, stesso giorno.
function planWarnings(plan) {
 const red = [], yellow = [];
 for (let day = 1; day <= 7; day++) {
  const slots = [];
  for (const [channel] of planChannels) for (const value of plan[channel]?.[day] || []) {
   const [time, who] = value.split('|');
   slots.push({channel, time, academy: who === 'academy'});
  }
  const social = slots.filter(slot => !['blog', 'newsletter'].includes(slot.channel));
  for (const a of social.filter(slot => !slot.academy)) for (const b of social.filter(slot => slot.academy)) {
   if (Math.abs(minutesOf(a.time) - minutesOf(b.time)) < 120) red.push(planDays[day - 1] + ': Imprenditori ' + a.time + ' (' + a.channel + ') e Academy ' + b.time + ' (' + b.channel + ') a meno di 2 ore.');
   else if (a.channel === b.channel) yellow.push(planDays[day - 1] + ': tutti e due i pubblici su ' + a.channel + '.');
  }
 }
 return {red: [...new Set(red)], yellow: [...new Set(yellow)]};
}
function planEditor(initial, audience) {
 const plan = JSON.parse(JSON.stringify(initial || {}));
 const card = section('Calendario unico delle uscite');
 card.append(node('p', 'Uguale per i due pubblici. In ogni casella gli orari di uscita (ora di Lugano); il pulsantino I o A dice per chi è: Imprenditori o Academy. Un clic lo cambia.'));
 const table = node('table', ''); table.className = 'plan-grid';
 const warnings = node('div', ''); warnings.className = 'plan-warnings';
 const totals = node('p', '');
 const save = node('button', 'Salva piano'); save.type = 'button'; save.className = 'primary';
 function draw() {
  table.replaceChildren();
  const head = node('tr', '');
  head.append(node('th', ''));
  for (const [, label] of planChannels) head.append(node('th', label));
  table.append(head);
  planDays.forEach((dayName, i) => {
   const day = String(i + 1);
   const row = node('tr', '');
   row.append(node('th', dayName));
   for (const [channel] of planChannels) {
    const cell = node('td', '');
    const list = plan[channel]?.[day] || [];
    list.forEach((value, index) => {
     const [time, who] = value.split('|');
     const chip = node('span', ''); chip.className = 'plan-chip' + (who === 'academy' ? ' academy' : '') + ((who === 'academy') === (audience === 'academy') ? ' mine' : '');
     const timeInput = node('input', ''); timeInput.type = 'time'; timeInput.value = time;
     timeInput.addEventListener('change', () => { list[index] = timeInput.value + (who === 'academy' ? '|academy' : ''); dirty = true; check(); });
     const tag = node('button', who === 'academy' ? 'A' : 'I'); tag.type = 'button'; tag.title = who === 'academy' ? 'Academy: clic per Imprenditori' : 'Imprenditori: clic per Academy';
     tag.addEventListener('click', () => { list[index] = time + (who === 'academy' ? '' : '|academy'); dirty = true; draw(); });
     const remove = node('button', '×'); remove.type = 'button'; remove.title = 'Togli';
     remove.addEventListener('click', () => { list.splice(index, 1); if (!list.length) delete plan[channel][day]; dirty = true; draw(); });
     chip.append(timeInput, tag, remove);
     cell.append(chip);
    });
    const add = node('button', '+'); add.type = 'button'; add.className = 'plan-add'; add.title = 'Aggiungi un orario';
    add.addEventListener('click', () => {
     plan[channel] = plan[channel] || {};
     plan[channel][day] = plan[channel][day] || [];
     plan[channel][day].push('09:00' + (audience === 'academy' ? '|academy' : ''));
     dirty = true; draw();
    });
    cell.append(add);
    row.append(cell);
   }
   table.append(row);
  });
  check();
 }
 function check() {
  const {red, yellow} = planWarnings(plan);
  warnings.replaceChildren(...red.map(text => { const p = node('p', text); p.className = 'check-problema'; return p; }), ...yellow.map(text => { const p = node('p', text + ' Si può, ma è sconsigliato.'); p.className = 'check-avviso'; return p; }));
  save.disabled = red.length > 0;
  const count = academy => {
   const n = {blog: 0, newsletter: 0, post: 0};
   for (const [channel] of planChannels) for (const values of Object.values(plan[channel] || {})) for (const value of values) {
    if ((value.endsWith('|academy')) !== academy) continue;
    if (channel === 'blog') n.blog++; else if (channel === 'newsletter') n.newsletter++; else n.post++;
   }
   return n.blog + ' articoli, ' + n.newsletter + ' email, ' + n.post + ' post';
  };
  totals.textContent = 'Imprenditori: ' + count(false) + ' · Academy: ' + count(true) + ' a settimana.';
 }
 save.addEventListener('click', () => run(async () => {
  await api.saveMarketingPlan(plan);
  dirty = false;
  feedback.textContent = 'Piano salvato: vale dal prossimo giro settimanale.';
 }, save));
 const scroll = node('div', ''); scroll.className = 'plan-scroll'; scroll.append(table);
 const actions = node('div', ''); actions.className = 'review-actions'; actions.append(save);
 card.append(scroll, warnings, totals, actions);
 draw();
 return card;
}
function marketingAudiencePage(audience) {
 const wrap = node('div', '');
 async function show() {
  const settings = await api.marketingSettings();
  const all = settings.audiences && !Array.isArray(settings.audiences) ? settings.audiences : {};
  const value = all[audience] || {decide: 'ia', obiettivi: {}, limiti: {articoli: 1, newsletter: 1, post_giorno: 1, post_settimana: 2}, note: ''};
  const children = [];
  // Interruttore: chi decide giorni e orari per questo pubblico.
  const toggleCard = section('Chi decide giorni e orari · ' + audienceNames[audience]);
  const toggle = node('input', ''); toggle.type = 'checkbox'; toggle.checked = value.decide === 'ia';
  const toggleLabel = labeled(toggle.checked ? 'Decide l’IA' : 'Decidi tu', toggle); toggleLabel.classList.add('site-check', 'ai-switch');
  toggleCard.append(toggleLabel, node('p', toggle.checked
   ? 'L’IA legge i risultati e sceglie argomenti, canali, giorni e orari, solo negli orari liberi del calendario. Scrive l’IA e approvi tu.'
   : 'L’IA scrive un contenuto per ogni orario del calendario segnato per questo pubblico. Scrive l’IA e approvi tu.'));
  children.push(toggleCard);
  children.push(planEditor(settings.plan, audience));
  const goalsCard = section('Obiettivi, indicazioni e limiti');
  goalsCard.append(node('p', toggle.checked ? 'L’IA dà più peso agli obiettivi più importanti e non supera i limiti.' : 'Valgono quando decide l’IA; i limiti valgono sempre.'));
  const form = node('div', ''); form.className = 'site-form';
  const goals = goalLabels[audience].map(([id, label]) => { const select = choice(weightOptions, value.obiettivi?.[id] || 'media'); form.append(labeled(label, select)); return [id, select]; });
  const note = textArea(value.note, 3, 2000); note.placeholder = 'Facoltativo. Per esempio: questo mese puntiamo sulle idee nel settore benessere.';
  const number = (current, max) => { const input = textInput(String(current ?? 0)); input.type = 'number'; input.min = '0'; input.max = String(max); return input; };
  const articles = number(value.limiti?.articoli, 5), newsletter = number(value.limiti?.newsletter, 1), perDay = number(value.limiti?.post_giorno, 3);
  const perWeek = audience === 'academy' ? number(value.limiti?.post_settimana ?? 2, 7) : null;
  form.append(labeled('Indicazioni per l’IA', note), labeled('Articoli a settimana (0–5)', articles), labeled(audience === 'academy' ? 'Newsletter ogni 2 settimane (0–1)' : 'Newsletter a settimana (0–1)', newsletter), labeled('Post al giorno per canale (0–3)', perDay));
  if (perWeek) form.append(labeled('Post a settimana per canale (0–7)', perWeek));
  const actions = node('div', ''); actions.className = 'review-actions';
  const collect = decide => ({decide, obiettivi: Object.fromEntries(goals.map(([id, select]) => [id, select.value])), note: note.value,
   limiti: {articoli: Number(articles.value), newsletter: Number(newsletter.value), post_giorno: Number(perDay.value), ...(perWeek ? {post_settimana: Number(perWeek.value)} : {})}});
  toggle.addEventListener('change', () => run(async () => {
   await api.saveMarketingAudience(audience, collect(toggle.checked ? 'ia' : 'io'));
   dirty = false;
   feedback.textContent = toggle.checked ? 'Ora decide l’IA: il primo piano arriva al prossimo giro settimanale.' : 'Ora decidi tu: l’IA segue il tuo calendario.';
   await show();
  }));
  actions.append(button('Salva obiettivi e limiti', async () => {
   await api.saveMarketingAudience(audience, collect(toggle.checked ? 'ia' : 'io'));
   dirty = false;
   feedback.textContent = 'Obiettivi e limiti salvati.';
  }, 'primary'));
  goalsCard.append(form, actions);
  children.push(goalsCard);
  const go = section('Da approvare');
  go.append(node('p', 'I contenuti si approvano in Contenuti → Da approvare.'), routeLink('contenuti', 'Vai a Da approvare'));
  children.push(go);
  wrap.replaceChildren(...children);
 }
 run(show);
 return wrap;
}

/* ---------- Impostazioni marketing → Regole per i contenuti: linee editoriali per pubblico e parole vietate ---------- */
function marketingRulesPanel() {
 const wrap = node('div', '');
 async function show() {
  const settings = await api.marketingSettings();
  const lines = settings.linee || {};
  const card = section('Regole per i contenuti');
  card.append(node('p', 'L’IA rilegge queste regole a ogni giro e le segue alla lettera. Un contenuto con una parola vietata viene rifiutato prima ancora di arrivare in Da approvare.'));
  const form = node('div', ''); form.className = 'site-form';
  const imprenditori = textArea(lines.imprenditori, 8, 6000);
  const academy = textArea(lines.academy, 8, 6000);
  const banned = textArea((settings.parole_vietate || []).join(', '), 3, 4000);
  banned.placeholder = 'Parole o frasi separate da virgola';
  form.append(labeled('Linee editoriali · Imprenditori', imprenditori), labeled('Linee editoriali · Academy', academy), labeled('Parole vietate (per tutti e due i pubblici)', banned));
  const actions = node('div', ''); actions.className = 'review-actions';
  actions.append(button('Salva', async () => {
   await api.saveMarketingRules({imprenditori: imprenditori.value, academy: academy.value}, banned.value.split(',').map(word => word.trim()).filter(Boolean));
   dirty = false;
   feedback.textContent = 'Regole salvate: valgono dal prossimo giro.';
  }, 'primary'));
  card.append(form, actions);
  const last = settings.last_compito;
  const who = section('Chi scrive');
  who.append(node('p', 'I contenuti della settimana li scrive il compito programmato di Claude, ogni venerdì alle 8:51, con il tuo abbonamento. Se alle 10:30 non ha mandato niente, scrive l’API di riserva e l’agente di controllo te lo segnala.'));
  if (last) who.append(node('p', 'Ultimo invio del compito: ' + siteDate.format(new Date(last.quando)) + ' · ' + last.articoli + ' articoli, ' + last.newsletter + ' newsletter, ' + last.post + ' post.'));
  wrap.replaceChildren(card, who);
 }
 run(show);
 return wrap;
}

/* ---------- Impostazioni marketing → Formati dei post: da dove vengono le foto, modelli per social, foto di Antonio ---------- */
const modelNames = [['metafora_frase','Metafora + frase'],['metafora_muta','Metafora muta'],['bianco_nero','Bianco e nero'],['volto','Antonio + frase'],['carosello','Carosello'],['scritta','Scritta']];
const formatChannels = [['facebook','Facebook'],['instagram','Instagram'],['linkedin','LinkedIn']];
function marketingFormatsPanel() {
 const wrap = node('div', '');
 async function show() {
  const [settings, photos] = await Promise.all([api.marketingSettings(), api.facePhotos()]);
  const children = [];
  const source = section('Da dove vengono le foto');
  const mode = choice([['unsplash','Unsplash: foto vere, gratis'],['chatgpt','ChatGPT: illustrazioni su misura (serve credito OpenAI)']], settings.immagini || 'unsplash');
  source.append(node('p', 'L’IA sceglie la foto con poche parole; il sito ci scrive sopra la frase e aggiunge la firma AN e #nocanty. Con ChatGPT, se non risponde, si usa comunque Unsplash.'), labeled('Foto dei post', mode));
  const sourceActions = node('div', ''); sourceActions.className = 'review-actions';
  sourceActions.append(button('Salva', async () => { await api.saveMarketingImages(mode.value); dirty = false; feedback.textContent = 'Scelta salvata: vale dai prossimi post.'; }, 'primary'));
  source.append(sourceActions);
  children.push(source);

  const formats = JSON.parse(JSON.stringify(settings.formati || {}));
  const formatCard = section('Modelli e regole per ogni social');
  formatCard.append(node('p', 'L’IA sceglie il modello di ogni post secondo queste percentuali (devono fare 100) e rispetta lunghezza, hashtag, emoji e invito finale.'));
  const inputs = {};
  for (const [channel, label] of formatChannels) {
   const f = formats[channel] = formats[channel] || {percentuali: {}, max_caratteri: 600, hashtag_n: 3, hashtag_fissi: ['#nocanty'], emoji: 'poche', invito: ''};
   const box = node('div', ''); box.className = 'format-box';
   box.append(node('h3', label));
   const grid = node('div', ''); grid.className = 'site-form';
   const pct = modelNames.map(([id, name]) => { const input = textInput(String(f.percentuali?.[id] ?? 0)); input.type = 'number'; input.min = '0'; input.max = '100'; grid.append(labeled(name + ' %', input)); return [id, input]; });
   const sum = node('p', ''); sum.className = 'format-sum';
   const update = () => { const total = pct.reduce((n, [, input]) => n + Number(input.value || 0), 0); sum.textContent = 'Totale: ' + total + '%'; sum.className = 'format-sum' + (total === 100 ? '' : ' check-problema'); };
   pct.forEach(([, input]) => input.addEventListener('input', update)); update();
   const max = textInput(String(f.max_caratteri)); max.type = 'number';
   const tags = textInput(String(f.hashtag_n)); tags.type = 'number';
   const fixed = textInput((f.hashtag_fissi || []).join(' '));
   const emoji = choice([['nessuna','Nessuna'],['poche','Poche'],['si','Sì']], f.emoji || 'poche');
   const invite = textInput(f.invito || '', 200);
   grid.append(labeled('Testo: caratteri al massimo', max), labeled('Hashtag', tags), labeled('Hashtag sempre presenti', fixed), labeled('Emoji', emoji), labeled('Invito finale', invite));
   box.append(grid, sum);
   formatCard.append(box);
   inputs[channel] = {pct, max, tags, fixed, emoji, invite};
  }
  const formatActions = node('div', ''); formatActions.className = 'review-actions';
  formatActions.append(button('Salva i formati', async () => {
   const value = {};
   for (const [channel] of formatChannels) {
    const x = inputs[channel];
    value[channel] = {percentuali: Object.fromEntries(x.pct.map(([id, input]) => [id, Number(input.value || 0)])), max_caratteri: Number(x.max.value), hashtag_n: Number(x.tags.value),
     hashtag_fissi: x.fixed.value.split(/\s+/).filter(Boolean), emoji: x.emoji.value, invito: x.invite.value};
   }
   await api.saveMarketingFormats(value);
   dirty = false;
   feedback.textContent = 'Formati salvati: l’IA li usa dal prossimo giro.';
  }, 'primary'));
  formatCard.append(formatActions);
  children.push(formatCard);

  const faces = section('Le tue foto (modello «Antonio + frase»)');
  faces.append(node('p', 'Meglio foto luminose, con spazio sotto per la frase. Più sono, meno si ripetono. ' + (photos.length ? photos.length + ' foto caricate.' : 'Nessuna foto: finché non ne carichi, l’IA non usa questo modello.')));
  const gallery = node('div', ''); gallery.className = 'face-gallery';
  for (const name of photos) {
   const item = node('div', '');
   const img = node('img', ''); img.src = api.publicFile(name); img.alt = 'Foto di Antonio'; img.className = 'zoomable'; img.loading = 'lazy';
   item.append(img, button('Togli', async () => { if (!confirm('Togliere questa foto?')) return; await api.removeFacePhoto(name); await show(); }));
   gallery.append(item);
  }
  const file = node('input', ''); file.type = 'file'; file.accept = 'image/jpeg,image/png'; file.multiple = true;
  const upload = button('Carica le foto scelte', async () => {
   if (!file.files.length) { feedback.textContent = 'Scegli prima una o più foto.'; return; }
   for (const f of file.files) {
    if (f.size > 8 * 1024 * 1024) { feedback.textContent = f.name + ' è troppo grande (massimo 8 MB).'; continue; }
    await api.uploadFacePhoto(f);
   }
   feedback.textContent = 'Foto caricate.';
   await show();
  }, 'primary');
  faces.append(gallery, labeled('Aggiungi foto', file), upload);
  children.push(faces);
  wrap.replaceChildren(...children);
 }
 run(show);
 return wrap;
}
