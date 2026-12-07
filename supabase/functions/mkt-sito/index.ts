// Nocanty — porta pubblica del modulo per il sito (qualsiasi sito: basta il file collegamento-sito/mkt-sito.js)
//   POST { azione: 'iscrivi', email, nome?, lingua?, newsletter, consenso, liste?, guida?, origine? } → iscrizione alla newsletter o richiesta di una guida
//   POST { azione: 'secondo', email, nome?, cognome?, categoria?, citta?, lingua?, consenso, origine? } → richiesta di informazioni del secondo pubblico (aggiunta)
//   POST { azione: 'conferma', token }              → conferma l'iscrizione alla newsletter o la richiesta del secondo pubblico (doppio consenso, link nell'email)
//   POST { azione: 'disiscrivi', token }            → cancella dalla newsletter (pulsante della pagina /newsletter/disiscriviti)
//   POST ?azione=disiscrivi&t=TOKEN                 → disiscrizione a un clic del programma di posta (intestazione List-Unsubscribe):
//                                                     solo POST; un GET (antivirus che aprono i link) non fa niente
//   POST { azione: 'preferenze', token }            → liste scelte e liste disponibili
//   POST { azione: 'salva_preferenze', token, liste } → salva le liste scelte (nessuna = cancellato)
//   POST { azione: 'articoli', lingua?, pubblico?, limite? } / { azione: 'articolo', slug, lingua? } → blog pubblicato
//   POST { azione: 'visita', pagina, fonte? }       → conta la visita (Panoramica e Console guasti)
//   POST { azione: 'campagna', codice }             → visita arrivata da una campagna a pagamento (aggiunta pubblicità)
//   POST { azione: 'frase', lingua? }               → la frase del giorno (sezione facoltativa «Frasi del giorno»), nella lingua chiesta
//   POST { azione: 'risorse', tipo?, lingua?, limite? } → risorse pubblicate (audiolibri, testimonianze con consenso, lettere)
// Nessun dato personale esce da qui: solo contenuti pubblicati e le preferenze di chi ha il token della propria email.
// Deploy: supabase functions deploy mkt-sito --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const ORIGINI = (Deno.env.get('SITI_AMMESSI') || 'https://www.nocanty.com,https://nocanty.com').split(',').map(x => x.trim()).filter(Boolean)
const intestazioni = (o: string | null) => ({
  'Access-Control-Allow-Origin': o && (ORIGINI.includes(o) || ORIGINI.includes('*')) ? o : ORIGINI[0],
  'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin',
  'Content-Type': 'application/json',
})
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

Deno.serve(async req => {
  const o = req.headers.get('origin')
  const h = intestazioni(o)
  const risposta = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: h })
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h })
  if (req.method !== 'POST') return risposta({ errore: 'Metodo non ammesso' }, 405)
  // 2.0.6 (C2): disiscrizione a un clic (RFC 8058). Gmail e gli altri mandano un POST con corpo «List-Unsubscribe=One-Click»;
  // il token sta nell'indirizzo. Due disiscrizioni non scrivono due righe nel registro dei consensi.
  const qs = new URL(req.url).searchParams
  if (qs.get('azione') === 'disiscrivi') {
    const { data } = await db.rpc('mkt_newsletter_disiscrivi', { p_token: String(qs.get('t') || '') })
    return risposta({ ok: !!data }, data ? 200 : 400)
  }
  const b = await req.json().catch(() => ({}))
  try {
    switch (b.azione) {
      case 'iscrivi': {
        if (b.sito_web) return risposta({ ok: true })                       // campo trappola per i robot: si finge che sia andata
        const email = String(b.email || '').trim().toLowerCase()
        if (!EMAIL.test(email) || email.length > 200) return risposta({ errore: 'Email non valida' }, 400)
        if (b.newsletter && !b.consenso) return risposta({ errore: 'Serve il consenso' }, 400)
        const origine = b.origine || {}
        const { data, error } = await db.rpc('mkt_sito_iscrivi', {
          p_email: email, p_nome: b.nome || null, p_lingua: b.lingua || null, p_fonte: origine.fonte || 'diretto', p_pagina: origine.pagina || null,
          p_newsletter: !!b.newsletter, p_liste: Array.isArray(b.liste) ? b.liste : null, p_guida: b.guida || null, p_guida_inviata: false,
        })
        if (error) return risposta({ errore: error.message }, 400)
        if (origine.campagna) await db.from('mkt_contatti').update({ campagna: String(origine.campagna).slice(0, 100) }).eq('id', data.id).is('campagna', null)
        // 2.0.6 (C3): il testo del consenso mostrato; entra nel registro dei consensi quando la persona conferma
        if (b.newsletter && b.versione_consenso) await db.from('mkt_contatti').update({ consenso_versione: String(b.versione_consenso).slice(0, 300) }).eq('id', data.id).eq('newsletter', false)
        // la guida e l'email di conferma dell'iscrizione (doppio consenso) partono subito
        if (b.guida || data?.da_confermare) await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/mkt-invia-email`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ azione: 'guide' }) }).catch(() => null)
        return risposta({ ok: true, nuovo: data?.nuovo ?? false, da_confermare: !!data?.da_confermare })
      }
      // Secondo pubblico (aggiunta): entra nella serie solo dopo il clic nell'email di conferma, che parte subito
      case 'secondo': {
        if (b.sito_web) return risposta({ ok: true })
        const email = String(b.email || '').trim().toLowerCase()
        if (!EMAIL.test(email) || email.length > 200) return risposta({ errore: 'Email non valida' }, 400)
        if (!b.consenso) return risposta({ errore: 'Serve il consenso' }, 400)
        const { error } = await db.rpc('mkt_contatti_secondo_iscrivi', {
          p_email: email, p_nome: b.nome || null, p_cognome: b.cognome || null, p_categoria: b.categoria || null, p_citta: b.citta || null,
          p_lingua: b.lingua || null, p_consenso: true, p_origine: b.origine || {},
        })
        if (error) return risposta({ errore: error.message }, 400)
        await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/mkt-invia-email`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ azione: 'conferme' }) }).catch(() => null)
        return risposta({ ok: true, da_confermare: true })
      }
      // Doppio consenso: il clic sul link dell'email di conferma (pagina /newsletter/conferma?t=TOKEN del sito).
      // Lo stesso link vale per la newsletter e per il secondo pubblico (se l'aggiunta non c'è, la seconda prova non trova niente)
      case 'conferma': {
        const token = String(b.token || '')
        let { data } = await db.rpc('mkt_conferma_newsletter', { p_token: token })
        if (!data) data = (await db.rpc('mkt_contatti_secondo_conferma', { p_token: token })).data
        return risposta({ ok: !!data }, data ? 200 : 400)
      }
      case 'disiscrivi': {
        const { data } = await db.rpc('mkt_newsletter_disiscrivi', { p_token: String(b.token || '') })
        return risposta({ ok: !!data })
      }
      case 'preferenze': {
        const { data } = await db.rpc('mkt_preferenze_newsletter', { p_token: String(b.token || '') })
        return data ? risposta(data) : risposta({ errore: 'Link non valido' }, 404)
      }
      case 'salva_preferenze': {
        const { data } = await db.rpc('mkt_salva_preferenze_newsletter', { p_token: String(b.token || ''), p_liste: Array.isArray(b.liste) ? b.liste : [] })
        return risposta({ ok: !!data })
      }
      case 'articoli': {
        let q = db.from('mkt_articoli_blog').select('slug, titolo, estratto, lingua, gruppo_id, categoria, pubblicato_il, copertina_url, copertina_credito, copertina_credito_url, autore_nome')
          .eq('stato', 'pubblicato').order('pubblicato_il', { ascending: false }).limit(Math.min(Number(b.limite) || 20, 100))
        if (b.lingua) q = q.eq('lingua', b.lingua)
        if (b.pubblico) q = q.eq('pubblico', b.pubblico)
        const { data } = await q
        return risposta({ articoli: data || [] })
      }
      case 'articolo': {
        let q = db.from('mkt_articoli_blog').select('*').eq('stato', 'pubblicato').eq('slug', String(b.slug || ''))
        if (b.lingua) q = q.eq('lingua', b.lingua)
        const { data } = await q.limit(1).maybeSingle()
        if (!data) return risposta({ errore: 'Articolo non trovato' }, 404)
        const { data: lingue } = await db.from('mkt_articoli_blog').select('lingua, slug').eq('gruppo_id', data.gruppo_id).eq('stato', 'pubblicato')
        const { autore_id: _a, piano_id: _p, ...pubblico } = data as any
        return risposta({ articolo: pubblico, traduzioni: lingue || [] })
      }
      case 'visita': {
        await db.rpc('mkt_registra_visita', { p_pagina: String(b.pagina || '/').slice(0, 200), p_fonte: b.fonte ? String(b.fonte).slice(0, 30) : null })
        return risposta({ ok: true })
      }
      // Clic da un post social (link con utm_content = id del post): serve a imparare gli orari migliori
      case 'clic_post': {
        const id = String(b.post || '')
        // (il costruttore delle query di supabase-js non ha .catch: l'errore si legge dal risultato)
        if (/^[0-9a-f-]{36}$/i.test(id)) await db.rpc('mkt_registra_clic_post', { p_post: id })
        return risposta({ ok: true })
      }
      case 'campagna': {
        await db.rpc('mkt_registra_visita_campagna', { p_campagna: String(b.codice || '') })
        return risposta({ ok: true })
      }
      case 'frase': {
        const lingua = /^[a-z]{2}$/.test(String(b.lingua || '')) ? String(b.lingua) : null
        const { data } = await db.rpc('mkt_pensiero_del_giorno', { p_lingua: lingua || 'it' })
        return risposta({ frase: data || null })
      }
      case 'risorse': {
        const TIPI = ['audiolibro', 'testimonianza', 'lettera']
        let q = db.from('mkt_risorse').select('id, tipo, lingua, titolo, autore, testo, copertina_url, link, durata, ordine, created_at')
          .eq('pubblicato', true).order('ordine').order('created_at', { ascending: false }).limit(Math.min(Number(b.limite) || 50, 200))
        if (TIPI.includes(b.tipo)) q = q.eq('tipo', b.tipo)
        if (/^[a-z]{2}$/.test(String(b.lingua || ''))) q = q.eq('lingua', b.lingua)
        const { data } = await q
        return risposta({ risorse: data || [] })
      }
      default: return risposta({ errore: 'Azione sconosciuta' }, 400)
    }
  } catch (e) {
    return risposta({ errore: (e as Error).message }, 500)
  }
})
