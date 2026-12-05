// Nocanty — Telegram: il bot pubblica nei gruppi e canali collegati
//   POST (giro automatico, intestazione x-chiave-cron) → post approvati in scadenza, newsletter inviate, nuovi articoli, guide gratuite
//   POST { azione: 'stato' }                 (admin Marketing) → nome del bot, per le istruzioni
//   POST { azione: 'cerca' }                 (admin Marketing) → gruppi e canali dove il bot è stato aggiunto
//   POST { azione: 'prova', gruppo_id }      (admin Marketing) → messaggio di prova nel gruppo/canale
//   POST { azione: 'mio_telegram', fase: 'inizia' | 'verifica' | 'scollega' } (staff) → collega il proprio Telegram (avvisi e chat con il direttore)
//   POST { azione: 'consegna', messaggio_id } (x-chiave-cron, dal database) → manda su Telegram un messaggio del direttore, con i pulsanti Sì / No
//   POST da Telegram (webhook, intestazione X-Telegram-Bot-Api-Secret-Token) → messaggi delle persone del team al direttore, pulsanti, /start,
//          gruppi e canali dove il bot viene aggiunto. Il webhook si imposta da solo alla prima azione «stato» dal pannello.
// Segreti: TELEGRAM_BOT_TOKEN (da @BotFather), CHIAVE_CRON
// Deploy: supabase functions deploy mkt-telegram --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') || ''
const SITE = 'https://www.nocanty.com'
// Lingue attive del modulo (Impostazioni → lingue): la prima è la principale
let LINGUE = ['it']
const LP = () => LINGUE[0]
async function caricaLingue() {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'lingue_attive').maybeSingle()
  try { const v = JSON.parse(data?.valore || '[]'); if (Array.isArray(v) && v.length) LINGUE = v } catch { /* resta il predefinito */ }
}
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const risposta = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const esc = (t: string) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const lg = (l: string) => (LINGUE.includes(l) ? l : LINGUE.includes('en') ? 'en' : LP())   // lingua del gruppo che il sito non ha → inglese se c'è, altrimenti la principale
const pref = (l: string) => (l === LP() ? '' : '/' + l)
const traccia = (url: string, g: any) => `${url}${url.includes('?') ? '&' : '?'}utm_source=telegram&utm_medium=gruppo&utm_campaign=gruppo-${g.codice}`

async function tg(metodo: string, corpo: Record<string, unknown> = {}) {
  if (!TOKEN) throw new Error('Manca il segreto TELEGRAM_BOT_TOKEN')
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${metodo}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
  const j = await r.json().catch(() => ({}))
  if (!j.ok) throw new Error(j.description || `Telegram ${r.status}`)
  return j.result
}
const invia = (g: any, html: string) => tg('sendMessage', { chat_id: g.telegram_chat_id, text: html.slice(0, 4000), parse_mode: 'HTML', link_preview_options: { is_disabled: false } })

const T: Record<string, Record<string, string>> = {
  nuovo: { it: 'Nuovo sul blog', en: 'New on the blog', fr: 'Nouveau sur le blog', ru: 'Новое в блоге' },
  leggi: { it: "Leggi l'articolo", en: 'Read the article', fr: "Lire l'article", ru: 'Читать статью' },
  newsletter: { it: 'La newsletter di questa settimana', en: "This week's newsletter", fr: 'La newsletter de la semaine', ru: 'Рассылка этой недели' },
  riceviEmail: { it: "Vuoi riceverla anche per email? Iscriviti gratis", en: 'Want it by email too? Sign up for free', fr: "Tu veux la recevoir par email ? Inscris-toi gratuitement", ru: 'Хочешь получать её на почту? Зарегистрируйся бесплатно' },
  guida: { it: 'Guida gratuita di Antonio Nocera', en: 'Free guide by Antonio Nocera', fr: 'Guide gratuit de Antonio Nocera', ru: 'Бесплатное руководство — Antonio Nocera' },
  scarica: { it: 'Ricevila gratis', en: 'Get it for free', fr: 'Reçois-le gratuitement', ru: 'Получить бесплатно' },
  prova: { it: '✅ Nocanty è collegato a questo gruppo. Da qui arriveranno articoli, guide e novità.', en: '✅ Nocanty is connected to this group. Articles, guides and news will arrive here.', fr: '✅ Nocanty est connecté à ce groupe. Les articles, guides et nouveautés arriveront ici.', ru: '✅ Nocanty подключён к этой группе. Здесь будут появляться статьи, руководства и новости.' },
}
// Testo nella lingua del gruppo; se manca: lingua principale, poi inglese, poi il primo disponibile (mai «undefined»)
const testo = <V,>(o: Record<string, V>, l: string): V => o[l] ?? o[LP()] ?? o.en ?? Object.values(o)[0]
const GUIDE: [string, Record<string, [string, string]>][] = [
  // [PERSONALIZZA] le guide gratuite del cliente (codice, titolo e descrizione per lingua), generate dall'installatore
  ['guida-1', { 'it': ['La guida gratuita di Nocanty', 'Le domande da farsi prima di spendere un euro sulla propria idea'] }],
]

async function collegati() {
  const { data } = await db.from('mkt_gruppi_community').select('*').eq('collegato', true).not('telegram_chat_id', 'is', null)
  return data || []
}
async function errore(g: any, e: unknown) {
  await db.from('mkt_gruppi_community').update({ ultimo_errore: `${new Date().toISOString().slice(0, 16)} · ${(e as Error).message}`.slice(0, 300) }).eq('id', g.id)
}

// 1. Post approvati (scritti dall'IA o da te) arrivati alla loro ora
async function postApprovati() {
  // Solo i post dei gruppi collegati: i post dei gruppi «a mano» restano da pubblicare finché lo staff non li segna,
  // e se entrassero nel limite di 50 bloccherebbero quelli di Telegram
  const { data } = await db.from('mkt_post_gruppi').select('*, gruppo:mkt_gruppi_community!inner(*)').eq('stato', 'da_pubblicare').lte('dal', new Date().toISOString())
    .eq('gruppo.collegato', true).not('gruppo.telegram_chat_id', 'is', null).order('dal').limit(50)
  for (const p of data || []) {
    const g = p.gruppo
    if (!g?.collegato || !g.telegram_chat_id) continue
    try {
      const m = await invia(g, esc(p.testo) + (p.link ? `\n\n${esc(p.link)}` : ''))
      await db.from('mkt_post_gruppi').update({ stato: 'pubblicato', pubblicato_il: new Date().toISOString(), telegram_message_id: m?.message_id, errore: null }).eq('id', p.id)
    } catch (e) { await db.from('mkt_post_gruppi').update({ errore: (e as Error).message }).eq('id', p.id); await errore(g, e) }
  }
}

// 2. Newsletter appena inviata: versione breve con l'invito a iscriversi
const testoSemplice = (html: string) => String(html || '').replace(/<(br|\/p|\/h\d|\/li)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim()
async function newsletter(gruppi: any[]) {
  const { data } = await db.from('mkt_campagne_email').select('id, oggetto, contenuto, destinatari').eq('stato', 'inviata').is('telegram_inviata_il', null)
    .gte('inviata_il', new Date(Date.now() - 2 * 864e5).toISOString()).limit(5)
  for (const c of data || []) {
    await db.from('mkt_campagne_email').update({ telegram_inviata_il: new Date().toISOString() }).eq('id', c.id)
    // Ogni gruppo ha il suo pubblico: la newsletter del secondo pubblico va solo nei suoi gruppi, le altre solo in quelli del principale
    const pubNl = c.destinatari === 'contatti_secondo' ? 'secondo' : 'principale'
    for (const g of gruppi.filter(x => x.auto_newsletter && (x.pubblico || 'principale') === pubNl)) {
      const l = lg(g.lingua), lc = c.contenuto?.[l] ? l : LP()
      let corpo = testoSemplice(c.contenuto?.[lc])
      if (corpo.length > 900) corpo = corpo.slice(0, 900).replace(/\s+\S*$/, '') + '…'
      const link = traccia(`${SITE}${pref(lc)}/newsletter`, g)
      try { await invia(g, `📩 <b>${esc(c.oggetto?.[lc] || testo(T.newsletter, l))}</b>\n\n${esc(corpo)}\n\n<a href="${link}">${testo(T.riceviEmail, l)}</a>`) } catch (e) { await errore(g, e) }
    }
  }
}

// 3. Nuovi articoli del blog, nella lingua del gruppo
async function articoli(gruppi: any[]) {
  const { data: nuovi } = await db.from('mkt_articoli_blog').select('id, gruppo_id, titolo, slug, lingua, estratto, pubblico').eq('stato', 'pubblicato').is('telegram_inviato_il', null)
    .gte('pubblicato_il', new Date(Date.now() - 2 * 864e5).toISOString()).lte('pubblicato_il', new Date().toISOString())
  if (!nuovi?.length) return
  await db.from('mkt_articoli_blog').update({ telegram_inviato_il: new Date().toISOString() }).in('id', nuovi.map(a => a.id))
  const per: Record<string, any[]> = {}
  for (const a of nuovi) (per[a.gruppo_id || a.id] ||= []).push(a)
  const { data: altre } = await db.from('mkt_articoli_blog').select('id, gruppo_id, titolo, slug, lingua, estratto').eq('stato', 'pubblicato').in('gruppo_id', Object.keys(per))
  for (const a of altre || []) if (!per[a.gruppo_id].some(x => x.id === a.id)) per[a.gruppo_id].push(a)
  for (const versioni of Object.values(per)) {
    // l'articolo va nei gruppi del suo pubblico
    const pubArt = versioni[0]?.pubblico === 'secondo' ? 'secondo' : 'principale'
    for (const g of gruppi.filter(x => x.auto_articoli && (x.pubblico || 'principale') === pubArt)) {
      const l = lg(g.lingua)
      const a = versioni.find(v => v.lingua === l) || versioni.find(v => v.lingua === LP()) || versioni[0]
      const link = traccia(`${SITE}${pref(a.lingua)}/blog/${a.slug}`, g)
      try { await invia(g, `📝 <b>${testo(T.nuovo, l)}</b>\n\n<b>${esc(a.titolo)}</b>\n${esc(a.estratto || '')}\n\n<a href="${link}">${testo(T.leggi, l)} →</a>`) } catch (e) { await errore(g, e) }
    }
  }
}

// 4. Una guida gratuita a settimana per gruppo, a rotazione, tra le 10 e le 19 (fuso Europe/Zurich)
async function guide(gruppi: any[]) {
  if (!GUIDE.length) return   // senza guide gratuite l'installatore toglie la riga: niente da mandare (prima: errore a ogni giro)
  const ora = Number(new Date().toLocaleString('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', hour12: false }))
  if (ora < 10 || ora >= 19) return
  for (const g of gruppi.filter(x => x.auto_guide && (!x.guide_ultima_il || new Date(x.guide_ultima_il) < new Date(Date.now() - 7 * 864e5)))) {
    const l = lg(g.lingua), [, t] = GUIDE[g.guide_indice % GUIDE.length]
    const [titolo, desc] = testo(t, l)
    const link = traccia(`${SITE}${pref(l)}/guide-gratuite`, g)
    try {
      await invia(g, `🎁 <b>${testo(T.guida, l)}</b>\n\n<b>${esc(titolo)}</b>\n${esc(desc)}\n\n<a href="${link}">${testo(T.scarica, l)} →</a>`)
      await db.from('mkt_gruppi_community').update({ guide_ultima_il: new Date().toISOString(), guide_indice: g.guide_indice + 1 }).eq('id', g.id)
    } catch (e) { await errore(g, e) }
  }
}

// ── Chat con il direttore e webhook (2.0.0)
// Segreto del webhook ricavato dalla chiave del giro: nessun segreto in più da impostare
async function segretoWebhook() {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${Deno.env.get('CHIAVE_CRON') || ''}:telegram`))
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 48)
}
// confronto a tempo costante (segreti)
function uguali(a: string, b: string) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 }
async function attivaWebhook() {
  // si reimposta sempre: se CHIAVE_CRON cambia, cambia anche il segreto del webhook
  const url = `${Deno.env.get('SUPABASE_URL')}/functions/v1/mkt-telegram`
  await tg('setWebhook', { url, secret_token: await segretoWebhook(), allowed_updates: ['message', 'callback_query', 'my_chat_member', 'channel_post'] })
}
const NOMI: Record<string, string> = { direttore: '', data: 'Data Analyst', concorrenti: 'Competitor Analyst', social: 'Social Manager', seo: 'SEO Specialist', email: 'Email Manager', annunci: 'Advertising Manager', brand: 'Brand Controller', sistema: 'SteadyPost' }
async function nomeDirettore() {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'direttore_nome').maybeSingle()
  const n = String(data?.valore || '').trim()
  return n && !n.startsWith('{{') ? n : 'Direttore'
}
// Un testo lungo diventa più messaggi (Telegram accetta 4096 caratteri); si taglia prima dell'HTML
function pezzi(t: string, n = 3500) {
  const out: string[] = []
  let resto = t
  while (resto.length > n) { let k = resto.lastIndexOf('\n', n); if (k < n / 2) k = n; out.push(resto.slice(0, k)); resto = resto.slice(k) }
  out.push(resto)
  return out
}
async function consegna(messaggioId: string) {
  const { data: m } = await db.from('mkt_messaggi').select('*, conv:mkt_conversazioni(*)').eq('id', messaggioId).maybeSingle()
  if (!m) return { saltato: true }
  // segna prima di mandare (colonna solo di Telegram): niente doppi invii e niente conflitti con WhatsApp
  const { data: preso } = await db.from('mkt_messaggi').update({ consegnato_tg_il: new Date().toISOString() }).eq('id', m.id).is('consegnato_tg_il', null).select('id')
  if (!preso?.length) return { saltato: 'già consegnato' }
  const c = m.conv
  let q = db.from('mkt_staff').select('utente_id, telegram_chat_id, ruolo, permessi').not('telegram_chat_id', 'is', null)
  q = c.tipo === 'telegram' ? q.eq('utente_id', c.utente_id) : q.eq('canale', 'telegram')
  const { data: persone } = await q
  const chi = m.autore === 'direttore' ? await nomeDirettore() : NOMI[m.autore] || m.autore
  const { data: azioni } = await db.from('mkt_azioni').select('id, descrizione').eq('messaggio_id', m.id).eq('stato', 'proposta').eq('richiede_ok', true)
  const testa = `<b>${esc(chi)}</b>${c.tipo === 'riunione' ? ` · ${esc(c.titolo)}` : ''}\n`
  const parti = pezzi(String(m.testo)).map(esc)
  parti[0] = testa + parti[0]
  const domande = (azioni || []).map((a: any) => `❓ ${esc(String(a.descrizione).slice(0, 500))}`).join('\n\n')
  const tastiera = (azioni || []).map((a: any) => [{ text: `Sì: ${String(a.descrizione).slice(0, 30)}`, callback_data: `az:${a.id}:si` }, { text: 'No', callback_data: `az:${a.id}:no` }])
  for (const p of persone || []) {
    if (!(p.ruolo === 'admin' || (p.permessi || []).includes('marketing'))) continue
    try {
      for (const t of parti) await tg('sendMessage', { chat_id: p.telegram_chat_id, text: t, parse_mode: 'HTML' })
      if (tastiera.length) await tg('sendMessage', { chat_id: p.telegram_chat_id, text: domande, parse_mode: 'HTML', reply_markup: { inline_keyboard: tastiera } })
    } catch (e) { console.error('telegram consegna', (e as Error).message) }
  }
  return { consegnato: (persone || []).length }
}
async function daTelegram(u: any) {
  // Pulsanti Sì / No sotto una proposta del direttore
  if (u.callback_query) {
    const cq = u.callback_query
    const [, id, scelta] = String(cq.data || '').split(':')
    const { data: p } = await db.from('mkt_staff').select('utente_id').eq('telegram_chat_id', String(cq.from?.id)).maybeSingle()
    let msg = 'Non ti riconosco: collega Telegram dal pannello.'
    if (p && id) {
      const { data, error } = await db.rpc('mkt_azione_decidi', { p_id: id, p_si: scelta === 'si', p_utente: p.utente_id })
      msg = error ? error.message : data === 'eseguita' ? 'Fatto ✅' : data === 'rifiutata' ? 'Va bene, non si fa.' : data === 'già decisa' ? 'Già deciso.' : 'Non si è potuto fare: guarda la chat.'
    }
    await tg('answerCallbackQuery', { callback_query_id: cq.id, text: msg.slice(0, 190) }).catch(() => null)
    // si toglie solo la riga del pulsante premuto: le altre decisioni restano
    if (cq.message && id) {
      const righe = (cq.message.reply_markup?.inline_keyboard || []).filter((r: any[]) => !r.some(b => String(b.callback_data || '').startsWith(`az:${id}:`)))
      await tg('editMessageReplyMarkup', { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: righe } }).catch(() => null)
    }
    return
  }
  // Gruppi e canali dove il bot entra o esce: li mostra «Cerca» in Impostazioni → Gruppi Telegram
  const ch = u.my_chat_member?.chat || (u.message?.chat?.type !== 'private' ? u.message?.chat : null) || u.channel_post?.chat
  if (ch && ch.type !== 'private') {
    const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'telegram_chat_viste').maybeSingle()
    let viste: Record<string, any> = {}
    try { viste = JSON.parse(data?.valore || '{}') } catch { /* vuoto */ }
    if (u.my_chat_member && ['left', 'kicked'].includes(u.my_chat_member.new_chat_member?.status)) delete viste[ch.id]
    else viste[ch.id] = { id: String(ch.id), titolo: ch.title, tipo: ch.type === 'channel' ? 'canale' : 'gruppo', username: ch.username || null,
      admin: u.my_chat_member ? u.my_chat_member.new_chat_member?.status === 'administrator' : viste[ch.id]?.admin ?? null }
    await db.from('mkt_impostazioni').upsert({ chiave: 'telegram_chat_viste', valore: JSON.stringify(viste), aggiornato_il: new Date().toISOString() })
    return
  }
  const m = u.message
  if (!m || m.chat?.type !== 'private') return
  const testo = String(m.text || '').trim()
  // /start <codice>: la persona collega il suo Telegram dal pannello
  if (testo.startsWith('/start ')) {
    const codice = testo.slice(7).trim()
    const { data: s } = await db.from('mkt_staff').select('utente_id').eq('telegram_codice', codice).maybeSingle()
    if (!s) { await tg('sendMessage', { chat_id: m.chat.id, text: 'Codice non valido: premi di nuovo «Collega Telegram» nel pannello.' }); return }
    // una chat Telegram vale per una sola persona
    await db.from('mkt_staff').update({ telegram_chat_id: null }).eq('telegram_chat_id', String(m.chat.id)).neq('utente_id', s.utente_id)
    await db.from('mkt_staff').update({ telegram_chat_id: String(m.chat.id), telegram_codice: null }).eq('utente_id', s.utente_id)
    await tg('sendMessage', { chat_id: m.chat.id, text: `Fatto: da ora gli avvisi di Nocanty arrivano qui, e puoi scrivere qui al tuo direttore marketing (${await nomeDirettore()}).` })
    return
  }
  const { data: p } = await db.from('mkt_staff').select('utente_id').eq('telegram_chat_id', String(m.chat.id)).maybeSingle()
  if (!p) { await tg('sendMessage', { chat_id: m.chat.id, text: 'Non ti conosco: collega Telegram dal pannello di Nocanty (menu personale).' }); return }
  if (!testo) { await tg('sendMessage', { chat_id: m.chat.id, text: 'Per ora leggo solo i messaggi scritti.' }); return }
  const { error } = await db.rpc('mkt_chat_da_canale', { p_utente: p.utente_id, p_canale: 'telegram', p_testo: testo })
  if (error) { await tg('sendMessage', { chat_id: m.chat.id, text: error.message.slice(0, 300) }); return }
  await tg('sendChatAction', { chat_id: m.chat.id, action: 'typing' }).catch(() => null)
}

Deno.serve(async req => {
  await caricaLingue()
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const chiave = Deno.env.get('CHIAVE_CRON')

  // Aggiornamenti da Telegram (webhook): si risponde sempre 200, altrimenti Telegram ripete
  const segreto = req.headers.get('x-telegram-bot-api-secret-token')
  if (segreto) {
    if (!uguali(segreto, await segretoWebhook())) return new Response('no', { status: 401 })
    const u = await req.json().catch(() => null)
    if (u) { try { await daTelegram(u) } catch (e) { console.error('telegram', (e as Error).message) } }
    return new Response('ok')
  }
  if (req.headers.get('x-chiave-cron') && uguali(req.headers.get('x-chiave-cron')!, chiave || '')) {
    const b = await req.clone().json().catch(() => ({}))
    if (b?.azione === 'consegna') { try { return risposta(await consegna(String(b.messaggio_id))) } catch (e) { return risposta({ errore: (e as Error).message }, 500) } }
  }

  if (req.headers.get('x-chiave-cron') && uguali(req.headers.get('x-chiave-cron')!, chiave || '')) {
    const esito: Record<string, string> = {}
    const gruppi = await collegati()
    for (const [nome, f] of [['post', () => postApprovati()], ['newsletter', () => newsletter(gruppi)], ['articoli', () => articoli(gruppi)], ['guide', () => guide(gruppi)]] as const) {
      try { await f(); esito[nome] = 'ok' } catch (e) { esito[nome] = (e as Error).message }
    }
    return risposta(esito)
  }

  const { data: { user } } = await db.auth.getUser((req.headers.get('Authorization') || '').replace('Bearer ', ''))
  if (!user) return risposta({ errore: 'Accesso richiesto' }, 401)
  const { data: io } = await db.from('mkt_staff').select('ruolo, permessi').eq('utente_id', user.id).maybeSingle()
  if (!io || !(io.ruolo === 'admin' || (io.permessi || []).includes('marketing'))) return risposta({ errore: 'Non hai il permesso Marketing' }, 403)
  const body = await req.json().catch(() => ({}))
  try {
    if (body.azione === 'stato') {
      if (!TOKEN) return risposta({ configurato: false })
      const me = await tg('getMe')
      await attivaWebhook().catch(() => null)
      return risposta({ configurato: true, bot: me.username, nome: me.first_name })
    }
    // Avvisi personali su Telegram: la persona apre il bot con il suo codice, poi preme «Fatto»
    if (body.azione === 'mio_telegram') {
      if (!TOKEN) return risposta({ errore: 'Il bot Telegram non è configurato (segreto TELEGRAM_BOT_TOKEN)' }, 400)
      if (body.fase === 'scollega') {
        await db.from('mkt_staff').update({ telegram_chat_id: null, telegram_codice: null }).eq('utente_id', user.id)
        return risposta({ ok: true })
      }
      if (body.fase === 'inizia') {
        const codice = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
        await db.from('mkt_staff').update({ telegram_codice: codice }).eq('utente_id', user.id)
        await attivaWebhook().catch(() => null)
        const me = await tg('getMe')
        return risposta({ link: `https://t.me/${me.username}?start=${codice}` })
      }
      // il collegamento lo fa il webhook quando la persona preme Avvia nel bot (/start <codice>)
      const { data: s } = await db.from('mkt_staff').select('telegram_chat_id, telegram_codice').eq('utente_id', user.id).maybeSingle()
      if (s?.telegram_chat_id && !s?.telegram_codice) return risposta({ collegato: true })
      if (!s?.telegram_codice) return risposta({ errore: 'Premi di nuovo «Collega Telegram»' }, 400)
      return risposta({ collegato: false })
    }
    if (body.azione === 'cerca') {
      // i gruppi e i canali dove il bot è stato aggiunto li registra il webhook
      await attivaWebhook().catch(() => null)
      const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'telegram_chat_viste').maybeSingle()
      let viste: Record<string, any> = {}
      try { viste = JSON.parse(data?.valore || '{}') } catch { /* vuoto */ }
      return risposta({ chat: Object.values(viste) })
    }
    if (body.azione === 'prova') {
      const { data: g } = await db.from('mkt_gruppi_community').select('*').eq('id', body.gruppo_id).single()
      if (!g?.telegram_chat_id) return risposta({ errore: 'Gruppo non collegato' }, 400)
      await invia(g, testo(T.prova, lg(g.lingua)))
      await db.from('mkt_gruppi_community').update({ ultimo_errore: null }).eq('id', g.id)
      return risposta({ ok: true })
    }
    return risposta({ errore: 'Azione sconosciuta' }, 400)
  } catch (e) {
    return risposta({ errore: (e as Error).message }, 500)
  }
})
