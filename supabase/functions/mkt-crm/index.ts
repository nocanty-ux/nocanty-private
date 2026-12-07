// Nocanty — Collegamento CRM: i risultati del reparto marketing per il CRM del cliente, senza toccare il suo software.
// API (il CRM chiede i dati), intestazione «Authorization: Bearer <chiave>» (Impostazioni → Collegamento CRM):
//   GET ?cosa=contatti[&dal=<ISO>][&limite=500][&dopo=<cursore>] → contatti con provenienza e consenso (iscritti, guide, secondo pubblico)
//   GET ?cosa=risultati[&settimane=12]                           → numeri settimana per settimana (visite, iscrizioni, richieste, vendite…)
//   GET ?cosa=campagne                                           → campagne a pagamento con spesa e risultati (aggiunta Pubblicità)
// Invii automatici (SteadyPost manda al CRM ogni contatto nuovo o cambiato): POST JSON all'indirizzo scelto, con
//   intestazioni X-SteadyPost-Evento e X-SteadyPost-Firma: sha256=<HMAC-SHA256 del corpo con il segreto mostrato nel pannello>.
//   POST { azione: 'invia' } (x-chiave-cron, dal database) → svuota la coda (fino a 5 tentativi per invio).
// Deploy: supabase functions deploy mkt-crm --no-verify-jwt
// Segreti: CHIAVE_CRON
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const risposta = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
const sha256 = async (t: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))

async function segreti() {
  const { data } = await db.from('mkt_crm_segreti').select('*').eq('id', 1).maybeSingle()
  return data || {}
}

// ── I contatti, in un formato unico
function contatto(c: any) {
  return {
    id: c.id, tipo: 'iscritto', email: c.email, nome: c.nome, cognome: null, lingua: c.lingua,
    newsletter: c.newsletter, consenso_newsletter_il: c.newsletter_consenso_il, liste: c.liste || [],
    provenienza: { fonte: c.fonte, pagina: c.pagina, campagna: c.campagna },
    guide: (c.guide || []).map((g: any) => ({ guida: g.guida, richiesta_il: g.created_at })),
    creato_il: c.created_at,
  }
}
function contattoSecondo(c: any) {
  return {
    id: c.id, tipo: 'secondo_pubblico', email: c.email, nome: c.nome, cognome: c.cognome, lingua: c.lingua,
    categoria: c.categoria, citta: c.citta, stato: c.stato, iscritto_il: c.iscritto_il,
    consenso_il: c.consenso_il, provenienza: { fonte: c.fonte, dettaglio: c.fonte_dettaglio, campagna: c.campagna },
    creato_il: c.created_at,
  }
}
// Paginazione con cursore composto (creato_il, tipo, id): contatti con lo stesso orario (un import) non si perdono.
// «dopo» è opaco per il CRM: si ripassa così come arriva.
const TIPI = ['iscritto', 'secondo_pubblico']
function filtroDopo(q: any, tipo: string, dopo: string | null) {
  if (!dopo) return q
  const [c, t, id] = dopo.split('|')
  if (!c || !t || !id || !/^[0-9a-f-]{36}$/i.test(id) || isNaN(Date.parse(c))) throw new Error('Parametro dopo non valido')
  const v = `"${c}"`
  if (TIPI.indexOf(tipo) > TIPI.indexOf(t)) return q.gte('created_at', c)
  if (TIPI.indexOf(tipo) < TIPI.indexOf(t)) return q.gt('created_at', c)
  return q.or(`created_at.gt.${v},and(created_at.eq.${v},id.gt.${id})`)
}
const chiaveDi = (x: any) => `${x.creato_il}|${x.tipo}|${x.id}`
async function contatti(dal: string | null, limite: number, dopo: string | null) {
  // 2.0.6 (C5): i contatti esclusi (prova, staff, tecnico) non vanno al CRM
  let q = db.from('mkt_contatti').select('*, guide:mkt_richieste_guide(guida, created_at)').is('escluso', null).order('created_at').order('id').limit(limite)
  if (dal) q = q.gte('created_at', dal)
  q = filtroDopo(q, 'iscritto', dopo)
  const { data: a, error } = await q
  if (error) throw new Error(error.message)
  let b: any[] = []
  const conSecondo = (await db.from('mkt_impostazioni').select('valore').eq('chiave', 'aggiunte').maybeSingle()).data?.valore?.includes('secondo_pubblico')
  if (conSecondo) {
    let q2 = db.from('mkt_contatti_secondo').select('*').order('created_at').order('id').limit(limite)
    if (dal) q2 = q2.gte('created_at', dal)
    q2 = filtroDopo(q2, 'secondo_pubblico', dopo)
    const r2 = await q2
    if (r2.error) throw new Error(r2.error.message)
    b = r2.data || []
  }
  const ms = (x: any) => Date.parse(x.creato_il)
  const tutti = [...(a || []).map(contatto), ...b.map(contattoSecondo)]
    .sort((x, y) => ms(x) - ms(y) || TIPI.indexOf(x.tipo) - TIPI.indexOf(y.tipo) || String(x.id).localeCompare(String(y.id))).slice(0, limite)
  return { contatti: tutti, dopo: tutti.length === limite ? chiaveDi(tutti[tutti.length - 1]) : null }
}

function uguali(a: string, b: string) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 }

// ── Invii automatici al CRM
async function firma(segreto: string, corpo: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(segreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(corpo)))
}
async function svuotaCoda() {
  const s = await segreti()
  if (!s.attivo || !s.webhook_url || !s.webhook_segreto) return { saltato: 'collegamento spento' }
  // righe prenotate in modo atomico: due invocazioni insieme non mandano lo stesso contatto
  const { data: coda, error: ep } = await db.rpc('mkt_crm_prendi', { p_limite: 100 })
  if (ep) throw new Error(ep.message)
  let ok = 0
  for (const x of coda || []) {
    let evento = '', dati: any = null
    if (x.tipo === 'prova') { evento = 'prova'; dati = { messaggio: 'Prova del collegamento da SteadyPost' } }
    else if (x.tipo === 'contatto' || x.tipo === 'guida') {
      const { data: c } = await db.from('mkt_contatti').select('*, guide:mkt_richieste_guide(guida, created_at)').eq('id', x.rif).maybeSingle()
      // 2.0.6 (C5): un contatto escluso esce dalla coda senza andare al CRM
      if (c?.escluso) { await db.from('mkt_crm_invii').delete().eq('id', x.id); continue }
      evento = x.tipo === 'guida' ? 'contatto.guida' : 'contatto.aggiornato'; dati = c ? contatto(c) : null
    } else if (x.tipo === 'contatto_secondo') {
      const { data: c } = await db.from('mkt_contatti_secondo').select('*').eq('id', x.rif).maybeSingle()
      evento = 'contatto.aggiornato'; dati = c ? contattoSecondo(c) : null
    }
    if (!dati) { await db.from('mkt_crm_invii').update({ stato: 'errore', risposta: 'contatto non più presente' }).eq('id', x.id); continue }
    const corpo = JSON.stringify({ evento, inviato_il: new Date().toISOString(), dati })
    let esito = ''
    try {
      const r = await fetch(s.webhook_url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-SteadyPost-Evento': evento, 'X-SteadyPost-Firma': `sha256=${await firma(s.webhook_segreto, corpo)}` }, body: corpo, signal: AbortSignal.timeout(10000) })
      esito = `${r.status}`
      if (r.ok) { await db.from('mkt_crm_invii').update({ stato: 'inviato', inviato_il: new Date().toISOString(), risposta: esito, tentativi: x.tentativi + 1 }).eq('id', x.id); ok++; continue }
    } catch (e) { esito = (e as Error).message }
    // nuovo tentativo dopo 5, 20, 45, 80 minuti
    const n = x.tentativi + 1
    await db.from('mkt_crm_invii').update({ tentativi: n, risposta: esito.slice(0, 300), stato: n >= 5 ? 'errore' : 'da_inviare', prossimo_il: new Date(Date.now() + n * n * 5 * 6e4).toISOString() }).eq('id', x.id)
  }
  return { inviati: ok, in_coda: (coda || []).length - ok }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.headers.get('x-chiave-cron')) {
    if (!uguali(req.headers.get('x-chiave-cron')!, Deno.env.get('CHIAVE_CRON') || '')) return risposta({ errore: 'Non autorizzato' }, 401)
    return risposta(await svuotaCoda())
  }
  // API per il CRM: chiave del pannello (si confronta l'impronta)
  const k = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  const s = await segreti()
  if (!k || !s.chiave_hash || !uguali(await sha256(k), s.chiave_hash)) return risposta({ errore: 'Chiave non valida' }, 401)
  if (req.method !== 'GET') return risposta({ errore: 'Metodo non ammesso' }, 405)
  const u = new URL(req.url)
  const cosa = u.searchParams.get('cosa') || 'contatti'
  try {
    if (cosa === 'contatti') {
      const limite = Math.min(Math.max(Number(u.searchParams.get('limite')) || 500, 1), 1000)
      return risposta(await contatti(u.searchParams.get('dal'), limite, u.searchParams.get('dopo')))
    }
    if (cosa === 'risultati') {
      const n = Math.min(Math.max(Number(u.searchParams.get('settimane')) || 12, 1), 104)
      const { data, error } = await db.rpc('mkt_numeri_settimane', { p_settimane: n })
      if (error) throw new Error(error.message)
      return risposta({ settimane: data || [] })
    }
    if (cosa === 'campagne') {
      const { data, error } = await db.from('mkt_campagne_pubblicita').select('*').order('created_at', { ascending: false }).limit(200)
      if (error) return risposta({ campagne: [], nota: 'Campagne a pagamento non installate' })
      return risposta({ campagne: data || [] })
    }
    return risposta({ errore: 'cosa deve essere contatti, risultati o campagne' }, 400)
  } catch (e) { return risposta({ errore: (e as Error).message }, 500) }
})
