function createNocantyApi(config, transport = fetch, storage = (() => { try { return globalThis.localStorage; } catch { return undefined; } })()) {
 // La sessione resta salvata nel browser: ricaricando la pagina non si deve rifare l'accesso.
 const key = 'nocanty-private-session';
 let token, session;
 function keep(result) {
  session = {access_token: result.access_token, refresh_token: result.refresh_token, expires_at: result.expires_at || Math.floor(Date.now() / 1000) + (result.expires_in || 3600), user: result.user};
  token = session.access_token;
  try { storage?.setItem(key, JSON.stringify(session)); } catch {}
 }
 function forget() {
  token = undefined; session = undefined;
  try { storage?.removeItem(key); } catch {}
 }
 async function renew() {
  const result = await request('/auth/v1/token?grant_type=refresh_token', {refresh_token: session.refresh_token}, false);
  if (!result?.access_token) throw Object.assign(new Error('Sessione scaduta.'), {status: 401});
  keep(result);
 }
 async function request(path, data, authenticated = true, method = 'POST', extra = {}) {
  const headers = {apikey: config.key, 'Content-Type': 'application/json', ...extra};
  if (authenticated && session?.refresh_token && session.expires_at - 60 < Date.now() / 1000) {
   try { await renew(); } catch (error) { forget(); throw Object.assign(new Error('Sessione scaduta: accedi di nuovo.'), {status: 401}); }
  }
  if (authenticated) {
   if (!token) throw Object.assign(new Error('Accedi per continuare.'), {status: 401});
   headers.Authorization = 'Bearer ' + token;
  }
  const response = await transport(config.url + path, {
   method, headers, body: data === undefined ? undefined : JSON.stringify(data), cache: 'no-store'
  });
  const result = response.status === 204 ? null : await response.json().catch(() => null);
  if (response.status === 401 && authenticated) forget();
  if (!response.ok) throw Object.assign(new Error(result?.message || result?.msg || 'Richiesta non riuscita.'), {
   status: response.status, code: result?.code
  });
  return result;
 }
 const rpc = (name, args = {}) => request('/rest/v1/rpc/nocanty_private_' + name, args);
 // Tabelle del sito (articoli, messaggi, laboratorio, post social): il database le concede solo all'amministratore.
 const table = (method, path, data, extra = {}) => request('/rest/v1/' + path, data, true, method, {Prefer: 'return=representation', ...extra});
 return {
  table,
  // Funzioni del server Supabase (per esempio i Risultati da Google Analytics), con la sessione dell'utente.
  fn: (name, data = {}) => request('/functions/v1/' + name, data),
  async login(email, password) {
   const result = await request('/auth/v1/token?grant_type=password', {email,password}, false);
   if (!result?.access_token) throw new Error('Sessione Supabase non disponibile.');
   keep(result);
   return result.user;
  },
  // Riprende la sessione salvata, se c'è ed è ancora valida (la rinnova se è scaduta).
  async restore() {
   try { session = JSON.parse(storage?.getItem(key) || 'null'); } catch { session = null; }
   if (!session?.refresh_token) { forget(); return null; }
   token = session.access_token;
   try {
    if (session.expires_at - 60 < Date.now() / 1000) await renew();
    return session.user || null;
   } catch { forget(); return null; }
  },
  async logout() {
   try { if (token) await request('/auth/v1/logout?scope=local', {}); }
   finally { forget(); }
  },
  companies: () => rpc('companies'),
  dashboard: company => rpc('dashboard', {p_company: company}),
  contacts: () => rpc('contacts'),
  marketingItems: () => rpc('marketing_items'),
  reviewItem: (id, action, title, body) => rpc('review_item', {p_id: id, p_action: action, p_title: title || null, p_body: body || null}),
  requestMarketingRun: () => rpc('request_marketing_run'),
  marketingSettings: () => rpc('marketing_settings'),
  aiSettings: () => rpc('ai_settings'),
  saveAiJob: (job, model, limit, instructions) => rpc('save_ai_job', {p_job: job, p_model: model, p_limit: limit, p_instructions: instructions}),
  kbList: () => rpc('kb_list'),
  saveSocialDaily: value => rpc('save_social_daily', {p_value: value}),
  saveMarketingAi: on => rpc('save_marketing_ai', {p_on: on}),
  requestMarketingCheck: () => rpc('request_marketing_check'),
  lastMarketingCheck: () => rpc('last_marketing_check'),
  saveMarketingAudience: (audience, value) => rpc('save_marketing_audience', {p_audience: audience, p_value: value}),
  saveMarketingPlan: value => rpc('save_marketing_plan', {p_value: value}),
  saveMarketingRules: (lines, banned) => rpc('save_marketing_rules', {p_lines: lines, p_banned: banned}),
  saveMarketingFormats: value => rpc('save_marketing_formats', {p_value: value}),
  saveMarketingImages: mode => rpc('save_marketing_images', {p_mode: mode}),
  // Foto di Antonio nell'archivio blog-covers/volto/ (solo l'amministratore).
  async facePhotos() {
   const list = await request('/storage/v1/object/list/blog-covers', {prefix: 'volto', limit: 200, sortBy: {column: 'created_at', order: 'asc'}});
   return (list || []).filter(item => item.name && !item.name.startsWith('.')).map(item => 'volto/' + item.name);
  },
  publicFile: name => config.url + '/storage/v1/object/public/blog-covers/' + name,
  async uploadFacePhoto(file) {
   const ext = file.type === 'image/png' ? 'png' : 'jpg';
   const name = 'volto/' + (crypto.randomUUID ? crypto.randomUUID() : Date.now()) + '.' + ext;
   if (session?.refresh_token && session.expires_at - 60 < Date.now() / 1000) await renew();
   const response = await transport(config.url + '/storage/v1/object/blog-covers/' + name, {method: 'POST', headers: {apikey: config.key, Authorization: 'Bearer ' + token, 'Content-Type': file.type, 'x-upsert': 'false'}, body: file});
   if (!response.ok) throw Object.assign(new Error('Caricamento non riuscito.'), {status: response.status});
   return name;
  },
  removeFacePhoto: name => request('/storage/v1/object/blog-covers', {prefixes: [name]}, true, 'DELETE'),
  saveMarketingCycle: value => rpc('save_marketing_cycle', {p_value: value}),
  connectTicket: provider => rpc('connect_ticket', {p_provider: provider}),
  kbSave: (id, title, content, active, jobs) => rpc('kb_save', {p_id: id, p_title: title, p_content: content, p_active: active, p_jobs: jobs}),
  kbDelete: id => rpc('kb_delete', {p_id: id}),
  saveMarketingSettings: (decide, articles, newsletters, posts) => rpc('save_marketing_settings', {
   p_decide: decide, p_articles: articles, p_newsletters: newsletters, p_posts: posts
  }),
  addContact: (company, name) => rpc('add_contact', {p_company: company,p_name: name}),
  editWork: (company, record, action, description, rationale, feedback) => rpc({1: 'edit_market', 2: 'edit_niche', 3: 'edit_solution', 4: 'edit_structure', 5: 'edit_commercial', 6: 'edit_action'}[record.stage], {
   p_company: company, p_user: record.user_id, p_action: action, p_revision: record.work?.revision ?? 0,
   p_description: description, p_rationale: rationale, p_feedback: feedback
  }),
  advance: (company, record, approve) => rpc('advance', {
   p_company: company,p_user: record.user_id,p_stage: record.stage,p_approve: approve
  })
 };
}
if (typeof module !== 'undefined') module.exports = {createNocantyApi};
