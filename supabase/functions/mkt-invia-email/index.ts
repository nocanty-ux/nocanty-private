// Nocanty — invio email con Resend
//   POST (dal giro automatico, intestazione x-chiave-cron)  → newsletter programmate in scadenza + email delle notifiche
//   POST { azione: 'prova', campagna_id, lingua }  (admin con permesso Marketing) → una prova all'indirizzo di chi la chiede
//   POST { azione: 'prova_automatica', evento, lingua, testi? } → prova di un'email automatica all'admin
//   POST { azione: 'guide' } (dal sito, anche senza account) → manda subito le guide gratuite richieste
//   POST { azione: 'riepilogo_seo' } (cron del lunedì, x-chiave-cron) → riepilogo Google della settimana allo staff Marketing
//   POST ?webhook=<CHIAVE_WEBHOOK_EMAIL>  (da Resend) → aperture, clic, rimbalzi e spam (rimbalzo permanente e spam bloccano l'indirizzo)
//          (segreto proprio, così la chiave dei lavori programmati non finisce nella configurazione di Resend;
//           le installazioni precedenti senza CHIAVE_WEBHOOK_EMAIL continuano con CHIAVE_CRON)
// Segreti: RESEND_API_KEY, CHIAVE_CRON (lo stesso della funzione social)
// Deploy: supabase functions deploy mkt-invia-email --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
// Supabase restituisce al massimo 1000 righe per richiesta: gli invii a tutti gli iscritti leggono a pagine (ordinate per id),
// altrimenti oltre i 1000 iscritti la newsletter partirebbe solo per i primi 1000
async function tutteLeRighe(query: () => any): Promise<any[]> {
  const out: any[] = []
  for (let da = 0; ; da += 1000) {
    const { data, error } = await query().order('id').range(da, da + 999)
    if (error) throw new Error(error.message)
    out.push(...(data || []))
    if (!data || data.length < 1000) return out
  }
}
const RESEND = Deno.env.get('RESEND_API_KEY') || ''
const SITE = 'https://www.nocanty.com'                 // sito pubblico (blog, newsletter, disiscrizione)
const AREA = 'https://private.nocanty.com'                      // pannello del marketing (link per lo staff)
// Lingue attive del modulo (Impostazioni → lingue): la prima è la principale
let LINGUE: string[] = 'it,en'.split(',').map(x => x.trim()).filter(Boolean)
let LP = LINGUE[0] || 'it'
async function caricaLingue() {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'lingue_attive').maybeSingle()
  try { const v = JSON.parse(data?.valore || '[]'); if (Array.isArray(v) && v.length) { LINGUE = v; LP = v[0] } } catch { /* resta il predefinito */ }
}
const lin = (l?: string | null) => (l && LINGUE.includes(l) ? l : LP)
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const risposta = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// Guida gratuita: il codice è lo slug della pagina del sito che la offre; il link porta a quella pagina
const GUIDE_TITOLO = (slug: string) => slug.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase())

// Testi delle notifiche (gli stessi della campanella)
const NT: Record<string, Record<string, string>> = {
 bozza_da_approvare: { it: 'Articolo da approvare: «{titolo}» (uscita {quando})', en: 'Article to approve: «{titolo}» (out {quando})' },
 newsletter_da_approvare: { it: 'Newsletter da approvare: «{titolo}» (invio {quando})', en: 'Newsletter to approve: «{titolo}» (sending {quando})' },
 recensione_nuova: { it: 'Nuova recensione: {voto} stelle', en: 'New review: {voto} stars' },
 premio_invito: { it: 'Hai ricevuto uno sconto del {sconto} grazie al passaparola', en: 'You got a {sconto} discount thanks to your referral' },
}

const T: Record<string, Record<string, string>> = {
  apri: { it: 'Apri Nocanty', en: 'Open Nocanty' },
  notifica_oggetto: { it: 'Novità su Nocanty', en: 'News on Nocanty' },
  piede_notifiche: { it: 'Ricevi questa email perché hai un account su Nocanty.', en: 'You receive this email because you have a Nocanty account.' },
  piede_newsletter: { it: 'Ricevi la newsletter perché hai dato il consenso.', en: 'You receive this newsletter because you gave your consent.' },
  piede_contatti: { it: 'Ricevi questa email perché hai chiesto una guida gratuita su nocanty.com.', en: 'You receive this email because you requested a free guide on nocanty.com.' },
  piede_pro: { it: 'Ricevi questa email perché hai chiesto informazioni a Nocanty o hai dato il consenso a ricevere le nostre comunicazioni.', en: 'You receive this email because you asked Nocanty for information or agreed to receive our communications.' },
  piede_invito: { it: 'Ricevi questa email perché ti abbiamo invitato personalmente. Non ti scriveremo altro, a meno che non ci chieda tu informazioni.', en: 'You receive this email because we invited you personally. We will not write again unless you ask us for information.' },
  disiscriviti: { it: 'Non voglio più riceverla', en: 'Unsubscribe' },
  preferenze: { it: 'Scegli le newsletter o cancellati', en: 'Choose your newsletters or unsubscribe' },
}

async function impostazioni() {
  const { data } = await db.from('mkt_impostazioni').select('chiave, valore').in('chiave', ['email_mittente_notifiche', 'email_mittente_newsletter', 'email_risposte'])
  const v = Object.fromEntries((data || []).map(r => [r.chiave, r.valore]))
  return {
    notifiche: v.email_mittente_notifiche || 'Nocanty <notifiche@nocanty.com>',
    newsletter: v.email_mittente_newsletter || 'Nocanty <newsletter@nocanty.com>',
    risposte: v.email_risposte || undefined,
  }
}
// Indirizzo scritto nel piede delle email: quello per le risposte (Impostazioni → email_risposte)
let CONTATTO = 'info@nocanty.com'

// Cornice comune: logo, contenuto, piede con i dati del titolare (obbligatori per la newsletter)
function cornice(contenuto: string, piede: string) {
  return `<!doctype html><html><body style="margin:0;background:#fbf4ec;font-family:Helvetica,Arial,sans-serif;color:#3b2f28">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#fbf4ec;padding:24px 12px"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="padding:18px 32px;background:#834520"><img src="${AREA}/logo.png" alt="Nocanty" height="40" style="display:block"></td></tr>
<tr><td style="padding:24px 32px 28px;font-size:16px;line-height:1.6">${contenuto}</td></tr>
</table>
<p style="max-width:600px;font-size:12px;line-height:1.5;color:#8a7d74;margin:16px auto 0">${piede}<br>Nocanty · Antonio Nocera · ${esc(CONTATTO)} · nocanty.com</p>
</td></tr></table></body></html>`
}
const pre = (l: string) => (l === LP ? '' : '/' + l)

// l'indirizzo va dentro href="…": le virgolette e le parentesi angolari non devono poter chiudere l'attributo
const pulsante = (testo: string, url: string) => `<p style="margin:24px 0 0"><a href="${url.replace(/"/g, '%22').replace(/</g, '%3C').replace(/>/g, '%3E')}" style="background:#834520;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;display:inline-block;font-weight:bold">${testo}</a></p>`
const tr = (o: Record<string, string> | undefined, l: string) => (o && (o[l] || o[LP] || o.en || o.it)) || ''
const riempi = (testo: string, dati: Record<string, string>) => Object.entries(dati).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v ?? '')), testo)

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// Testo semplice (righe vuote = paragrafi) → HTML dell'email
const paragrafi = (t: string) => t.split(/\n{2,}/).map(x => `<p style="margin:0 0 14px">${esc(x).replace(/\n/g, '<br>')}</p>`).join('')

// Modelli delle email automatiche (Marketing → Email automatiche)
async function modelli(): Promise<Record<string, any>> {
  const { data } = await db.from('mkt_email_automatiche').select('evento, attiva, testi, testi_suggeriti')
  return Object.fromEntries((data || []).map(r => [r.evento, r]))
}
function testoModello(m: any, l: string, testiProva?: any) {
  const scelto = (x: any) => x?.[l]?.oggetto || x?.[l]?.testo ? x[l] : null
  return scelto(testiProva) || scelto(m?.testi) || scelto(m?.testi_suggeriti) || m?.testi?.[LP] || m?.testi_suggeriti?.[LP] || {}
}
function formatta(d: Record<string, string>, l: string) {
  if (d.quando) d.quando = new Date(d.quando).toLocaleString(l, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' })
  if (d.fino) d.fino = new Date(d.fino).toLocaleDateString(l, { day: 'numeric', month: 'long', year: 'numeric' })
  if (d.importo != null) d.importo = Number(d.importo).toLocaleString(l, { style: 'currency', currency: 'EUR' })
  return d
}
function emailDaModello(t: any, d: Record<string, string>, link: string, l: string) {
  const testo = riempi(t.testo || '', d).replace(/\{[a-z_]+\}/g, '').replace(/ ,/g, ',')
  return {
    subject: riempi(t.oggetto || tr(T.notifica_oggetto, l), d).replace(/\{[a-z_]+\}/g, '').trim(),
    html: cornice(paragrafi(testo) + (t.pulsante ? pulsante(esc(riempi(t.pulsante, d)), AREA + (link || '/dashboard/admin')) : ''), tr(T.piede_notifiche, l)),
  }
}

// Se un lotto fallisce dopo che altri sono già partiti, l'errore porta con sé gli id di quelli partiti
// (così chi chiama non rimanda a tutti le email già arrivate)
class ErroreLotto extends Error { constructor(msg: string, public inviati: (string | null)[]) { super(msg) } }
async function inviaLotto(email: any[]) {
  if (!RESEND) throw new Error('Manca il segreto RESEND_API_KEY')
  const ids: (string | null)[] = []
  for (let i = 0; i < email.length; i += 100) {
    // anche un guasto di rete (o Resend che non risponde entro 60 secondi) porta con sé gli id dei lotti già partiti
    let r: Response
    try {
      r = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST', headers: { Authorization: `Bearer ${RESEND}`, 'Content-Type': 'application/json' }, body: JSON.stringify(email.slice(i, i + 100)),
        signal: AbortSignal.timeout(60000),
      })
    } catch (e) { throw new ErroreLotto(`Resend non raggiungibile: ${(e as Error).message}`, ids) }
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new ErroreLotto(`Resend ${r.status}: ${JSON.stringify(j).slice(0, 300)}`, ids)
    const lotto = email.slice(i, i + 100)
    for (let k = 0; k < lotto.length; k++) ids.push(j.data?.[k]?.id || null)
  }
  return ids
}

// 2.0.6 (C1 + C5): il marketing parte solo verso indirizzi non bloccati (rimbalzo permanente, spam), non esclusi e non dello staff.
// Le email che una persona ha appena chiesto (guida, conferma dell'iscrizione) e quelle allo staff non passano da qui.
async function soloAmmessi<T extends { email?: string | null }>(lista: T[]): Promise<T[]> {
  if (!lista.length) return lista
  const ok = new Set<string>()
  for (let i = 0; i < lista.length; i += 1000) {
    const { data, error } = await db.rpc('mkt_email_ammesse', { p_email: lista.slice(i, i + 1000).map(x => String(x.email || '')) })
    if (error) throw new Error(`Controllo degli indirizzi bloccati: ${error.message}`)
    for (const e of (data as string[]) || []) ok.add(e)
  }
  return lista.filter(x => ok.has(String(x.email || '').trim().toLowerCase()))
}
// 2.0.6 (C2): disiscrizione a un clic vera. Il programma di posta (Gmail, Apple Mail, Outlook) manda un POST a questo indirizzo
// e la funzione mkt-sito disiscrive subito; un'apertura con GET (antivirus che seguono i link) non fa niente.
const FUNZIONE_SITO = `${Deno.env.get('SUPABASE_URL')}/functions/v1/mkt-sito`
const disiscrizione = (token: string) => ({
  'List-Unsubscribe': `<${FUNZIONE_SITO}?azione=disiscrivi&t=${encodeURIComponent(token)}>`,
  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
})

function emailCampagna(c: any, p: { id?: string | null; email: string; lingua: string; newsletter_token: string }, mitt: any) {
  const l = c.contenuto?.[p.lingua] ? p.lingua : LP
  const link = `${SITE}/newsletter/disiscriviti?t=${p.newsletter_token}`
  const scegli = `${SITE}/newsletter/preferenze?t=${p.newsletter_token}`
  const preheader = tr(c.anteprima, l) ? `<div style="display:none;max-height:0;overflow:hidden">${tr(c.anteprima, l)}</div>` : ''
  return {
    from: mitt.newsletter, to: [p.email], reply_to: mitt.risposte, subject: tr(c.oggetto, l),
    html: cornice(preheader + tr(c.contenuto, l), `${(p as any).pro ? tr(T.piede_pro, l) : tr(T.piede_newsletter, l)} <a href="${(p as any).pro ? link : scegli}" style="color:#8a7d74">${(p as any).pro ? tr(T.disiscriviti, l) : tr(T.preferenze, l)}</a>`),
    headers: disiscrizione(p.newsletter_token),
  }
}

async function inviaCampagne(mitt: any) {
  const { data: campagne } = await db.from('mkt_campagne_email').select('*').eq('stato', 'programmata').lte('programmata_il', new Date().toISOString())
  for (const c of campagne || []) {
    // la prende solo un giro: se un altro giro l'ha già presa (stato non più «programmata») si passa oltre
    const { data: presa } = await db.from('mkt_campagne_email').update({ stato: 'in_invio' }).eq('id', c.id).eq('stato', 'programmata').select('id')
    if (!presa?.length) continue
    let lista: any[] = []
    try {
      if (c.destinatari === 'contatti_secondo') {
        // Secondo pubblico (aggiunta): chi ha dato il consenso dal sito o da una lista con consenso
        const pro = await tutteLeRighe(() => db.from('mkt_contatti_secondo').select('id, email, lingua, token').in('fonte', ['sito', 'lista']).in('stato', ['nuovo', 'in_serie']).not('consenso_il', 'is', null))
        lista = pro.map(x => ({ id: null, email: x.email, lingua: x.lingua, newsletter_token: x.token, pro: true }))
      } else {
        const contatti = await tutteLeRighe(() => db.from('mkt_contatti').select('id, email, lingua, newsletter_token, liste').eq('newsletter', true))
        lista = contatti.map(({ id: _id, ...x }) => ({ id: null, ...x }))
      }
      // Newsletter di una lista: solo a chi l'ha scelta (liste vuote = iscritto a tutte, chi c'era prima delle liste)
      if (c.lista) lista = lista.filter(p => !Array.isArray(p.liste) || !p.liste.length || p.liste.includes(c.lista))
      lista = await soloAmmessi(lista)
      const ids = await inviaLotto(lista.map(p => emailCampagna(c, p, mitt)))
      if (lista.length) await db.from('mkt_invii_email').insert(lista.map((p, i) => ({ campagna_id: c.id, profile_id: p.id, email: p.email, tipo: 'newsletter', resend_id: ids[i] })))
      await db.from('mkt_campagne_email').update({ stato: 'inviata', inviata_il: new Date().toISOString(), n_destinatari: lista.length, n_inviate: ids.filter(Boolean).length, errore: null }).eq('id', c.id)
    } catch (e) {
      const partite = e instanceof ErroreLotto ? e.inviati : []
      if (partite.length) {
        // Una parte è già partita: non si torna a «programmata», se no al giro dopo quelle persone la ricevono due volte.
        // Si segna inviata con l'errore scritto, così si vede a quanti non è arrivata.
        await db.from('mkt_invii_email').insert(lista.slice(0, partite.length).map((p, i) => ({ campagna_id: c.id, profile_id: p.id, email: p.email, tipo: 'newsletter', resend_id: partite[i] })))
        await db.from('mkt_campagne_email').update({ stato: 'inviata', inviata_il: new Date().toISOString(), n_destinatari: lista.length, n_inviate: partite.filter(Boolean).length,
          errore: `Inviata solo a ${partite.length} persone su ${lista.length}: ${(e as Error).message}`.slice(0, 500) }).eq('id', c.id)
      } else {
        await db.from('mkt_campagne_email').update({ stato: 'programmata', errore: (e as Error).message }).eq('id', c.id)
      }
    }
  }
}

async function inviaNotifiche(mitt: any) {
  const giorno = new Date(Date.now() - 864e5).toISOString()
  const { data: notifiche } = await db.from('mkt_notifiche').select('id, profile_id, tipo, dati, link').eq('email_inviata', false).gte('created_at', giorno).limit(200)
  if (!notifiche?.length) return
  const ids = [...new Set(notifiche.map(n => n.profile_id))]
  // Come arrivano gli avvisi allo staff (domanda F7): email | telegram (a chi ha collegato il suo Telegram; gli altri per email) | nessuno (solo la campanella)
  const canale = (await db.from('mkt_impostazioni').select('valore').eq('chiave', 'avvisi_canale').maybeSingle()).data?.valore || 'email'
  if (canale === 'nessuno') { await db.from('mkt_notifiche').update({ email_inviata: true }).in('id', notifiche.map(n => n.id)); return }
  const { data: staff } = await db.from('mkt_staff').select('utente_id, email, nome, telegram_chat_id').in('utente_id', ids)
  const chi: Record<string, any> = Object.fromEntries((staff || []).map(p => [p.utente_id, { email: p.email, nome: p.nome, lingua: LP, notifiche_email: true, telegram: canale === 'telegram' ? p.telegram_chat_id : null }]))
  for (const id of ids) if (!chi[id]) {
    const { data } = await db.auth.admin.getUserById(id)
    const u = data?.user
    if (u?.email) chi[id] = { email: u.email, nome: u.user_metadata?.nome || '', lingua: lin(u.user_metadata?.lingua), notifiche_email: u.user_metadata?.notifiche_email !== false }
  }
  const mod = await modelli()
  const email: any[] = [], fatte: number[] = [], perEmail: number[] = [], perTelegram: number[] = [], telegram: { chat: string; testo: string }[] = []
  for (const n of notifiche) {
    const p = chi[n.profile_id]
    fatte.push(n.id)
    const m = mod[n.tipo]
    if (!p?.email || !p.notifiche_email) continue
    if (m && !m.attiva) continue                 // email spenta: resta solo la campanella
    if (!m && !NT[n.tipo]) continue
    const l = lin(p.lingua)
    const d = formatta({ nome: p.nome || '', ...(n.dati || {}) }, l)
    if (p.telegram) {
      const t = m ? testoModello(m, l) : null
      const testo = t ? riempi(t.oggetto || t.testo || '', d) : riempi(tr(NT[n.tipo], l), d)
      telegram.push({ chat: p.telegram, testo: `${testo}\n${AREA + (n.link || '/dashboard/admin')}` }); perTelegram.push(n.id)
      continue
    }
    if (m) {
      email.push({ from: mitt.notifiche, to: [p.email], reply_to: mitt.risposte, ...emailDaModello(testoModello(m, l), d, n.link, l) }); perEmail.push(n.id)
    } else {
      const testo = riempi(tr(NT[n.tipo], l), d)
      email.push({ from: mitt.notifiche, to: [p.email], reply_to: mitt.risposte, subject: testo.length > 90 ? tr(T.notifica_oggetto, l) : testo,
        html: cornice(`<p style="margin:0;font-size:17px">${esc(testo)}</p>${pulsante(tr(T.apri, l), AREA + (n.link || '/dashboard/admin'))}`, tr(T.piede_notifiche, l)) }); perEmail.push(n.id)
    }
  }
  if (email.length) {
    try { await inviaLotto(email) } catch (e) {
      // le email già partite non si rimandano al giro dopo: si segnano fatte tutte tranne quelle non partite
      // e quelle per Telegram (non ancora mandate: si mandano al giro dopo)
      const nonPartite = new Set([...perEmail.slice(e instanceof ErroreLotto ? e.inviati.length : 0), ...perTelegram])
      const ok = fatte.filter(id => !nonPartite.has(id))
      if (ok.length) await db.from('mkt_notifiche').update({ email_inviata: true }).in('id', ok)
      throw e
    }
  }
  const tok = Deno.env.get('TELEGRAM_BOT_TOKEN')
  for (const x of telegram) {
    if (!tok) break
    await fetch(`https://api.telegram.org/bot${tok}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: x.chat, text: x.testo.slice(0, 4000), disable_web_page_preview: true }) }).catch(() => null)
  }
  await db.from('mkt_notifiche').update({ email_inviata: true }).in('id', fatte)
}

// Guide gratuite richieste dal sito: email con il link al PDF
function emailContatto(m: any, x: any, d: Record<string, string>, link: string, mitt: any) {
  const l = lin(x.lingua)
  const t = testoModello(m, l)
  const testo = riempi(t.testo || '', d).replace(/\{[a-z_]+\}/g, '').replace(/ ,/g, ',').replace(/Ciao ,/g, 'Ciao,').replace(/Hi ,/g, 'Hi,')
  const via = `${SITE}/newsletter/disiscriviti?t=${x.newsletter_token}`
  const piede = tr(T.piede_contatti, l) + (x.newsletter ? ` <a href="${via}" style="color:#8a7d74">${tr(T.disiscriviti, l)}</a>` : '')
  return { from: mitt.notifiche, to: [x.email], reply_to: mitt.risposte,
    subject: riempi(t.oggetto || 'Nocanty', d).replace(/\{[a-z_]+\}/g, '').replace(/^, /, '').trim().replace(/^./, (c: string) => c.toUpperCase()),
    html: cornice(paragrafi(testo) + (t.pulsante ? pulsante(esc(riempi(t.pulsante, d)), link) : ''), piede) }
}
async function inviaGuide(mitt: any) {
  let { data: rich } = await db.from('mkt_richieste_guide').select('id, guida, contatto:mkt_contatti(email, nome, lingua, newsletter, newsletter_token)')
    .eq('email_inviata', false).gte('created_at', new Date(Date.now() - 2 * 864e5).toISOString()).order('created_at').limit(100)
  if (!rich?.length) return 0
  // Email «Guida gratuita richiesta» spenta: le richieste restano in attesa (la Console guasti lo segnala) e partono quando si accende
  const mod = await modelli(), m = mod.guida_richiesta
  if (!m?.attiva) return 0
  // segno subito come inviate, così due giri insieme non mandano doppioni: si mandano solo quelle prese da questa chiamata
  const { data: prese } = await db.from('mkt_richieste_guide').update({ email_inviata: true, inviata_il: new Date().toISOString() })
    .in('id', rich.map(r => r.id)).eq('email_inviata', false).select('id')
  const mie = new Set((prese || []).map(r => r.id))
  rich = rich.filter(r => mie.has(r.id))
  if (!rich.length) return 0
  const email = rich.filter(r => r.contatto?.email).map(r => {
    const l = lin(r.contatto.lingua)
    return emailContatto(m, r.contatto, { nome: r.contatto.nome || '', guida: GUIDE_TITOLO(r.guida) }, `${SITE}${pre(l)}/blog/${encodeURIComponent(r.guida)}`, mitt)
  })
  try { if (email.length) await inviaLotto(email) } catch (e) {
    await db.from('mkt_richieste_guide').update({ email_inviata: false, inviata_il: null }).in('id', rich.map(r => r.id))
    throw e
  }
  return email.length
}
// Doppio consenso: a chi si è iscritto dal sito parte subito l'email con il link di conferma (una volta, entro 30 giorni).
// Parte sempre, anche se nel pannello il modello risulta spento: senza conferma nessuno entra in newsletter.
async function inviaConferme(mitt: any) {
  let { data: chi } = await db.from('mkt_contatti').select('id, email, nome, lingua, newsletter, newsletter_token')
    .eq('newsletter', false).is('conferma_inviata_il', null).not('newsletter_da_confermare_il', 'is', null)
    .gte('newsletter_da_confermare_il', new Date(Date.now() - 30 * 864e5).toISOString()).limit(100)
  if (!chi?.length) return 0
  // come per le guide: si mandano solo le conferme prese da questa chiamata (il sito e il giro possono chiamare insieme)
  const { data: prese } = await db.from('mkt_contatti').update({ conferma_inviata_il: new Date().toISOString() }).in('id', chi.map(x => x.id)).is('conferma_inviata_il', null).select('id')
  const mie = new Set((prese || []).map(x => x.id))
  chi = chi.filter(x => mie.has(x.id))
  if (!chi.length) return 0
  const m = (await modelli()).conferma_newsletter
  const email = chi.map(x => {
    const l = lin(x.lingua)
    return emailContatto(m, x, { nome: x.nome || '' }, `${SITE}${pre(l)}/newsletter/conferma?t=${x.newsletter_token}`, mitt)
  })
  try { await inviaLotto(email) } catch (e) {
    await db.from('mkt_contatti').update({ conferma_inviata_il: null }).in('id', chi.map(x => x.id))
    throw e
  }
  return email.length
}

// 3 giorni dopo la prima guida: invito a iscriversi, una volta sola, solo a chi non ha ancora un account
// Doppio consenso del secondo pubblico (aggiunta): come per la newsletter, l'email con il link di conferma parte subito e sempre.
async function inviaConfermeSecondo(mitt: any) {
  let { data: chi, error } = await db.from('mkt_contatti_secondo').select('id, email, nome, lingua, token')
    .eq('stato', 'da_confermare').is('conferma_inviata_il', null)
    .gte('da_confermare_il', new Date(Date.now() - 30 * 864e5).toISOString()).limit(100)
  if (error || !chi?.length) return 0 // senza l'aggiunta la tabella non c'è
  const { data: prese } = await db.from('mkt_contatti_secondo').update({ conferma_inviata_il: new Date().toISOString() }).in('id', chi.map(x => x.id)).is('conferma_inviata_il', null).select('id')
  const mie = new Set((prese || []).map(x => x.id))
  chi = chi.filter(x => mie.has(x.id))
  if (!chi.length) return 0
  const m = (await modelli()).conferma_secondo
  const email = chi.map(x => {
    const l = lin(x.lingua)
    return emailContatto(m, x, { nome: x.nome || '' }, `${SITE}${pre(l)}/newsletter/conferma?t=${x.token}`, mitt)
  })
  try { await inviaLotto(email) } catch (e) {
    await db.from('mkt_contatti_secondo').update({ conferma_inviata_il: null }).in('id', chi.map(x => x.id))
    throw e
  }
  return email.length
}
async function inviaInviti(mitt: any) {
  const mod = await modelli(), mInvito = mod.guida_invito_iscrizione, mUltima = mod.guida_ultima_email
  let { data: chi } = await db.from('mkt_contatti').select('id, email, nome, lingua, newsletter, newsletter_token').is('invito_inviato_il', null)
    .lte('created_at', new Date(Date.now() - 3 * 864e5).toISOString()).gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString()).limit(100)
  if (!chi?.length) return
  // come per le guide: si mandano solo gli inviti presi da questa chiamata (due giri insieme non mandano doppioni)
  const { data: presi } = await db.from('mkt_contatti').update({ invito_inviato_il: new Date().toISOString() }).in('id', chi.map(x => x.id)).is('invito_inviato_il', null).select('id')
  const mie = new Set((presi || []).map(x => x.id)); chi = await soloAmmessi(chi.filter(x => mie.has(x.id)))
  if (!chi.length) return
  const { data: conAccount } = await db.from('mkt_persone').select('email').in('email', chi.map(x => x.email))
  const gia = new Set((conAccount || []).map(x => (x.email || '').toLowerCase()))
  // con consenso: invito (poi la serie); senza consenso: l'ultima email, poi più nulla
  const email = chi.filter(x => !gia.has(x.email)).map(x => {
    const m = x.newsletter ? mInvito : mUltima
    if (!m?.attiva) return null
    const l = lin(x.lingua)
    return emailContatto(m, x, { nome: x.nome || '' }, `${SITE}${pre(l)}/newsletter`, mitt)
  }).filter(Boolean)
  if (email.length) await inviaLotto(email)
}

// Riepilogo degli articoli della settimana: la domenica dalle 18 (fuso Europe/Zurich), a chi riceve la newsletter,
// solo se in settimana non è partita la newsletter (che li contiene già). Un'email sola, nella lingua di ognuno.
async function inviaRiepilogoArticoli(mitt: any) {
  const ora = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Zurich' }))
  if (ora.getDay() !== 0 || ora.getHours() < 18) return 0
  const mod = await modelli(), m = mod.nuovo_articolo
  const settimana = new Date(Date.now() - 7 * 864e5).toISOString()
  let { data: nuovi } = await db.from('mkt_articoli_blog').select('id, gruppo_id, titolo, slug, lingua, estratto')
    .eq('stato', 'pubblicato').is('email_inviata_il', null).gte('pubblicato_il', settimana).lte('pubblicato_il', new Date().toISOString())
  if (!nuovi?.length) return 0
  // li prende solo questa chiamata: con due giri insieme il riepilogo arriverebbe due volte a tutti gli iscritti
  const { data: presi } = await db.from('mkt_articoli_blog').update({ email_inviata_il: new Date().toISOString() }).in('id', nuovi.map(a => a.id)).is('email_inviata_il', null).select('id')
  const mie = new Set((presi || []).map(x => x.id)); nuovi = nuovi.filter(a => mie.has(a.id))
  if (!nuovi.length) return 0
  if (!m?.attiva) return 0
  const { count: newsletter } = await db.from('mkt_campagne_email').select('id', { count: 'exact', head: true }).eq('stato', 'inviata').gte('inviata_il', new Date(Date.now() - 6 * 864e5).toISOString())
  if (newsletter) return 0
  const gruppi: Record<string, any[]> = {}
  for (const a of nuovi) (gruppi[a.gruppo_id || a.id] ||= []).push(a)
  const { data: altre } = await db.from('mkt_articoli_blog').select('id, gruppo_id, titolo, slug, lingua, estratto').eq('stato', 'pubblicato').in('gruppo_id', Object.keys(gruppi))
  for (const a of altre || []) if (!gruppi[a.gruppo_id].some(x => x.id === a.id)) gruppi[a.gruppo_id].push(a)
  const lista = await soloAmmessi(await tutteLeRighe(() => db.from('mkt_contatti').select('id, email, nome, lingua, newsletter_token').eq('newsletter', true)))
  const email = lista.map((p: any) => {
    const l = lin(p.lingua)
    const t = testoModello(m, l)
    const d = { nome: p.nome || '' }
    const testo = riempi(t.testo || '', d).replace(/\{[a-z_]+\}/g, '').replace(/ ,/g, ',').replace(/Ciao ,/g, 'Ciao,').replace(/Hi ,/g, 'Hi,')
    const elenco = Object.values(gruppi).map(v => {
      const a = v.find(x => x.lingua === l) || v.find(x => x.lingua === LP) || v[0]
      const la = lin(a.lingua)
      const link = `${SITE}${pre(la)}/blog/${a.slug}`
      return `<p style="margin:0 0 14px"><a href="${link}" style="color:#834520;font-weight:bold;text-decoration:none">${esc(a.titolo || '')}</a>${a.estratto ? `<br><span style="color:#5c4f47;font-size:15px">${esc(a.estratto)}</span>` : ''}</p>`
    }).join('')
    const via = `${SITE}/newsletter/disiscriviti?t=${p.newsletter_token}`
    return { from: mitt.newsletter, to: [p.email], reply_to: mitt.risposte, subject: riempi(t.oggetto || 'Nocanty', d).trim(),
      html: cornice(paragrafi(testo) + elenco + (t.pulsante ? pulsante(esc(riempi(t.pulsante, d)), `${SITE}${pre(l)}/blog`) : ''), `${tr(T.piede_newsletter, l)} <a href="${via}" style="color:#8a7d74">${tr(T.disiscriviti, l)}</a>`),
      headers: disiscrizione(p.newsletter_token) }
  })
  if (email.length) await inviaLotto(email)
  return email.length
}

// Serie di 6 email sui temi del cliente (domanda E2) per chi ha lasciato l'email (una a settimana dal giorno 7), solo con consenso e senza account.
// I giorni si contano dal più recente tra il giorno in cui ha lasciato l'email e quello del consenso: chi lascia l'email per una guida
// e conferma la newsletter due mesi dopo non riceve le 6 email tutte insieme. E in un giro una persona riceve al massimo un'email della serie.
const SERIE_GIORNI = [7, 14, 21, 28, 35, 42]
async function inviaSerie(mitt: any) {
  const mod = await modelli()
  let n = 0
  const fatti = new Set<string>()
  for (let k = 1; k <= SERIE_GIORNI.length; k++) {
    const soglia = new Date(Date.now() - SERIE_GIORNI[k - 1] * 864e5).toISOString()
    const { data: trovati } = await db.from('mkt_contatti').select('id, email, nome, lingua, newsletter, newsletter_token')
      .eq('newsletter', true).eq('serie_passo', k - 1).lte('created_at', soglia).or(`newsletter_consenso_il.is.null,newsletter_consenso_il.lte."${soglia}"`).limit(200)
    let chi = (trovati || []).filter(x => !fatti.has(x.id))
    if (!chi.length) continue
    for (const x of chi) fatti.add(x.id)
    // si mandano solo a chi è passato al passo k con questa chiamata (due giri insieme non mandano la stessa email due volte)
    const { data: presi } = await db.from('mkt_contatti').update({ serie_passo: k }).in('id', chi.map(x => x.id)).eq('serie_passo', k - 1).select('id')
    const mie = new Set((presi || []).map(x => x.id)); chi = await soloAmmessi(chi.filter(x => mie.has(x.id)))
    if (!chi.length) continue
    const m = mod[`serie_${k}`]
    if (!m?.attiva) continue                       // spenta: si passa alla successiva senza mandarla
    const { data: conAccount } = await db.from('mkt_persone').select('email').in('email', chi.map(x => x.email))
    const gia = new Set((conAccount || []).map(x => (x.email || '').toLowerCase()))
    const email = chi.filter(x => !gia.has(x.email)).map(x => {
      const l = lin(x.lingua)
      const e = emailContatto(m, x, { nome: x.nome || '' }, `${SITE}${pre(l)}/newsletter`, mitt)
      return { ...e, from: mitt.newsletter, headers: disiscrizione(x.newsletter_token) }
    })
    if (email.length) { await inviaLotto(email); n += email.length }
  }
  return n
}

// Academy: 4 email di benvenuto (giorno 0, 3, 7, 14), solo a chi ha dato il consenso; si fermano appena si iscrive
const SERIE_PRO_GIORNI = [0, 3, 7, 14]
function emailPro(m: any, x: any, d: Record<string, string>, mitt: any, piede: string, campagna: string) {
  const l = lin(x.lingua)
  const t = testoModello(m, l)
  const testo = riempi(t.testo || '', d).replace(/\{[a-z_]+\}/g, '').replace(/ ,/g, ',')
  const via = `${SITE}/newsletter/disiscriviti?t=${x.token}`
  const link = `${SITE}${pre(l)}/academy?utm_source=email&utm_medium=email&utm_campaign=${campagna}`
  return { from: mitt.newsletter, to: [x.email], reply_to: mitt.risposte,
    subject: riempi(t.oggetto || 'Nocanty', d).replace(/\{[a-z_]+\}/g, '').replace(/^, /, '').trim().replace(/^./, (c: string) => c.toUpperCase()),
    html: cornice(paragrafi(testo) + (t.pulsante ? pulsante(esc(riempi(t.pulsante, d)), link) : ''), `${piede} <a href="${via}" style="color:#8a7d74">${tr(T.disiscriviti, l)}</a>`),
    headers: disiscrizione(x.token) }
}
// (come la serie della newsletter: i giorni si contano dal più recente tra ingresso e consenso, al massimo un'email per giro)
async function inviaSeriePro(mitt: any) {
  const mod = await modelli()
  let n = 0
  const fatti = new Set<string>()
  for (let k = 1; k <= SERIE_PRO_GIORNI.length; k++) {
    const soglia = new Date(Date.now() - SERIE_PRO_GIORNI[k - 1] * 864e5).toISOString()
    const { data: trovati } = await db.from('mkt_contatti_secondo').select('id, email, nome, cognome, lingua, token')
      .in('fonte', ['sito', 'lista']).in('stato', ['nuovo', 'in_serie']).not('consenso_il', 'is', null).eq('serie_passo', k - 1)
      .lte('created_at', soglia).lte('consenso_il', soglia).limit(200)
    let chi = (trovati || []).filter(x => !fatti.has(x.id))
    if (!chi.length) continue
    for (const x of chi) fatti.add(x.id)
    const { data: presi } = await db.from('mkt_contatti_secondo').update({ serie_passo: k, stato: 'in_serie', ultimo_invio_il: new Date().toISOString() }).in('id', chi.map(x => x.id)).eq('serie_passo', k - 1).select('id')
    const mie = new Set((presi || []).map(x => x.id)); chi = await soloAmmessi(chi.filter(x => mie.has(x.id)))
    if (!chi.length) continue
    const m = mod[`pro_serie_${k}`]
    if (!m?.attiva) continue
    const email = chi.map(x => emailPro(m, x, { nome: [x.nome, x.cognome].filter(Boolean).join(' ') }, mitt, tr(T.piede_pro, lin(x.lingua)), `benvenuto-pro-${k}`))
    if (email.length) { await inviaLotto(email); n += email.length }
  }
  return n
}
// Invito personale: una sola email, con il messaggio scritto dallo staff
async function inviaInvitiPro(mitt: any) {
  let { data: chi } = await db.from('mkt_contatti_secondo').select('id, email, nome, lingua, token, messaggio, fonte_dettaglio').eq('fonte', 'personale').eq('stato', 'invitato').is('invito_inviato_il', null).limit(50)
  if (!chi?.length) return 0
  const { data: presi } = await db.from('mkt_contatti_secondo').update({ invito_inviato_il: new Date().toISOString(), ultimo_invio_il: new Date().toISOString() }).in('id', chi.map(x => x.id)).is('invito_inviato_il', null).select('id')
  const mie = new Set((presi || []).map(x => x.id)); chi = await soloAmmessi(chi.filter(x => mie.has(x.id)))
  if (!chi.length) return 0
  const m = (await modelli()).pro_invito_personale
  if (!m?.attiva) return 0
  const email = chi.map(x => {
    const con = String(x.fonte_dettaglio || '').replace(/^invitato da /, '') || 'Antonio Nocera'
    return emailPro(m, x, { nome: x.nome || '', messaggio: x.messaggio || '', con }, mitt, tr(T.piede_invito, lin(x.lingua)), 'invito-personale')
  })
  await inviaLotto(email)
  return email.length
}

// Dati di esempio per le prove
const ESEMPIO: Record<string, string> = { messaggio: "Ciao, mi piacerebbe presentarti Nocanty.", mesi: '1', con: 'Antonio Nocera', prodotto: 'Nocanty', titolo: 'Titolo di esempio', guida: 'Guida di esempio', estratto: 'Estratto di esempio dell\'articolo.', sconto: '10%', voto: '5', importo: '49', quando: new Date(Date.now() + 864e5).toISOString(), fino: new Date(Date.now() + 7 * 864e5).toISOString(),
}

// ── Riepilogo Google della settimana ──
// Testi fissi della tabella, nella lingua di chi la riceve (come gli altri testi fissi: italiano e inglese, poi la principale)
const RG: Record<string, Record<string, string>> = {
  clic: { it: 'Clic da Google', en: 'Clicks from Google' },
  apparso: { it: 'Volte che il sito è apparso su Google', en: 'Times the site appeared on Google' },
  posizione: { it: 'Posizione media (1 = primo)', en: 'Average position (1 = first)' },
  visite_ga: { it: 'Visite (Google Analytics)', en: 'Visits (Google Analytics)' },
  persone: { it: 'Persone diverse', en: 'Unique people' },
  visite_sito: { it: 'Visite contate dal sito', en: 'Visits counted by the site' },
  iscrizioni: { it: 'Nuove iscrizioni', en: 'New sign-ups' },
  cercato: { it: 'Cosa hanno cercato su Google', en: 'What people searched on Google' },
  pagine: { it: 'Pagine che compaiono di più', en: 'Pages that appear most' },
  arrivo: { it: 'Da dove arrivano le visite', en: 'Where visits come from' },
  nuovo: { it: 'nuovo', en: 'new' },
  clic_pos: { it: '{n} clic, posizione {p}', en: '{n} clicks, position {p}' },
  apparizioni: { it: '{n} apparizioni', en: '{n} impressions' },
  visite_n: { it: '{n} visite', en: '{n} visits' },
  periodo: { it: 'Google: dal {da} al {a} (i dati di Google arrivano con 2 giorni di ritardo)', en: 'Google: from {da} to {a} (Google data arrives 2 days late)' },
  raccolta: { it: 'Google sta ancora raccogliendo i dati delle ricerche: è normale nelle prime settimane.', en: 'Google is still collecting search data: this is normal in the first weeks.' },
  oggetto: { it: 'Riepilogo Google', en: 'Google summary' },
  apri: { it: 'Apri', en: 'Open' },
}
const nf = (n: number, dec = 0) => Number(n || 0).toLocaleString(LP, { maximumFractionDigits: dec })
function variazione(ora: number, prima: number | undefined, meglioBasso = false, l = LP) {
  if (prima == null || !isFinite(prima)) return ''
  if (!prima) return ora ? `<span style="color:#3f9c78">${tr(RG.nuovo, l)}</span>` : '<span style="color:#9a8d84">=</span>'
  const d = ((ora - prima) / prima) * 100
  if (Math.abs(d) < 0.5) return '<span style="color:#9a8d84">=</span>'
  const buono = meglioBasso ? d < 0 : d > 0
  return `<span style="color:${buono ? '#3f9c78' : '#c2410c'}">${d > 0 ? '▲' : '▼'} ${nf(Math.abs(d))}%</span>`
}
async function datiRiepilogo() {
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/mkt-google-dati`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, apikey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, 'x-chiave-cron': Deno.env.get('CHIAVE_CRON') || '' },
    body: JSON.stringify({ giorni: 7, confronto: true }),
  })
  const g = await r.json().catch(() => ({}))
  const ora = Date.now(), set7 = new Date(ora - 7 * 864e5).toISOString(), set14 = new Date(ora - 14 * 864e5).toISOString()
  const [{ count: isc }, { count: iscPrima }, { data: vis }] = await Promise.all([
    db.from('mkt_iscrizioni').select('*', { count: 'exact', head: true }).gte('created_at', set7),
    db.from('mkt_iscrizioni').select('*', { count: 'exact', head: true }).gte('created_at', set14).lt('created_at', set7),
    db.from('mkt_visite_pagine').select('giorno, visite').gte('giorno', set14.slice(0, 10)),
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
    righe += riga(tr(RG.clic, l), nf(gsc.totale.clic), variazione(gsc.totale.clic, pg?.clic, false, l))
    righe += riga(tr(RG.apparso, l), nf(gsc.totale.impressioni), variazione(gsc.totale.impressioni, pg?.impressioni, false, l))
    righe += riga(tr(RG.posizione, l), gsc.totale.posizione ? nf(gsc.totale.posizione, 1) : '—', gsc.totale.posizione ? variazione(gsc.totale.posizione, pg?.posizione || undefined, true, l) : '')
  }
  if (ga && !ga.errore) {
    righe += riga(tr(RG.visite_ga, l), nf(ga.totale.sessioni), variazione(ga.totale.sessioni, pa?.sessioni, false, l))
    righe += riga(tr(RG.persone, l), nf(ga.totale.utenti), variazione(ga.totale.utenti, pa?.utenti, false, l))
  }
  righe += riga(tr(RG.visite_sito, l), nf(d.visite), variazione(d.visite, d.visitePrima, false, l))
  righe += riga(tr(RG.iscrizioni, l), nf(d.isc), variazione(d.isc, d.iscPrima, false, l))
  const lista = (titolo: string, voci: string[]) => voci.length ? `<p style="margin:22px 0 6px;font-weight:bold">${titolo}</p><ol style="margin:0;padding-left:20px;color:#3b2f28">${voci.map(v => `<li style="margin:3px 0">${v}</li>`).join('')}</ol>` : ''
  const ricerche = (gsc?.ricerche || []).slice(0, 5).map((r: any) => `${esc(r.chiave[0])} <span style="color:#9a8d84">· ${riempi(tr(RG.clic_pos, l), { n: nf(r.clic), p: nf(r.posizione, 1) })}</span>`)
  const pagine = (gsc?.pagine || []).slice(0, 5).map((r: any) => `${esc((r.chiave[0] || '').replace(SITE, '') || '/')} <span style="color:#9a8d84">· ${riempi(tr(RG.apparizioni, l), { n: nf(r.impressioni) })}</span>`)
  const canali = (ga?.canali || []).slice(0, 4).map((r: any) => `${esc(r.chiave[0])} <span style="color:#9a8d84">· ${riempi(tr(RG.visite_n, l), { n: nf(r.valori[0]) })}</span>`)
  const errore = d.g?.errore || (gsc?.errore && 'Search Console: ' + gsc.errore) || ''
  const periodo = d.g?.da ? `<p style="margin:0 0 14px;font-size:13px;color:#9a8d84">${riempi(tr(RG.periodo, l), { da: new Date(d.g.da).toLocaleDateString(l), a: new Date(d.g.a).toLocaleDateString(l) })}</p>` : ''
  return cornice(paragrafi(intro) + periodo + `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">${righe}</table>`
    + lista(tr(RG.cercato, l), ricerche) + lista(tr(RG.pagine, l), pagine) + lista(tr(RG.arrivo, l), canali)
    + (errore ? `<p style="margin:18px 0 0;font-size:13px;color:#c2410c">${esc(String(errore))}</p>` : '')
    + (!ricerche.length && gsc && !gsc.errore ? `<p style="margin:18px 0 0;font-size:13px;color:#9a8d84">${tr(RG.raccolta, l)}</p>` : '')
    + pulsante(esc(bottone), AREA + '/dashboard/admin/marketing/google'), tr(T.piede_notifiche, l))
}
async function inviaRiepilogo(mitt: any, soloA?: { email: string; nome: string; lingua?: string }, testiProva?: any) {
  const { data: m } = await db.from('mkt_email_automatiche').select('*').eq('evento', 'riepilogo_seo').single()
  if (!soloA && !m?.attiva) return 'spento'
  let chi: any[] = []
  if (soloA) chi = [soloA]
  else {
    const { data } = await db.from('mkt_staff').select('email, nome, ruolo, permessi')
    chi = (data || []).filter(p => p.ruolo === 'admin' || (p.permessi || []).includes('marketing')).map(p => ({ ...p, lingua: LP }))
  }
  if (!chi.length) return 'nessuno'
  const d = await datiRiepilogo()
  await inviaLotto(chi.map(p => {
    const l = lin(p.lingua)
    const t = testoModello(m, l, testiProva)
    return { from: mitt.notifiche, to: [p.email], reply_to: mitt.risposte, subject: (testiProva ? '[PROVA] ' : '') + riempi(t.oggetto || tr(RG.oggetto, l), { nome: p.nome || '' }),
      html: htmlRiepilogo(d, riempi(t.testo || '', { nome: p.nome || '' }), t.pulsante || tr(RG.apri, l), l) }
  }))
  return 'ok'
}

// Statistiche da Resend: una sola apertura e un solo clic contano per persona.
// 2.0.6 (C1): rimbalzo permanente e segnalazione di spam bloccano l'indirizzo (niente più marketing finché non
// si iscrive di nuovo con il doppio consenso); il rimbalzo temporaneo resta solo sull'invio.
async function webhook(ev: any) {
  const tipo = ev?.type
  const d = ev?.data || {}
  const id = d.email_id
  const destinatario = String((Array.isArray(d.to) ? d.to[0] : d.to) || '').trim().toLowerCase()
  const { data: inv } = id ? await db.from('mkt_invii_email').select('id, campagna_id, stato, email').eq('resend_id', id).maybeSingle() : { data: null }
  const indirizzo = String(inv?.email || destinatario || '').trim().toLowerCase()
  if (tipo === 'email.bounced') {
    if (inv) await db.from('mkt_invii_email').update({ stato: 'rimbalzata' }).eq('id', inv.id)
    // Resend: bounce.type «Permanent» (indirizzo inesistente) o «Transient» (casella piena, server giù)
    const permanente = !/transient|temporary|soft/i.test(String(d.bounce?.type || d.bounce?.subType || 'Permanent'))
    if (permanente && indirizzo) await db.rpc('mkt_email_blocca', { p_email: indirizzo, p_motivo: 'rimbalzo', p_dettaglio: String(d.bounce?.message || d.bounce?.subType || '').slice(0, 300) || null })
    return
  }
  if (tipo === 'email.complained') {
    if (inv) await db.from('mkt_invii_email').update({ stato: 'spam' }).eq('id', inv.id)
    if (indirizzo) await db.rpc('mkt_email_blocca', { p_email: indirizzo, p_motivo: 'spam', p_dettaglio: 'Segnalata come spam' })
    return
  }
  if (!inv) return
  if (tipo === 'email.opened' && inv.stato === 'inviata') {
    await db.from('mkt_invii_email').update({ stato: 'aperta' }).eq('id', inv.id)
    if (inv.campagna_id) await db.rpc('mkt_conta_campagna', { p_id: inv.campagna_id, p_campo: 'aperte' })
  } else if (tipo === 'email.clicked' && inv.stato !== 'cliccata') {
    if (inv.stato === 'inviata' && inv.campagna_id) await db.rpc('mkt_conta_campagna', { p_id: inv.campagna_id, p_campo: 'aperte' })
    await db.from('mkt_invii_email').update({ stato: 'cliccata' }).eq('id', inv.id)
    if (inv.campagna_id) await db.rpc('mkt_conta_campagna', { p_id: inv.campagna_id, p_campo: 'click' })
  }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const url = new URL(req.url)
  const chiave = Deno.env.get('CHIAVE_CRON')

  if (url.searchParams.get('webhook')) {
    const chiaveWebhook = Deno.env.get('CHIAVE_WEBHOOK_EMAIL') || chiave
    if (!chiaveWebhook || url.searchParams.get('webhook') !== chiaveWebhook) return risposta({ errore: 'Non autorizzato' }, 401)
    await webhook(await req.json().catch(() => null))
    return risposta({ ok: true })
  }

  const mitt = await impostazioni()
  if (mitt.risposte) CONTATTO = String(mitt.risposte).replace(/^.*<([^>]+)>.*$/, '$1')
  await caricaLingue()

  if (req.headers.get('x-chiave-cron') && req.headers.get('x-chiave-cron') === chiave) {
    const corpo = await req.json().catch(() => ({}))
    if (corpo?.azione === 'riepilogo_seo') {
      try { return risposta({ riepilogo: await inviaRiepilogo(mitt) }) } catch (e) { return risposta({ errore: (e as Error).message }, 500) }
    }
    const esito: Record<string, string> = {}
    try { await inviaCampagne(mitt); esito.campagne = 'ok' } catch (e) { esito.campagne = (e as Error).message }
    try { await inviaNotifiche(mitt); esito.notifiche = 'ok' } catch (e) { esito.notifiche = (e as Error).message }
    try { await inviaGuide(mitt); esito.guide = 'ok' } catch (e) { esito.guide = (e as Error).message }
    try { await inviaConferme(mitt); esito.conferme = 'ok' } catch (e) { esito.conferme = (e as Error).message }
    try { await inviaConfermeSecondo(mitt); esito.conferme_secondo = 'ok' } catch (e) { esito.conferme_secondo = (e as Error).message }
    try { await inviaInviti(mitt); esito.inviti = 'ok' } catch (e) { esito.inviti = (e as Error).message }
    try { await inviaRiepilogoArticoli(mitt); esito.articoli = 'ok' } catch (e) { esito.articoli = (e as Error).message }
    try { await inviaSerie(mitt); esito.serie = 'ok' } catch (e) { esito.serie = (e as Error).message }
    try { await inviaSeriePro(mitt); esito.serie_pro = 'ok' } catch (e) { esito.serie_pro = (e as Error).message }
    try { await inviaInvitiPro(mitt); esito.inviti_pro = 'ok' } catch (e) { esito.inviti_pro = (e as Error).message }
    return risposta(esito)
  }

  // Dal sito, subito dopo un'iscrizione o la richiesta di una guida: manda guide e conferme in attesa (niente dati in ingresso)
  const corpoPubblico = await req.clone().json().catch(() => ({}))
  if (corpoPubblico?.azione === 'guide' || corpoPubblico?.azione === 'conferme') {
    let guide = 0, conferme = 0
    try { guide = await inviaGuide(mitt) } catch { /* riprova il giro */ }
    try { conferme = await inviaConferme(mitt) } catch { /* riprova il giro */ }
    try { conferme += await inviaConfermeSecondo(mitt) } catch { /* riprova il giro */ }
    return risposta({ guide, conferme })
  }

  // Prova: solo admin con permesso Marketing, all'email di chi la chiede
  const { data: { user } } = await db.auth.getUser((req.headers.get('Authorization') || '').replace('Bearer ', ''))
  if (!user) return risposta({ errore: 'Accesso richiesto' }, 401)
  const { data: io } = await db.from('mkt_staff').select('ruolo, permessi, email, nome').eq('utente_id', user.id).maybeSingle()
  if (!io || !(io.ruolo === 'admin' || (io.permessi || []).includes('marketing'))) return risposta({ errore: 'Non hai il permesso Marketing' }, 403)
  const body = await req.json().catch(() => ({}))
  if (body.azione === 'prova_automatica') {
    const { data: m } = await db.from('mkt_email_automatiche').select('*').eq('evento', body.evento).single()
    if (!m) return risposta({ errore: 'Email non trovata' }, 404)
    const l = lin(body.lingua)
    if (body.evento === 'riepilogo_seo') {
      try { await inviaRiepilogo(mitt, { email: io.email, nome: io.nome || '', lingua: l }, body.testi || m.testi || m.testi_suggeriti); return risposta({ ok: true, a: io.email }) }
      catch (e) { return risposta({ errore: (e as Error).message }, 500) }
    }
    const d = formatta({ nome: io.nome || 'Antonio Nocera', ...ESEMPIO }, l)
    try {
      const e = emailDaModello(testoModello(m, l, body.testi), d, '/dashboard/admin', l)
      await inviaLotto([{ from: mitt.notifiche, to: [io.email], reply_to: mitt.risposte, subject: '[PROVA] ' + e.subject, html: e.html }])
      return risposta({ ok: true, a: io.email })
    } catch (e) { return risposta({ errore: (e as Error).message }, 500) }
  }
  if (body.azione !== 'prova') return risposta({ errore: 'Azione sconosciuta' }, 400)
  const { data: c } = await db.from('mkt_campagne_email').select('*').eq('id', body.campagna_id).single()
  if (!c) return risposta({ errore: 'Campagna non trovata' }, 404)
  try {
    const e = emailCampagna(c, { email: io.email, lingua: lin(body.lingua), newsletter_token: 'prova' }, mitt)
    e.subject = '[PROVA] ' + e.subject
    await inviaLotto([e])
    return risposta({ ok: true, a: io.email })
  } catch (e) {
    return risposta({ errore: (e as Error).message }, 500)
  }
})
