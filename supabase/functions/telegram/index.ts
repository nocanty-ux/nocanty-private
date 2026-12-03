// Nocanty — Telegram: il bot pubblica nei gruppi e canali collegati
//   POST (giro automatico, intestazione x-chiave-cron) → post approvati in scadenza, newsletter inviate, nuovi articoli, guide gratuite
//   POST { azione: 'stato' }                 (admin Marketing) → nome del bot, per le istruzioni
//   POST { azione: 'cerca' }                 (admin Marketing) → gruppi e canali dove il bot è stato aggiunto
//   POST { azione: 'prova', gruppo_id }      (admin Marketing) → messaggio di prova nel gruppo/canale
// Segreti: TELEGRAM_BOT_TOKEN (da @BotFather), CHIAVE_CRON
// Deploy: supabase functions deploy telegram --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') || ''
const SITE = 'https://www.nocanty.com'
const LINGUE = ['it', 'en', 'fr', 'ru']
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const risposta = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const esc = (t: string) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const lg = (l: string) => (LINGUE.includes(l) ? l : 'en')        // lingue del gruppo che il sito non ha (uk, ro…) → inglese
const pref = (l: string) => (l === 'it' ? '' : '/' + l)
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
  guida: { it: 'Guida gratuita di Olga', en: 'Free guide by Olga', fr: "Guide gratuit d'Olga", ru: 'Бесплатное руководство от Ольги' },
  scarica: { it: 'Ricevila gratis', en: 'Get it for free', fr: 'Reçois-le gratuitement', ru: 'Получить бесплатно' },
  prova: { it: '✅ Nocanty è collegato a questo gruppo. Da qui arriveranno articoli, guide e novità.', en: '✅ Nocanty is connected to this group. Articles, guides and news will arrive here.', fr: '✅ Nocanty est connecté à ce groupe. Les articles, guides et nouveautés arriveront ici.', ru: '✅ Nocanty подключён к этой группе. Здесь будут появляться статьи, руководства и новости.' },
}
const GUIDE: [string, Record<string, [string, string]>][] = [
  ['documenti', { it: ['I documenti da preparare prima di separarti', 'La lista completa da spuntare, per arrivare dall\'avvocato preparata.'], en: ['The documents to prepare before you separate', 'The complete list to tick off, to arrive at your lawyer prepared.'], fr: ['Les documents à préparer avant de te séparer', 'La liste complète à cocher, pour arriver chez l\'avocat préparée.'], ru: ['Документы, которые нужно подготовить до расставания', 'Полный список с галочками, чтобы прийти к адвокату подготовленной.'] }],
  ['errori', { it: ['7 errori da evitare quando ti separi', 'Gli sbagli più comuni delle prime settimane e cosa fare invece.'], en: ['7 mistakes to avoid when you separate', 'The most common mistakes of the first weeks and what to do instead.'], fr: ['7 erreurs à éviter quand tu te sépares', 'Les erreurs les plus fréquentes des premières semaines et ce qu\'il vaut mieux faire.'], ru: ['7 ошибок, которых стоит избежать при расставании', 'Самые частые ошибки первых недель и что делать вместо этого.'] }],
  ['domande-avvocato', { it: ["Le domande da fare al primo incontro con l'avvocato", 'Per capire in un\'ora se è la persona giusta per te.'], en: ['The questions to ask at your first meeting with a lawyer', 'To understand in an hour whether they\'re right for you.'], fr: ["Les questions à poser au premier rendez-vous avec l'avocat", 'Pour comprendre en une heure si c\'est la bonne personne.'], ru: ['Вопросы для первой встречи с адвокатом', 'Чтобы за час понять, подходит ли тебе этот человек.'] }],
  ['budget', { it: ['Il tuo budget dopo la separazione', 'Entrate e spese di un mese tipo, prima di parlare di mantenimento.'], en: ['Your budget after separation', 'Income and expenses of a typical month, before talking about maintenance.'], fr: ['Ton budget après la séparation', 'Revenus et dépenses d\'un mois type, avant de parler de pension.'], ru: ['Твой бюджет после расставания', 'Доходы и расходы обычного месяца — до разговора о содержании.'] }],
  ['figli', { it: ['Come parlare ai figli della separazione', 'Cosa dire, come dirlo e cosa evitare, età per età.'], en: ['How to talk to your children about the separation', 'What to say, how to say it and what to avoid, age by age.'], fr: ['Comment parler aux enfants de la séparation', 'Quoi dire, comment le dire et quoi éviter, âge par âge.'], ru: ['Как говорить с детьми о расставании', 'Что сказать, как сказать и чего избегать — по возрастам.'] }],
  ['sicurezza', { it: ['Il tuo piano di sicurezza personale', 'Persone, luoghi, borsa pronta e numeri utili, in un piano tuo.'], en: ['Your personal safety plan', 'People, places, a ready bag and useful numbers, in a plan of your own.'], fr: ['Ton plan de sécurité personnelle', 'Personnes, lieux, sac prêt et numéros utiles, dans un plan à toi.'], ru: ['Твой личный план безопасности', 'Люди, места, собранная сумка и полезные номера — в твоём плане.'] }],
  ['glossario', { it: ['Le parole della separazione', 'I termini che senti dall\'avvocato e dal giudice, spiegati semplici.'], en: ['The words of separation', 'The terms you hear from lawyers and judges, explained simply.'], fr: ['Les mots de la séparation', 'Les termes entendus chez l\'avocat et au tribunal, expliqués simplement.'], ru: ['Слова расставания', 'Термины от адвоката и судьи — простыми словами.'] }],
]

async function collegati() {
  const { data } = await db.from('gruppi_community').select('*').eq('collegato', true).not('telegram_chat_id', 'is', null)
  return data || []
}
async function errore(g: any, e: unknown) {
  await db.from('gruppi_community').update({ ultimo_errore: `${new Date().toISOString().slice(0, 16)} · ${(e as Error).message}`.slice(0, 300) }).eq('id', g.id)
}

// 1. Post approvati (scritti dall'IA o da te) arrivati alla loro ora
async function postApprovati() {
  const { data } = await db.from('post_gruppi').select('*, gruppo:gruppi_community(*)').eq('stato', 'da_pubblicare').lte('dal', new Date().toISOString()).limit(50)
  for (const p of data || []) {
    const g = p.gruppo
    if (!g?.collegato || !g.telegram_chat_id) continue
    try {
      const m = await invia(g, esc(p.testo) + (p.link ? `\n\n${esc(p.link)}` : ''))
      await db.from('post_gruppi').update({ stato: 'pubblicato', pubblicato_il: new Date().toISOString(), telegram_message_id: m?.message_id, errore: null }).eq('id', p.id)
    } catch (e) { await db.from('post_gruppi').update({ errore: (e as Error).message }).eq('id', p.id); await errore(g, e) }
  }
}

// 2. Newsletter appena inviata: versione breve con l'invito a iscriversi
const testoSemplice = (html: string) => String(html || '').replace(/<(br|\/p|\/h\d|\/li)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim()
async function newsletter(gruppi: any[]) {
  const { data } = await db.from('campagne_email').select('id, oggetto, contenuto').eq('stato', 'inviata').is('telegram_inviata_il', null)
    .gte('inviata_il', new Date(Date.now() - 2 * 864e5).toISOString()).limit(5)
  for (const c of data || []) {
    await db.from('campagne_email').update({ telegram_inviata_il: new Date().toISOString() }).eq('id', c.id)
    for (const g of gruppi.filter(x => x.auto_newsletter)) {
      const l = lg(g.lingua), lc = c.contenuto?.[l] ? l : 'it'
      let corpo = testoSemplice(c.contenuto?.[lc])
      if (corpo.length > 900) corpo = corpo.slice(0, 900).replace(/\s+\S*$/, '') + '…'
      const link = traccia(`${SITE}${pref(lc)}/registrati`, g)
      try { await invia(g, `📩 <b>${esc(c.oggetto?.[lc] || T.newsletter[l])}</b>\n\n${esc(corpo)}\n\n<a href="${link}">${T.riceviEmail[l]}</a>`) } catch (e) { await errore(g, e) }
    }
  }
}

// 3. Nuovi articoli del blog, nella lingua del gruppo
async function articoli(gruppi: any[]) {
  const { data: nuovi } = await db.from('articoli_blog').select('id, gruppo_id, titolo, slug, lingua, estratto').eq('stato', 'pubblicato').is('telegram_inviato_il', null)
    .gte('pubblicato_il', new Date(Date.now() - 2 * 864e5).toISOString()).lte('pubblicato_il', new Date().toISOString())
  if (!nuovi?.length) return
  await db.from('articoli_blog').update({ telegram_inviato_il: new Date().toISOString() }).in('id', nuovi.map(a => a.id))
  const per: Record<string, any[]> = {}
  for (const a of nuovi) (per[a.gruppo_id || a.id] ||= []).push(a)
  const { data: altre } = await db.from('articoli_blog').select('id, gruppo_id, titolo, slug, lingua, estratto').eq('stato', 'pubblicato').in('gruppo_id', Object.keys(per))
  for (const a of altre || []) if (!per[a.gruppo_id].some(x => x.id === a.id)) per[a.gruppo_id].push(a)
  for (const versioni of Object.values(per)) {
    for (const g of gruppi.filter(x => x.auto_articoli)) {
      const l = lg(g.lingua)
      const a = versioni.find(v => v.lingua === l) || versioni.find(v => v.lingua === 'it') || versioni[0]
      const link = traccia(`${SITE}${pref(a.lingua)}/blog/${a.slug}`, g)
      try { await invia(g, `📝 <b>${T.nuovo[l]}</b>\n\n<b>${esc(a.titolo)}</b>\n${esc(a.estratto || '')}\n\n<a href="${link}">${T.leggi[l]} →</a>`) } catch (e) { await errore(g, e) }
    }
  }
}

// 4. Una guida gratuita a settimana per gruppo, a rotazione, tra le 10 e le 19 (ora italiana)
async function guide(gruppi: any[]) {
  const ora = Number(new Date().toLocaleString('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', hour12: false }))
  if (ora < 10 || ora >= 19) return
  for (const g of gruppi.filter(x => x.auto_guide && (!x.guide_ultima_il || new Date(x.guide_ultima_il) < new Date(Date.now() - 7 * 864e5)))) {
    const l = lg(g.lingua), [, t] = GUIDE[g.guide_indice % GUIDE.length]
    const [titolo, desc] = t[l]
    const link = traccia(`${SITE}${pref(l)}/guide-gratuite`, g)
    try {
      await invia(g, `🎁 <b>${T.guida[l]}</b>\n\n<b>${esc(titolo)}</b>\n${esc(desc)}\n\n<a href="${link}">${T.scarica[l]} →</a>`)
      await db.from('gruppi_community').update({ guide_ultima_il: new Date().toISOString(), guide_indice: g.guide_indice + 1 }).eq('id', g.id)
    } catch (e) { await errore(g, e) }
  }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const chiave = Deno.env.get('CHIAVE_CRON')

  if (req.headers.get('x-chiave-cron') && req.headers.get('x-chiave-cron') === chiave) {
    const esito: Record<string, string> = {}
    const gruppi = await collegati()
    for (const [nome, f] of [['post', () => postApprovati()], ['newsletter', () => newsletter(gruppi)], ['articoli', () => articoli(gruppi)], ['guide', () => guide(gruppi)]] as const) {
      try { await f(); esito[nome] = 'ok' } catch (e) { esito[nome] = (e as Error).message }
    }
    return risposta(esito)
  }

  const { data: { user } } = await db.auth.getUser((req.headers.get('Authorization') || '').replace('Bearer ', ''))
  if (!user) return risposta({ errore: 'Accesso richiesto' }, 401)
  const { data: io } = await db.from('profiles').select('role, permessi').eq('id', user.id).single()
  if (io?.role !== 'admin' || (io.permessi && !io.permessi.includes('marketing'))) return risposta({ errore: 'Non hai il permesso Marketing' }, 403)
  const body = await req.json().catch(() => ({}))
  try {
    if (body.azione === 'stato') {
      if (!TOKEN) return risposta({ configurato: false })
      const me = await tg('getMe')
      return risposta({ configurato: true, bot: me.username, nome: me.first_name })
    }
    if (body.azione === 'cerca') {
      const agg = await tg('getUpdates', { allowed_updates: ['my_chat_member', 'message', 'channel_post'], limit: 100 })
      const chat: Record<string, any> = {}
      for (const u of agg || []) {
        const c = u.my_chat_member?.chat || u.message?.chat || u.channel_post?.chat
        if (!c || c.type === 'private') continue
        const fuori = u.my_chat_member && ['left', 'kicked'].includes(u.my_chat_member.new_chat_member?.status)
        if (fuori) { delete chat[c.id]; continue }
        chat[c.id] = { id: String(c.id), titolo: c.title, tipo: c.type === 'channel' ? 'canale' : 'gruppo', username: c.username || null,
          admin: u.my_chat_member ? u.my_chat_member.new_chat_member?.status === 'administrator' : chat[c.id]?.admin ?? null }
      }
      return risposta({ chat: Object.values(chat) })
    }
    if (body.azione === 'prova') {
      const { data: g } = await db.from('gruppi_community').select('*').eq('id', body.gruppo_id).single()
      if (!g?.telegram_chat_id) return risposta({ errore: 'Gruppo non collegato' }, 400)
      await invia(g, T.prova[lg(g.lingua)])
      await db.from('gruppi_community').update({ ultimo_errore: null }).eq('id', g.id)
      return risposta({ ok: true })
    }
    return risposta({ errore: 'Azione sconosciuta' }, 400)
  } catch (e) {
    return risposta({ errore: (e as Error).message }, 500)
  }
})
