// Nocanty — invio email con Resend
//   POST (dal giro automatico, intestazione x-chiave-cron)  → newsletter programmate in scadenza + email delle notifiche
//   POST { azione: 'prova', campagna_id, lingua }  (admin con permesso Marketing) → una prova all'indirizzo di chi la chiede
//   POST { azione: 'prova_automatica', evento, lingua, testi? } → prova di un'email automatica all'admin
//   POST { azione: 'guide' } (dal sito, anche senza account) → manda subito le guide gratuite richieste
//   POST { azione: 'riepilogo_seo' } (cron del lunedì, x-chiave-cron) → riepilogo Google della settimana allo staff Marketing
//   POST ?webhook=<CHIAVE_CRON>  (da Resend)  → aperture, clic e rimbalzi per le statistiche
// Segreti: RESEND_API_KEY, CHIAVE_CRON (lo stesso della funzione social)
// Deploy: supabase functions deploy invia-email --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const RESEND = Deno.env.get('RESEND_API_KEY') || ''
const SITE = 'https://www.nocanty.com'                 // sito pubblico (blog, newsletter, disiscrizione)
const AREA = 'https://private.nocanty.com'             // area privata (link per lo staff)
const LOCALE: Record<string, string> = { it: 'it-IT', en: 'en-GB' }
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const risposta = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// Guida gratuita: il codice è lo slug della pagina del sito che la offre; il link porta a quella pagina
const GUIDE_TITOLO = (slug: string) => slug.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase())

// Testi delle notifiche (gli stessi della campanella)
const NT: Record<string, Record<string, string>> = {
 bozza_da_approvare: { it: 'Articolo da approvare: «{titolo}» (uscita {quando})', en: 'Article to approve: «{titolo}» (out {quando})' },
 newsletter_da_approvare: { it: 'Newsletter da approvare: «{titolo}» (invio {quando})', en: 'Newsletter to approve: «{titolo}» (sending {quando})' },
 recensione_nuova: { it: 'Nuova recensione di {con}: {voto} stelle', en: 'New review by {con}: {voto} stars' },
 benvenuto: { it: 'Benvenuto in Nocanty', en: 'Welcome to Nocanty' },
}

const T: Record<string, Record<string, string>> = {
  apri: { it: 'Apri Nocanty', en: 'Open Nocanty' },
  notifica_oggetto: { it: 'Novità su Nocanty', en: 'News on Nocanty' },
  piede_notifiche: { it: 'Ricevi questa email perché hai un account su Nocanty.', en: 'You receive this email because you have a Nocanty account.' },
  piede_newsletter: { it: 'Ricevi la newsletter perché hai dato il consenso.', en: 'You receive this newsletter because you gave your consent.' },
  piede_contatti: { it: 'Ricevi questa email perché hai chiesto una guida gratuita su nocanty.com.', en: 'You receive this email because you requested a free guide on nocanty.com.' },
  piede_pro: { it: "Ricevi questa email perché hai chiesto informazioni sull'Academy Nocanty o hai dato il consenso a ricevere le nostre comunicazioni.", en: 'You receive this email because you asked for information about the Nocanty Academy or agreed to receive our communications.' },
  piede_invito: { it: 'Ricevi questa email perché ti abbiamo invitato personalmente. Non ti scriveremo altro, a meno che non ci chieda tu informazioni.', en: 'You receive this email because we invited you personally. We will not write again unless you ask us for information.' },
  disiscriviti: { it: 'Non voglio più riceverla', en: 'Unsubscribe' },
  preferenze: { it: 'Scegli le newsletter o cancellati', en: 'Choose your newsletters or unsubscribe' },
}

async function impostazioni() {
  const { data } = await db.from('impostazioni_sito').select('chiave, valore').in('chiave', ['email_mittente_notifiche', 'email_mittente_newsletter', 'email_risposte'])
  const v = Object.fromEntries((data || []).map(r => [r.chiave, r.valore]))
  return {
    notifiche: v.email_mittente_notifiche || 'Nocanty <notifiche@nocanty.com>',
    newsletter: v.email_mittente_newsletter || 'Nocanty <newsletter@nocanty.com>',
    risposte: v.email_risposte || undefined,
  }
}

// Cornice comune: logo, contenuto, piede con i dati del titolare (obbligatori per la newsletter)
function cornice(contenuto: string, piede: string) {
  return `<!doctype html><html><body style="margin:0;background:#fbf4ec;font-family:Helvetica,Arial,sans-serif;color:#3b2f28">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#fbf4ec;padding:24px 12px"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="padding:18px 32px;background:#14100e"><img src="${AREA}/logo-an.png" alt="Nocanty" height="40" style="display:block"></td></tr>
<tr><td style="padding:24px 32px 28px;font-size:16px;line-height:1.6">${contenuto}</td></tr>
</table>
<p style="max-width:600px;font-size:12px;line-height:1.5;color:#8a7d74;margin:16px auto 0">${piede}<br>Nocanty · Antonio Nocera · info@nocanty.com · nocanty.com</p>
</td></tr></table></body></html>`
}
const pre = (l: string) => (l === 'it' ? '' : '/' + l)

const pulsante = (testo: string, url: string) => `<p style="margin:24px 0 0"><a href="${url}" style="background:#834520;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;display:inline-block;font-weight:bold">${testo}</a></p>`
const tr = (o: Record<string, string> | undefined, l: string) => (o && (o[l] || o.it)) || ''
const riempi = (testo: string, dati: Record<string, string>) => Object.entries(dati).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v ?? '')), testo)

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// Testo semplice (righe vuote = paragrafi) → HTML dell'email
const paragrafi = (t: string) => t.split(/\n{2,}/).map(x => `<p style="margin:0 0 14px">${esc(x).replace(/\n/g, '<br>')}</p>`).join('')

// Modelli delle email automatiche (Marketing → Email automatiche)
async function modelli(): Promise<Record<string, any>> {
  const { data } = await db.from('email_automatiche').select('evento, attiva, testi, testi_suggeriti')
  return Object.fromEntries((data || []).map(r => [r.evento, r]))
}
function testoModello(m: any, l: string, testiProva?: any) {
  const scelto = (x: any) => x?.[l]?.oggetto || x?.[l]?.testo ? x[l] : null
  return scelto(testiProva) || scelto(m?.testi) || scelto(m?.testi_suggeriti) || m?.testi?.it || m?.testi_suggeriti?.it || {}
}
function formatta(d: Record<string, string>, l: string) {
  if (d.quando) d.quando = new Date(d.quando).toLocaleString(LOCALE[l], { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' })
  if (d.fino) d.fino = new Date(d.fino).toLocaleDateString(LOCALE[l], { day: 'numeric', month: 'long', year: 'numeric' })
  if (d.importo != null) d.importo = Number(d.importo).toLocaleString(LOCALE[l], { style: 'currency', currency: 'EUR' })
  return d
}
function emailDaModello(t: any, d: Record<string, string>, link: string, l: string) {
  const testo = riempi(t.testo || '', d).replace(/\{[a-z_]+\}/g, '').replace(/ ,/g, ',')
  return {
    subject: riempi(t.oggetto || T.notifica_oggetto[l], d).replace(/\{[a-z_]+\}/g, '').trim(),
    html: cornice(paragrafi(testo) + (t.pulsante ? pulsante(esc(riempi(t.pulsante, d)), AREA + (link || '/dashboard')) : ''), T.piede_notifiche[l]),
  }
}

async function inviaLotto(email: any[]) {
  if (!RESEND) throw new Error('Manca il segreto RESEND_API_KEY')
  const ids: (string | null)[] = []
  for (let i = 0; i < email.length; i += 100) {
    const r = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST', headers: { Authorization: `Bearer ${RESEND}`, 'Content-Type': 'application/json' }, body: JSON.stringify(email.slice(i, i + 100)),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(`Resend ${r.status}: ${JSON.stringify(j).slice(0, 300)}`)
    for (const x of j.data || []) ids.push(x.id || null)
  }
  return ids
}

function emailCampagna(c: any, p: { id?: string | null; email: string; lingua: string; newsletter_token: string }, mitt: any) {
  const l = c.contenuto?.[p.lingua] ? p.lingua : 'it'
  const link = `${SITE}/newsletter/disiscriviti?t=${p.newsletter_token}`
  const scegli = `${SITE}/newsletter/preferenze?t=${p.newsletter_token}`
  const preheader = tr(c.anteprima, l) ? `<div style="display:none;max-height:0;overflow:hidden">${tr(c.anteprima, l)}</div>` : ''
  return {
    from: mitt.newsletter, to: [p.email], reply_to: mitt.risposte, subject: tr(c.oggetto, l),
    html: cornice(preheader + tr(c.contenuto, l), `${(p as any).pro ? T.piede_pro[l] : T.piede_newsletter[l]} <a href="${(p as any).pro ? link : scegli}" style="color:#8a7d74">${(p as any).pro ? T.disiscriviti[l] : T.preferenze[l]}</a>`),
    headers: { 'List-Unsubscribe': `<${link}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  }
}

async function inviaCampagne(mitt: any) {
  const { data: campagne } = await db.from('campagne_email').select('*').eq('stato', 'programmata').lte('programmata_il', new Date().toISOString())
  for (const c of campagne || []) {
    await db.from('campagne_email').update({ stato: 'in_invio' }).eq('id', c.id).eq('stato', 'programmata')
    try {
      let lista: any[] = []
      if (c.destinatari === 'contatti_pro') {
        // Professionisti non ancora iscritti che hanno dato il consenso (dal sito o da una lista con consenso)
        const { data: pro } = await db.from('contatti_pro').select('email, lingua, token').in('fonte', ['sito', 'lista']).in('stato', ['nuovo', 'in_serie']).not('consenso_il', 'is', null)
        lista = (pro || []).map(x => ({ id: null, email: x.email, lingua: x.lingua, newsletter_token: x.token, pro: true }))
      } else {
        let q = db.from('profiles').select('id, email, lingua, newsletter_token, liste: liste_newsletter').eq('newsletter', true).not('email', 'is', null)
        q = c.destinatari === 'clienti' ? q.in('role', ['cliente', 'utente']) : c.destinatari === 'professionisti' ? q.eq('role', 'professionista') : q.in('role', ['cliente', 'utente', 'professionista'])
        const { data: persone } = await q
        lista = persone || []
      }
      if (c.destinatari !== 'professionisti' && c.destinatari !== 'contatti_pro') {
        const { data: contatti } = await db.from('contatti_email').select('email, lingua, newsletter_token, liste').eq('newsletter', true)
        const gia = new Set(lista.map(p => (p.email || '').toLowerCase()))
        const { data: conAccount } = await db.from('profiles').select('email').in('email', (contatti || []).map(x => x.email))
        for (const x of conAccount || []) gia.add((x.email || '').toLowerCase())
        for (const x of contatti || []) if (!gia.has(x.email)) lista.push({ id: null, ...x })
      }
      // Newsletter di una lista: solo a chi l'ha scelta (liste vuote = iscritto a tutte, chi c'era prima delle liste)
      if (c.lista) lista = lista.filter(p => !Array.isArray(p.liste) || p.liste.includes(c.lista))
      const ids = await inviaLotto(lista.map(p => emailCampagna(c, p, mitt)))
      if (lista.length) await db.from('invii_email').insert(lista.map((p, i) => ({ campagna_id: c.id, profile_id: p.id, email: p.email, tipo: 'newsletter', resend_id: ids[i] })))
      await db.from('campagne_email').update({ stato: 'inviata', inviata_il: new Date().toISOString(), n_destinatari: lista.length, n_inviate: ids.filter(Boolean).length, errore: null }).eq('id', c.id)
    } catch (e) {
      await db.from('campagne_email').update({ stato: 'programmata', errore: (e as Error).message }).eq('id', c.id)
    }
  }
}

async function inviaNotifiche(mitt: any) {
  const giorno = new Date(Date.now() - 864e5).toISOString()
  const { data: notifiche } = await db.from('notifiche_utente').select('id, profile_id, tipo, dati, link').eq('email_inviata', false).gte('created_at', giorno).limit(200)
  if (!notifiche?.length) return
  const { data: persone } = await db.from('profiles').select('id, email, nome, lingua, notifiche_email').in('id', [...new Set(notifiche.map(n => n.profile_id))])
  const chi = Object.fromEntries((persone || []).map(p => [p.id, p]))
  const mod = await modelli()
  const email: any[] = [], fatte: number[] = []
  for (const n of notifiche) {
    const p = chi[n.profile_id]
    fatte.push(n.id)
    const m = mod[n.tipo]
    if (!p?.email || !p.notifiche_email) continue
    if (m && !m.attiva) continue                 // email spenta: resta solo la campanella
    if (!m && !NT[n.tipo]) continue
    const l = LOCALE[p.lingua] ? p.lingua : 'it'
    const d = formatta({ nome: p.nome || '', ...(n.dati || {}) }, l)
    if (m) {
      email.push({ from: mitt.notifiche, to: [p.email], reply_to: mitt.risposte, ...emailDaModello(testoModello(m, l), d, n.link, l) })
    } else {
      const testo = riempi(tr(NT[n.tipo], l), d)
      email.push({ from: mitt.notifiche, to: [p.email], reply_to: mitt.risposte, subject: testo.length > 90 ? T.notifica_oggetto[l] : testo,
        html: cornice(`<p style="margin:0;font-size:17px">${esc(testo)}</p>${pulsante(T.apri[l], AREA + (n.link || '/dashboard'))}`, T.piede_notifiche[l]) })
    }
  }
  if (email.length) await inviaLotto(email)
  await db.from('notifiche_utente').update({ email_inviata: true }).in('id', fatte)
}

// Guide gratuite richieste dal sito: email con il link al PDF
function emailContatto(m: any, x: any, d: Record<string, string>, link: string, mitt: any) {
  const l = LOCALE[x.lingua] ? x.lingua : 'it'
  const t = testoModello(m, l)
  const testo = riempi(t.testo || '', d).replace(/\{[a-z_]+\}/g, '').replace(/ ,/g, ',').replace(/Ciao ,/g, 'Ciao,').replace(/Hi ,/g, 'Hi,')
  const via = `${SITE}/newsletter/disiscriviti?t=${x.newsletter_token}`
  const piede = T.piede_contatti[l] + (x.newsletter ? ` <a href="${via}" style="color:#8a7d74">${T.disiscriviti[l]}</a>` : '')
  return { from: mitt.notifiche, to: [x.email], reply_to: mitt.risposte,
    subject: riempi(t.oggetto || 'Nocanty', d).replace(/\{[a-z_]+\}/g, '').replace(/^, /, '').trim().replace(/^./, (c: string) => c.toUpperCase()),
    html: cornice(paragrafi(testo) + (t.pulsante ? pulsante(esc(riempi(t.pulsante, d)), link) : ''), piede) }
}
async function inviaGuide(mitt: any) {
  const { data: rich } = await db.from('richieste_guide').select('id, guida, contatto:contatti_email(email, nome, lingua, newsletter, newsletter_token)')
    .eq('email_inviata', false).gte('created_at', new Date(Date.now() - 2 * 864e5).toISOString()).order('created_at').limit(100)
  if (!rich?.length) return 0
  // segno subito come inviate, così due giri insieme non mandano doppioni
  await db.from('richieste_guide').update({ email_inviata: true, inviata_il: new Date().toISOString() }).in('id', rich.map(r => r.id))
  const mod = await modelli(), m = mod.guida_richiesta
  if (!m?.attiva) return 0
  const email = rich.filter(r => r.contatto?.email).map(r => {
    const l = LOCALE[r.contatto.lingua] ? r.contatto.lingua : 'it'
    return emailContatto(m, r.contatto, { nome: r.contatto.nome || '', guida: GUIDE_TITOLO(r.guida) }, `${SITE}${pre(l)}/blog/${r.guida}`, mitt)
  })
  try { if (email.length) await inviaLotto(email) } catch (e) {
    await db.from('richieste_guide').update({ email_inviata: false, inviata_il: null }).in('id', rich.map(r => r.id))
    throw e
  }
  return email.length
}
// 3 giorni dopo la prima guida: invito a iscriversi, una volta sola, solo a chi non ha ancora un account
async function inviaInviti(mitt: any) {
  const mod = await modelli(), mInvito = mod.guida_invito_iscrizione, mUltima = mod.guida_ultima_email
  const { data: chi } = await db.from('contatti_email').select('id, email, nome, lingua, newsletter, newsletter_token').is('invito_inviato_il', null)
    .lte('created_at', new Date(Date.now() - 3 * 864e5).toISOString()).gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString()).limit(100)
  if (!chi?.length) return
  await db.from('contatti_email').update({ invito_inviato_il: new Date().toISOString() }).in('id', chi.map(x => x.id))
  const { data: conAccount } = await db.from('profiles').select('email').in('email', chi.map(x => x.email))
  const gia = new Set((conAccount || []).map(x => (x.email || '').toLowerCase()))
  // con consenso: invito (poi la serie); senza consenso: l'ultima email, poi più nulla
  const email = chi.filter(x => !gia.has(x.email)).map(x => {
    const m = x.newsletter ? mInvito : mUltima
    if (!m?.attiva) return null
    const l = LOCALE[x.lingua] ? x.lingua : 'it'
    return emailContatto(m, x, { nome: x.nome || '' }, `${SITE}${pre(l)}/newsletter`, mitt)
  }).filter(Boolean)
  if (email.length) await inviaLotto(email)
}

// Riepilogo degli articoli della settimana: la domenica dalle 18 (ora italiana), a chi riceve la newsletter,
// solo se in settimana non è partita la newsletter (che li contiene già). Un'email sola, nella lingua di ognuna.
async function inviaRiepilogoArticoli(mitt: any) {
  const ora = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Zurich' }))
  if (ora.getDay() !== 0 || ora.getHours() < 18) return 0
  const mod = await modelli(), m = mod.nuovo_articolo
  const settimana = new Date(Date.now() - 7 * 864e5).toISOString()
  const { data: nuovi } = await db.from('articoli_blog').select('id, gruppo_id, titolo, slug, lingua, estratto')
    .eq('stato', 'pubblicato').is('email_inviata_il', null).gte('pubblicato_il', settimana).lte('pubblicato_il', new Date().toISOString())
  if (!nuovi?.length) return 0
  await db.from('articoli_blog').update({ email_inviata_il: new Date().toISOString() }).in('id', nuovi.map(a => a.id))
  if (!m?.attiva) return 0
  const { count: newsletter } = await db.from('campagne_email').select('id', { count: 'exact', head: true }).eq('stato', 'inviata').gte('inviata_il', new Date(Date.now() - 6 * 864e5).toISOString())
  if (newsletter) return 0
  const gruppi: Record<string, any[]> = {}
  for (const a of nuovi) (gruppi[a.gruppo_id || a.id] ||= []).push(a)
  const { data: altre } = await db.from('articoli_blog').select('id, gruppo_id, titolo, slug, lingua, estratto').eq('stato', 'pubblicato').in('gruppo_id', Object.keys(gruppi))
  for (const a of altre || []) if (!gruppi[a.gruppo_id].some(x => x.id === a.id)) gruppi[a.gruppo_id].push(a)
  const { data: persone } = await db.from('profiles').select('email, nome, lingua, newsletter_token').eq('newsletter', true).in('role', ['cliente', 'utente', 'professionista']).not('email', 'is', null)
  const { data: contatti } = await db.from('contatti_email').select('email, nome, lingua, newsletter_token').eq('newsletter', true)
  const gia = new Set((persone || []).map(p => (p.email || '').toLowerCase()))
  const lista = [...(persone || []).map(p => ({ ...p, iscritta: true })), ...(contatti || []).filter(c => !gia.has(c.email))]
  const email = lista.map((p: any) => {
    const l = LOCALE[p.lingua] ? p.lingua : 'it'
    const t = testoModello(m, l)
    const d = { nome: p.nome || '' }
    const testo = riempi(t.testo || '', d).replace(/\{[a-z_]+\}/g, '').replace(/ ,/g, ',').replace(/Ciao ,/g, 'Ciao,').replace(/Hi ,/g, 'Hi,')
    const elenco = Object.values(gruppi).map(v => {
      const a = v.find(x => x.lingua === l) || v.find(x => x.lingua === 'it') || v[0]
      const la = LOCALE[a.lingua] ? a.lingua : 'it'
      const link = `${SITE}${la === 'it' ? '' : '/' + la}/blog/${a.slug}`
      return `<p style="margin:0 0 14px"><a href="${link}" style="color:#834520;font-weight:bold;text-decoration:none">${esc(a.titolo || '')}</a>${a.estratto ? `<br><span style="color:#5c4f47;font-size:15px">${esc(a.estratto)}</span>` : ''}</p>`
    }).join('')
    const via = `${SITE}/newsletter/disiscriviti?t=${p.newsletter_token}`
    return { from: mitt.newsletter, to: [p.email], reply_to: mitt.risposte, subject: riempi(t.oggetto || 'Nocanty', d).trim(),
      html: cornice(paragrafi(testo) + elenco + (t.pulsante ? pulsante(esc(riempi(t.pulsante, d)), `${SITE}${pre(l)}/blog`) : ''), `${T.piede_newsletter[l]} <a href="${via}" style="color:#8a7d74">${T.disiscriviti[l]}</a>`),
      headers: { 'List-Unsubscribe': `<${via}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }
  })
  if (email.length) await inviaLotto(email)
  return email.length
}

// Serie di 6 email sulle 6 fasi del metodo per chi ha lasciato l'email (una a settimana dal giorno 7), solo con consenso e senza account
const SERIE_GIORNI = [7, 14, 21, 28, 35, 42]
async function inviaSerie(mitt: any) {
  const mod = await modelli()
  let n = 0
  for (let k = 1; k <= SERIE_GIORNI.length; k++) {
    const { data: chi } = await db.from('contatti_email').select('id, email, nome, lingua, newsletter, newsletter_token')
      .eq('newsletter', true).eq('serie_passo', k - 1).lte('created_at', new Date(Date.now() - SERIE_GIORNI[k - 1] * 864e5).toISOString()).limit(200)
    if (!chi?.length) continue
    await db.from('contatti_email').update({ serie_passo: k }).in('id', chi.map(x => x.id))
    const m = mod[`serie_${k}`]
    if (!m?.attiva) continue                       // spenta: si passa alla successiva senza mandarla
    const { data: conAccount } = await db.from('profiles').select('email').in('email', chi.map(x => x.email))
    const gia = new Set((conAccount || []).map(x => (x.email || '').toLowerCase()))
    const email = chi.filter(x => !gia.has(x.email)).map(x => {
      const l = LOCALE[x.lingua] ? x.lingua : 'it'
      const e = emailContatto(m, x, { nome: x.nome || '' }, `${SITE}${pre(l)}/newsletter`, mitt)
      return { ...e, from: mitt.newsletter, headers: { 'List-Unsubscribe': `<${SITE}/newsletter/disiscriviti?t=${x.newsletter_token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }
    })
    if (email.length) { await inviaLotto(email); n += email.length }
  }
  return n
}

// Academy: 4 email di benvenuto (giorno 0, 3, 7, 14), solo a chi ha dato il consenso; si fermano appena si iscrive
const SERIE_PRO_GIORNI = [0, 3, 7, 14]
function emailPro(m: any, x: any, d: Record<string, string>, mitt: any, piede: string, campagna: string) {
  const l = LOCALE[x.lingua] ? x.lingua : 'it'
  const t = testoModello(m, l)
  const testo = riempi(t.testo || '', d).replace(/\{[a-z_]+\}/g, '').replace(/ ,/g, ',')
  const via = `${SITE}/newsletter/disiscriviti?t=${x.token}`
  const link = `${SITE}${pre(l)}/academy?utm_source=email&utm_medium=email&utm_campaign=${campagna}`
  return { from: mitt.newsletter, to: [x.email], reply_to: mitt.risposte,
    subject: riempi(t.oggetto || 'Nocanty', d).replace(/\{[a-z_]+\}/g, '').replace(/^, /, '').trim().replace(/^./, (c: string) => c.toUpperCase()),
    html: cornice(paragrafi(testo) + (t.pulsante ? pulsante(esc(riempi(t.pulsante, d)), link) : ''), `${piede} <a href="${via}" style="color:#8a7d74">${T.disiscriviti[l]}</a>`),
    headers: { 'List-Unsubscribe': `<${via}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }
}
async function inviaSeriePro(mitt: any) {
  const mod = await modelli()
  let n = 0
  for (let k = 1; k <= SERIE_PRO_GIORNI.length; k++) {
    const { data: chi } = await db.from('contatti_pro').select('id, email, nome, cognome, lingua, token')
      .in('fonte', ['sito', 'lista']).in('stato', ['nuovo', 'in_serie']).not('consenso_il', 'is', null).eq('serie_passo', k - 1)
      .lte('created_at', new Date(Date.now() - SERIE_PRO_GIORNI[k - 1] * 864e5).toISOString()).limit(200)
    if (!chi?.length) continue
    await db.from('contatti_pro').update({ serie_passo: k, stato: 'in_serie', ultimo_invio_il: new Date().toISOString() }).in('id', chi.map(x => x.id))
    const m = mod[`pro_serie_${k}`]
    if (!m?.attiva) continue
    const email = chi.map(x => emailPro(m, x, { nome: [x.nome, x.cognome].filter(Boolean).join(' ') }, mitt, T.piede_pro[LOCALE[x.lingua] ? x.lingua : 'it'], `benvenuto-pro-${k}`))
    if (email.length) { await inviaLotto(email); n += email.length }
  }
  return n
}
// Invito personale: una sola email, con il messaggio scritto dallo staff
async function inviaInvitiPro(mitt: any) {
  const { data: chi } = await db.from('contatti_pro').select('id, email, nome, lingua, token, messaggio, fonte_dettaglio').eq('fonte', 'personale').eq('stato', 'invitato').is('invito_inviato_il', null).limit(50)
  if (!chi?.length) return 0
  await db.from('contatti_pro').update({ invito_inviato_il: new Date().toISOString(), ultimo_invio_il: new Date().toISOString() }).in('id', chi.map(x => x.id))
  const m = (await modelli()).pro_invito_personale
  if (!m?.attiva) return 0
  const email = chi.map(x => {
    const con = String(x.fonte_dettaglio || '').replace(/^invitato da /, '') || 'Antonio'
    return emailPro(m, x, { nome: x.nome || '', messaggio: x.messaggio || '', con }, mitt, T.piede_invito[LOCALE[x.lingua] ? x.lingua : 'it'], 'invito-personale')
  })
  await inviaLotto(email)
  return email.length
}

// Dati di esempio per le prove
const ESEMPIO: Record<string, Record<string, string>> = {
  it: { messaggio: "Ciao, sto lanciando l'Academy Nocanty e mi piacerebbe che la conoscessi.", mesi: '1', con: 'Antonio Nocera', prodotto: 'Academy Nocanty', titolo: 'Il mercato ricco', guida: 'La tua idea regge?', estratto: 'Prima di spendere, verifica che il problema esista e che qualcuno paghi già per risolverlo.', sconto: '10%', voto: '5', importo: '49', quando: new Date(Date.now() + 864e5).toISOString(), fino: new Date(Date.now() + 7 * 864e5).toISOString() },
}

// ── Riepilogo Google della settimana ──
const nf = (n: number, dec = 0) => Number(n || 0).toLocaleString('it-IT', { maximumFractionDigits: dec })
// ── Il «dopo»: recupero di chi si ferma a metà, promemoria di prenotazione, richiesta di recensione ──
const oraRoma = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Zurich' })).getHours()
// Email a una persona con l'account: con consenso → piede della newsletter con disiscrizione; altrimenti piede delle notifiche
function emailProfilo(m: any, p: any, link: string, mitt: any, marketing: boolean, _eventi = true) {
  const l = LOCALE[p.lingua] ? p.lingua : 'it'
  const t = testoModello(m, l)
  const d = { nome: p.nome || '' }
  const testo = riempi(t.testo || '', d).replace(/\{[a-z_]+\}/g, '').replace(/ ,/g, ',').replace(/Ciao ,/g, 'Ciao,').replace(/Hi ,/g, 'Hi,')
  const via = `${SITE}/newsletter/disiscriviti?t=${p.newsletter_token}`
  const piede = marketing && p.newsletter ? `${T.piede_newsletter[l]} <a href="${via}" style="color:#8a7d74">${T.disiscriviti[l]}</a>` : T.piede_notifiche[l]
  const e: any = { from: mitt.notifiche, to: [p.email], reply_to: mitt.risposte,
    subject: riempi(t.oggetto || 'Nocanty', d).replace(/\{[a-z_]+\}/g, '').replace(/^, /, '').trim().replace(/^./, (c: string) => c.toUpperCase()),
    html: cornice(paragrafi(testo) + (t.pulsante ? pulsante(esc(riempi(t.pulsante, d)), SITE + pre(l) + link) : ''), piede) }
  if (marketing && p.newsletter) e.headers = { 'List-Unsubscribe': `<${via}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }
  return e
}
const giorniFa = (n: number) => new Date(Date.now() - n * 864e5).toISOString()

// Iscritte senza acquisti: con consenso 2 email (giorno 2 e 7), senza consenso una sola «ultima email» (giorno 3).
// Chi ha aperto la consulenza senza prenderla riceve, con consenso, un'email il giorno dopo. Solo dalle 9 alle 20.
async function inviaRecupero(mitt: any) {
  const h = oraRoma(); if (h < 9 || h >= 20) return 0
  const mod = await modelli()
  const { data: chi } = await db.from('profiles').select('id, email, nome, lingua, newsletter, newsletter_token, created_at, recupero_passo, checkout_visto_il, ripensaci_il')
    .in('role', ['cliente', 'utente']).not('email', 'is', null).gte('created_at', giorniFa(30)).lte('created_at', giorniFa(1)).lt('recupero_passo', 9).limit(300)
  if (!chi?.length) return 0
  const { data: comprato } = await db.from('acquisti').select('cliente_id').eq('stato', 'pagato').in('cliente_id', chi.map(p => p.id))
  const paganti = new Set((comprato || []).map(a => a.cliente_id))
  const email: any[] = [], fatti: Record<number, string[]> = {}, ripensaci: string[] = []
  const segna = (passo: number, id: string) => (fatti[passo] ||= []).push(id)
  for (const p of chi) {
    if (paganti.has(p.id)) { segna(9, p.id); continue }
    const giorni = (Date.now() - new Date(p.created_at).getTime()) / 864e5
    if (p.newsletter && p.checkout_visto_il && !p.ripensaci_il && Date.now() - new Date(p.checkout_visto_il).getTime() > 864e5) {
      ripensaci.push(p.id)
      if (mod.consulenza_ripensaci?.attiva) { email.push(emailProfilo(mod.consulenza_ripensaci, p, '/academy', mitt, true)); continue }
    }
    if (p.newsletter) {
      if (p.recupero_passo === 0 && giorni >= 2) { segna(1, p.id); if (mod.recupero_1?.attiva) email.push(emailProfilo(mod.recupero_1, p, '/blog', mitt, true)) }
      else if (p.recupero_passo === 1 && giorni >= 7) { segna(9, p.id); if (mod.recupero_2?.attiva) email.push(emailProfilo(mod.recupero_2, p, '/academy', mitt, true)) }
    } else if (giorni >= 3) {
      segna(9, p.id); if (mod.recupero_ultima?.attiva) email.push(emailProfilo(mod.recupero_ultima, p, '', mitt, false))
    }
  }
  for (const [passo, ids] of Object.entries(fatti)) await db.from('profiles').update({ recupero_passo: Number(passo) }).in('id', ids)
  if (ripensaci.length) await db.from('profiles').update({ ripensaci_il: new Date().toISOString() }).in('id', ripensaci)
  if (email.length) await inviaLotto(email)
  return email.length
}

function variazione(ora: number, prima: number | undefined, meglioBasso = false) {
  if (prima == null || !isFinite(prima)) return ''
  if (!prima) return ora ? '<span style="color:#3f9c78">nuovo</span>' : '<span style="color:#9a8d84">=</span>'
  const d = ((ora - prima) / prima) * 100
  if (Math.abs(d) < 0.5) return '<span style="color:#9a8d84">=</span>'
  const buono = meglioBasso ? d < 0 : d > 0
  return `<span style="color:${buono ? '#3f9c78' : '#c2410c'}">${d > 0 ? '▲' : '▼'} ${nf(Math.abs(d))}%</span>`
}
async function datiRiepilogo() {
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/google-dati`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, apikey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, 'x-chiave-cron': Deno.env.get('CHIAVE_CRON') || '' },
    body: JSON.stringify({ giorni: 7, confronto: true }),
  })
  const g = await r.json().catch(() => ({}))
  const ora = Date.now(), set7 = new Date(ora - 7 * 864e5).toISOString(), set14 = new Date(ora - 14 * 864e5).toISOString()
  const [{ count: isc }, { count: iscPrima }, { data: vis }] = await Promise.all([
    db.from('iscrizioni_origine').select('*', { count: 'exact', head: true }).gte('created_at', set7),
    db.from('iscrizioni_origine').select('*', { count: 'exact', head: true }).gte('created_at', set14).lt('created_at', set7),
    db.from('visite_pagine').select('giorno, visite').gte('giorno', set14.slice(0, 10)),
  ])
  const visite = (vis || []).filter(v => v.giorno >= set7.slice(0, 10)).reduce((a, v) => a + v.visite, 0)
  const visitePrima = (vis || []).filter(v => v.giorno < set7.slice(0, 10)).reduce((a, v) => a + v.visite, 0)
  return { g, isc: isc || 0, iscPrima: iscPrima || 0, visite, visitePrima }
}
function htmlRiepilogo(d: any, intro: string, bottone: string, l: string) {
  const gsc = d.g?.searchConsole, ga = d.g?.analytics, pg = d.g?.precedente?.searchConsole, pa = d.g?.precedente?.analytics
  const riga = (etichetta: string, valore: string, varia: string) => `<tr><td style="padding:9px 0;border-bottom:1px solid #efe4d8;color:#5c4f47">${etichetta}</td><td style="padding:9px 0;border-bottom:1px solid #efe4d8;text-align:right;font-weight:bold">${valore}</td><td style="padding:9px 0 9px 12px;border-bottom:1px solid #efe4d8;text-align:right;font-size:13px;white-space:nowrap">${varia}</td></tr>`
  let righe = ''
  if (gsc && !gsc.errore) {
    righe += riga('Clic da Google', nf(gsc.totale.clic), variazione(gsc.totale.clic, pg?.clic))
    righe += riga('Volte che il sito è apparso su Google', nf(gsc.totale.impressioni), variazione(gsc.totale.impressioni, pg?.impressioni))
    righe += riga('Posizione media (1 = primo)', gsc.totale.posizione ? nf(gsc.totale.posizione, 1) : '—', gsc.totale.posizione ? variazione(gsc.totale.posizione, pg?.posizione || undefined, true) : '')
  }
  if (ga && !ga.errore) {
    righe += riga('Visite (Google Analytics)', nf(ga.totale.sessioni), variazione(ga.totale.sessioni, pa?.sessioni))
    righe += riga('Persone diverse', nf(ga.totale.utenti), variazione(ga.totale.utenti, pa?.utenti))
  }
  righe += riga('Visite contate dal sito', nf(d.visite), variazione(d.visite, d.visitePrima))
  righe += riga('Nuove iscrizioni', nf(d.isc), variazione(d.isc, d.iscPrima))
  const lista = (titolo: string, voci: string[]) => voci.length ? `<p style="margin:22px 0 6px;font-weight:bold">${titolo}</p><ol style="margin:0;padding-left:20px;color:#3b2f28">${voci.map(v => `<li style="margin:3px 0">${v}</li>`).join('')}</ol>` : ''
  const ricerche = (gsc?.ricerche || []).slice(0, 5).map((r: any) => `${esc(r.chiave[0])} <span style="color:#9a8d84">· ${nf(r.clic)} clic, posizione ${nf(r.posizione, 1)}</span>`)
  const pagine = (gsc?.pagine || []).slice(0, 5).map((r: any) => `${esc((r.chiave[0] || '').replace(SITE, '') || '/')} <span style="color:#9a8d84">· ${nf(r.impressioni)} apparizioni</span>`)
  const canali = (ga?.canali || []).slice(0, 4).map((r: any) => `${esc(r.chiave[0])} <span style="color:#9a8d84">· ${nf(r.valori[0])} visite</span>`)
  const errore = d.g?.errore || (gsc?.errore && 'Search Console: ' + gsc.errore) || ''
  const periodo = d.g?.da ? `<p style="margin:0 0 14px;font-size:13px;color:#9a8d84">Google: dal ${new Date(d.g.da).toLocaleDateString('it-IT')} al ${new Date(d.g.a).toLocaleDateString('it-IT')} (i dati di Google arrivano con 2 giorni di ritardo)</p>` : ''
  return cornice(paragrafi(intro) + periodo + `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">${righe}</table>`
    + lista('Cosa hanno cercato su Google', ricerche) + lista('Pagine che compaiono di più', pagine) + lista('Da dove arrivano le visite', canali)
    + (errore ? `<p style="margin:18px 0 0;font-size:13px;color:#c2410c">${esc(String(errore))}</p>` : '')
    + (!ricerche.length && gsc && !gsc.errore ? '<p style="margin:18px 0 0;font-size:13px;color:#9a8d84">Google sta ancora raccogliendo i dati delle ricerche: è normale nelle prime settimane.</p>' : '')
    + pulsante(esc(bottone), AREA + '/dashboard/admin/marketing/google'), T.piede_notifiche[l])
}
async function inviaRiepilogo(mitt: any, soloA?: { email: string; nome: string; lingua?: string }, testiProva?: any) {
  const { data: m } = await db.from('email_automatiche').select('*').eq('evento', 'riepilogo_seo').single()
  if (!soloA && !m?.attiva) return 'spento'
  let chi: any[] = []
  if (soloA) chi = [soloA]
  else {
    const { data } = await db.from('profiles').select('email, nome, lingua, permessi').eq('role', 'admin').not('email', 'is', null)
    chi = (data || []).filter(p => !p.permessi || p.permessi.includes('marketing'))
  }
  if (!chi.length) return 'nessuno'
  const d = await datiRiepilogo()
  await inviaLotto(chi.map(p => {
    const l = LOCALE[p.lingua] ? p.lingua : 'it'
    const t = testoModello(m, l, testiProva)
    return { from: mitt.notifiche, to: [p.email], reply_to: mitt.risposte, subject: (testiProva ? '[PROVA] ' : '') + riempi(t.oggetto || 'Riepilogo Google', { nome: p.nome || '' }),
      html: htmlRiepilogo(d, riempi(t.testo || '', { nome: p.nome || '' }), t.pulsante || 'Apri', l) }
  }))
  return 'ok'
}

// Statistiche da Resend: una sola apertura e un solo clic contano per persona
async function webhook(ev: any) {
  const id = ev?.data?.email_id
  if (!id) return
  const { data: inv } = await db.from('invii_email').select('id, campagna_id, stato').eq('resend_id', id).maybeSingle()
  if (!inv) return
  const tipo = ev.type
  if (tipo === 'email.opened' && inv.stato === 'inviata') {
    await db.from('invii_email').update({ stato: 'aperta' }).eq('id', inv.id)
    if (inv.campagna_id) await db.rpc('df_conta_campagna', { p_id: inv.campagna_id, p_campo: 'aperte' })
  } else if (tipo === 'email.clicked' && inv.stato !== 'cliccata') {
    if (inv.stato === 'inviata' && inv.campagna_id) await db.rpc('df_conta_campagna', { p_id: inv.campagna_id, p_campo: 'aperte' })
    await db.from('invii_email').update({ stato: 'cliccata' }).eq('id', inv.id)
    if (inv.campagna_id) await db.rpc('df_conta_campagna', { p_id: inv.campagna_id, p_campo: 'click' })
  } else if (tipo === 'email.bounced') {
    await db.from('invii_email').update({ stato: 'rimbalzata' }).eq('id', inv.id)
  }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const url = new URL(req.url)
  const chiave = Deno.env.get('CHIAVE_CRON')

  if (url.searchParams.get('webhook')) {
    if (url.searchParams.get('webhook') !== chiave) return risposta({ errore: 'Non autorizzato' }, 401)
    await webhook(await req.json().catch(() => null))
    return risposta({ ok: true })
  }

  const mitt = await impostazioni()

  if (req.headers.get('x-chiave-cron') && req.headers.get('x-chiave-cron') === chiave) {
    const corpo = await req.json().catch(() => ({}))
    if (corpo?.azione === 'riepilogo_seo') {
      try { return risposta({ riepilogo: await inviaRiepilogo(mitt) }) } catch (e) { return risposta({ errore: (e as Error).message }, 500) }
    }
    const esito: Record<string, string> = {}
    try { await inviaCampagne(mitt); esito.campagne = 'ok' } catch (e) { esito.campagne = (e as Error).message }
    try { await inviaNotifiche(mitt); esito.notifiche = 'ok' } catch (e) { esito.notifiche = (e as Error).message }
    try { await inviaGuide(mitt); esito.guide = 'ok' } catch (e) { esito.guide = (e as Error).message }
    try { await inviaInviti(mitt); esito.inviti = 'ok' } catch (e) { esito.inviti = (e as Error).message }
    try { await inviaRiepilogoArticoli(mitt); esito.articoli = 'ok' } catch (e) { esito.articoli = (e as Error).message }
    try { await inviaSerie(mitt); esito.serie = 'ok' } catch (e) { esito.serie = (e as Error).message }
    try { await inviaSeriePro(mitt); esito.serie_pro = 'ok' } catch (e) { esito.serie_pro = (e as Error).message }
    try { await inviaInvitiPro(mitt); esito.inviti_pro = 'ok' } catch (e) { esito.inviti_pro = (e as Error).message }
    try { await inviaRecupero(mitt); esito.recupero = 'ok' } catch (e) { esito.recupero = (e as Error).message }
    return risposta(esito)
  }

  // Dal sito, subito dopo la richiesta di una guida: manda le guide in attesa (niente dati in ingresso)
  const corpoPubblico = await req.clone().json().catch(() => ({}))
  if (corpoPubblico?.azione === 'guide') {
    try { return risposta({ inviate: await inviaGuide(mitt) }) } catch { return risposta({ ok: false }) }
  }

  // Prova: solo admin con permesso Marketing, all'email di chi la chiede
  const { data: { user } } = await db.auth.getUser((req.headers.get('Authorization') || '').replace('Bearer ', ''))
  if (!user) return risposta({ errore: 'Accesso richiesto' }, 401)
  const { data: io } = await db.from('profiles').select('role, permessi, email, newsletter_token').eq('id', user.id).single()
  if (io?.role !== 'admin' || (io.permessi && !io.permessi.includes('marketing'))) return risposta({ errore: 'Non hai il permesso Marketing' }, 403)
  const body = await req.json().catch(() => ({}))
  if (body.azione === 'prova_automatica') {
    const { data: m } = await db.from('email_automatiche').select('*').eq('evento', body.evento).single()
    if (!m) return risposta({ errore: 'Email non trovata' }, 404)
    const l = LOCALE[body.lingua] ? body.lingua : 'it'
    if (body.evento === 'riepilogo_seo') {
      const { data: me } = await db.from('profiles').select('nome').eq('id', user.id).single()
      try { await inviaRiepilogo(mitt, { email: io.email, nome: me?.nome || '', lingua: l }, body.testi || m.testi || m.testi_suggeriti); return risposta({ ok: true, a: io.email }) }
      catch (e) { return risposta({ errore: (e as Error).message }, 500) }
    }
    const { data: me } = await db.from('profiles').select('nome').eq('id', user.id).single()
    const d = formatta({ nome: me?.nome || 'Antonio', ...ESEMPIO.it }, l)
    try {
      const e = emailDaModello(testoModello(m, l, body.testi), d, '/dashboard', l)
      await inviaLotto([{ from: mitt.notifiche, to: [io.email], reply_to: mitt.risposte, subject: '[PROVA] ' + e.subject, html: e.html }])
      return risposta({ ok: true, a: io.email })
    } catch (e) { return risposta({ errore: (e as Error).message }, 500) }
  }
  if (body.azione !== 'prova') return risposta({ errore: 'Azione sconosciuta' }, 400)
  const { data: c } = await db.from('campagne_email').select('*').eq('id', body.campagna_id).single()
  if (!c) return risposta({ errore: 'Campagna non trovata' }, 404)
  try {
    const e = emailCampagna(c, { email: io.email, lingua: body.lingua || 'it', newsletter_token: io.newsletter_token }, mitt)
    e.subject = '[PROVA] ' + e.subject
    await inviaLotto([e])
    return risposta({ ok: true, a: io.email })
  } catch (e) {
    return risposta({ errore: (e as Error).message }, 500)
  }
})
