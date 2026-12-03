function createNocantyApi(config, transport = fetch) {
 let token;
 async function request(path, data, authenticated = true, method = 'POST', extra = {}) {
  const headers = {apikey: config.key, 'Content-Type': 'application/json', ...extra};
  if (authenticated) {
   if (!token) throw Object.assign(new Error('Accedi per continuare.'), {status: 401});
   headers.Authorization = 'Bearer ' + token;
  }
  const response = await transport(config.url + path, {
   method, headers, body: data === undefined ? undefined : JSON.stringify(data), cache: 'no-store'
  });
  const result = response.status === 204 ? null : await response.json().catch(() => null);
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
   token = result.access_token;
   return result.user;
  },
  async logout() {
   try { if (token) await request('/auth/v1/logout?scope=local', {}); }
   finally { token = undefined; }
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
