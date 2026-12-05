// Nocanty — Immagini dei post create con l'IA (il Graphic Designer del team).
// Impostazioni → Intelligenza artificiale → Immagini dei post: modo (gratuite | ia | misto), servizio, qualità, budget al mese.
// La coda è mkt_immagini_ia: mkt-bozze ci mette le immagini da fare (post con foto o carosello, copertine, annunci);
// qui si fanno una alla volta, dentro il budget, e si mettono sul contenuto al posto della foto gratuita provvisoria.
//   POST { azione: 'giro' [, lavoro_id] } (x-chiave-cron, dal database ogni 10 minuti o dal motore) → fa le immagini in coda
//   POST { azione: 'verifica' } (pannello, permesso Impostazioni) → la chiave del servizio scelto c'è?
// Servizi: fal.ai (FAL_KEY: più modelli con una chiave), OpenAI GPT Image (OPENAI_API_KEY), Google Nano Banana (GOOGLE_AI_KEY).
// Budget finito: l'immagine aspetta e il direttore chiede in chat (mkt_immagini_prenota): alzare il budget o foto gratuite.
// Deploy: supabase functions deploy mkt-immagini --no-verify-jwt
// Segreti: CHIAVE_CRON e la chiave del servizio scelto
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const risposta = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
function uguali(a: string, b: string) { if (!a || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 }

const SEGRETO: Record<string, string> = { fal: 'FAL_KEY', openai: 'OPENAI_API_KEY', google: 'GOOGLE_AI_KEY' }
const MODELLI: Record<string, Record<string, string>> = {
  fal: { economica: 'fal-ai/flux/schnell', media: 'fal-ai/flux/dev', migliore: 'fal-ai/flux-pro/v1.1' },
  openai: { economica: 'gpt-image-1:low', media: 'gpt-image-1:medium', migliore: 'gpt-image-1:high' },
  google: { economica: 'gemini-2.5-flash-image', media: 'gemini-2.5-flash-image', migliore: 'gemini-3-pro-image-preview' },
}
// formato del contenuto → proporzioni chieste al servizio
const PROPORZIONI: Record<string, { fal: string; openai: string; google: string }> = {
  '1x1': { fal: 'square_hd', openai: '1024x1024', google: '1:1' },
  '4x5': { fal: 'portrait_4_3', openai: '1024x1536', google: '4:5' },
  '9x16': { fal: 'portrait_16_9', openai: '1024x1536', google: '9:16' },
  '191x100': { fal: 'landscape_16_9', openai: '1536x1024', google: '16:9' },
  '16x9': { fal: 'landscape_16_9', openai: '1536x1024', google: '16:9' },
}

async function conf() {
  const { data } = await db.rpc('mkt_immagini_conf')
  return (data || {}) as any
}
function modelloDi(c: any) {
  const s = c.servizio || 'fal', q = c.qualita || 'media'
  return String(c.modelli?.[s]?.[q] || MODELLI[s]?.[q] || MODELLI.fal.media)
}
// La descrizione della scena (in inglese, scritta dallo specialista) diventa la richiesta per l'immagine.
// Il testo sull'immagine lo mette il modello grafico: nell'immagine niente scritte.
function richiesta(prompt: string, tono: string | null) {
  const umore = tono === 'serio' ? 'calm, thoughtful mood, no smiling people' : tono === 'positivo' ? 'warm, positive mood' : 'natural, balanced mood'
  return `${prompt}. Realistic photograph, natural light, ${umore}, clean composition with space for a headline. No text, no letters, no logos, no watermarks.`
}

async function scarica(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`download ${r.status}`)
  return { bytes: new Uint8Array(await r.arrayBuffer()), tipo: r.headers.get('content-type') || 'image/png' }
}
const daBase64 = (b: string) => Uint8Array.from(atob(b), c => c.charCodeAt(0))

async function crea(servizio: string, modello: string, testo: string, formato: string): Promise<{ bytes: Uint8Array; tipo: string }> {
  const chiave = Deno.env.get(SEGRETO[servizio] || '')
  if (!chiave) throw new Error(`manca il segreto ${SEGRETO[servizio]}`)
  const p = PROPORZIONI[formato] || PROPORZIONI['1x1']
  const segnale = AbortSignal.timeout(120000)
  if (servizio === 'fal') {
    const r = await fetch(`https://fal.run/${modello}`, {
      method: 'POST', signal: segnale, headers: { Authorization: `Key ${chiave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: testo, image_size: p.fal, num_images: 1, enable_safety_checker: true }),
    })
    const d = await r.json().catch(() => ({}))
    const u = d?.images?.[0]?.url
    if (!r.ok || !u) throw new Error(`fal.ai ${r.status}: ${JSON.stringify(d?.detail || d?.error || d).slice(0, 200)}`)
    return await scarica(u)
  }
  if (servizio === 'openai') {
    const [m, qualita] = modello.split(':')
    const r = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST', signal: segnale, headers: { Authorization: `Bearer ${chiave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: m, prompt: testo, size: p.openai, n: 1, ...(qualita ? { quality: qualita } : {}) }),
    })
    const d = await r.json().catch(() => ({}))
    const b = d?.data?.[0]?.b64_json
    if (!r.ok || !b) throw new Error(`OpenAI ${r.status}: ${String(d?.error?.message || '').slice(0, 200)}`)
    return { bytes: daBase64(b), tipo: 'image/png' }
  }
  if (servizio === 'google') {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modello}:generateContent`, {
      method: 'POST', signal: segnale, headers: { 'x-goog-api-key': chiave, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: testo }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: p.google } } }),
    })
    const d = await r.json().catch(() => ({}))
    const parte = (d?.candidates?.[0]?.content?.parts || []).find((x: any) => x.inlineData?.data)
    if (!r.ok || !parte) throw new Error(`Google ${r.status}: ${String(d?.error?.message || d?.candidates?.[0]?.finishReason || '').slice(0, 200)}`)
    return { bytes: daBase64(parte.inlineData.data), tipo: parte.inlineData.mimeType || 'image/png' }
  }
  throw new Error('servizio sconosciuto')
}

// L'immagine sul contenuto: nei post sostituisce la foto del modello grafico (il titolo resta sopra)
function conFoto(u: string | null, foto: string) {
  if (!u) return foto
  const i = u.indexOf('/api/slide?')
  if (i < 0) return foto
  const q = new URLSearchParams(u.slice(i + 11))
  q.set('foto', foto)
  if (q.get('stile') === 'testo' || q.get('stile') === 'citazione') q.set('stile', 'foto')
  return `${u.slice(0, i)}/api/slide?${q.toString()}`
}
async function segnaContenuto(tipo: string, rif: string, stato: string, url?: string) {
  if (tipo === 'post') {
    const { data: p } = await db.from('mkt_post_social').select('immagine_url, immagini').eq('id', rif).maybeSingle()
    if (!p) return
    const campi: any = { immagine_ia: stato }
    if (url) {
      campi.immagine_url = conFoto(p.immagine_url, url)
      if (Array.isArray(p.immagini) && p.immagini.length) campi.immagini = [conFoto(p.immagini[0], url), ...p.immagini.slice(1)]
    }
    await db.from('mkt_post_social').update(campi).eq('id', rif)
  } else if (tipo === 'articolo') {
    await db.from('mkt_articoli_blog').update(url ? { immagine_ia: stato, copertina_url: url, copertina_credito: null, copertina_credito_url: null } : { immagine_ia: stato }).eq('gruppo_id', rif)
  } else if (tipo === 'annuncio') {
    await db.from('mkt_annunci').update(url ? { immagine_ia: stato, immagine_url: url } : { immagine_ia: stato }).eq('id', rif)
  }
}

async function unaImmagine(x: any, c: any) {
  const { data: esito } = await db.rpc('mkt_immagini_prenota', { p_id: x.id })
  if (esito === 'gratuita') { await segnaContenuto(x.tipo, x.rif, 'gratuita'); return 'gratuita' }
  if (esito === 'budget') { await segnaContenuto(x.tipo, x.rif, 'attesa_budget'); return 'budget' }
  if (esito !== 'ok') return 'saltata'
  const servizio = c.servizio || 'fal', modello = modelloDi(c)
  try {
    const { bytes, tipo } = await crea(servizio, modello, richiesta(x.prompt, x.tono || null), x.formato)
    const est = tipo.includes('jpeg') ? 'jpg' : tipo.includes('webp') ? 'webp' : 'png'
    const percorso = `${new Date().toISOString().slice(0, 7)}/${x.id}.${est}`
    const { error: eu } = await db.storage.from('mkt-immagini').upload(percorso, bytes, { contentType: tipo, upsert: true })
    if (eu) throw new Error(`archivio: ${eu.message}`)
    const url = db.storage.from('mkt-immagini').getPublicUrl(percorso).data.publicUrl
    await db.from('mkt_immagini_ia').update({ stato: 'fatta', url, modello, fatta_il: new Date().toISOString(), errore: null }).eq('id', x.id)
    await segnaContenuto(x.tipo, x.rif, 'fatta', url)
    return 'fatta'
  } catch (e) {
    // non riuscita: non si paga; si riprova fino a 3 volte, poi resta la foto gratuita
    const fine = (x.tentativi || 0) + 1 >= 3
    await db.from('mkt_immagini_ia').update({ stato: fine ? 'errore' : 'da_fare', costo: 0, errore: String((e as Error).message).slice(0, 300) }).eq('id', x.id)
    if (fine) await segnaContenuto(x.tipo, x.rif, 'errore')
    return 'errore'
  }
}

async function giro(lavoroId?: string) {
  const inizio = Date.now()
  // immagini rimaste a metà (funzione interrotta): tornano in coda, senza costo
  await db.from('mkt_immagini_ia').update({ stato: 'da_fare', costo: 0 }).eq('stato', 'in_corso').lt('creata_il', new Date(Date.now() - 15 * 6e4).toISOString())
  const c = await conf()
  const conti: Record<string, number> = {}
  for (;;) {
    if (Date.now() - inizio > 100000) break   // dentro il tempo massimo della funzione: il resto al prossimo giro
    let q = db.from('mkt_immagini_ia').select('*').eq('stato', 'da_fare').order('creata_il').limit(1)
    if (lavoroId) q = q.eq('lavoro_id', lavoroId)
    const { data } = await q
    const x = data?.[0]
    if (!x) break
    const e = await unaImmagine(x, c)
    conti[e] = (conti[e] || 0) + 1
    if (e === 'budget') break
  }
  // il team riprende la revisione (il Brand Controller guarda anche le immagini)
  await db.rpc('mkt_ia_sveglia').then(() => null, () => null)
  const { count } = await db.from('mkt_immagini_ia').select('id', { count: 'exact', head: true }).eq('stato', 'da_fare')
  if (count && !conti.budget && Date.now() - inizio > 100000) await db.rpc('mkt_immagini_sveglia').then(() => null, () => null)
  return { ...conti, restano: count || 0 }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const body = await req.json().catch(() => ({}))
  if (uguali(req.headers.get('x-chiave-cron') || '', Deno.env.get('CHIAVE_CRON') || '')) {
    if (body.azione === 'giro' || !body.azione) return risposta(await giro(body.lavoro_id || undefined))
    return risposta({ errore: 'Azione sconosciuta' }, 400)
  }
  // dal pannello: solo chi ha il permesso Impostazioni
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  const { data: { user } } = await db.auth.getUser(token)
  if (!user) return risposta({ errore: 'Non autorizzato' }, 401)
  const { data: io } = await db.from('mkt_staff').select('ruolo, permessi').eq('utente_id', user.id).maybeSingle()
  if (!io || (io.ruolo !== 'admin' && !(io.permessi || []).includes('impostazioni'))) return risposta({ errore: 'Serve il permesso Impostazioni' }, 403)
  if (body.azione === 'verifica') {
    const c = await conf()
    const s = c.servizio || 'fal'
    return risposta({ servizio: s, segreto: SEGRETO[s], configurato: !!Deno.env.get(SEGRETO[s]), modello: modelloDi(c) })
  }
  return risposta({ errore: 'Azione sconosciuta' }, 400)
})
