// Nocanty — foto di copertina degli articoli (Unsplash)
//   POST { azione: 'cerca', q }                        → 12 foto
//   POST { azione: 'scegli', articolo_id, foto }       → la mette come copertina a tutte le lingue dell'articolo
//   POST { azione: 'scegli_post', post_ids, foto }     → «Cambia foto»: la mette nell'immagine dei post (tutte le lingue)
// Solo admin con permesso Marketing. Segreto: UNSPLASH_ACCESS_KEY
// Deploy: supabase functions deploy mkt-foto-copertina   (verifica JWT attiva)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ── Unsplash (stesso codice in mkt-foto-copertina e mkt-bozze: ogni funzione è un file unico) ──
const KEY = Deno.env.get('UNSPLASH_ACCESS_KEY') || ''
const UTM = 'utm_source=nocanty&utm_medium=referral'

type Foto = { id: string; anteprima: string; url: string; autore: string; autore_url: string; download: string; descrizione: string }

async function cercaFoto(q: string, quante = 12): Promise<Foto[]> {
  if (!KEY) throw new Error('Manca il segreto UNSPLASH_ACCESS_KEY')
  const r = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=${quante}&orientation=landscape&content_filter=high`, {
    headers: { Authorization: `Client-ID ${KEY}`, 'Accept-Version': 'v1' },
  })
  if (!r.ok) throw new Error(`Unsplash: ${r.status}`)
  const j = await r.json()
  return (j.results || []).map((f: any) => ({
    id: f.id,
    anteprima: f.urls.small,
    url: `${f.urls.raw}&w=1600&h=1000&fit=crop&q=80&auto=format`,
    autore: f.user.name,
    autore_url: `${f.user.links.html}?${UTM}`,
    download: f.links.download_location,
    descrizione: f.alt_description || '',
  }))
}

// Unsplash chiede di "segnalare il download" quando una foto viene usata
async function segnalaUso(download: string) {
  // l'indirizzo arriva dal pannello: la chiave di Unsplash si manda solo a Unsplash, mai a un indirizzo qualsiasi
  if (!KEY || !download || !/^https:\/\/api\.unsplash\.com\//.test(String(download))) return
  await fetch(download, { headers: { Authorization: `Client-ID ${KEY}` } }).catch(() => {})
}

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const risposta = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const { data: { user } } = await db.auth.getUser((req.headers.get('Authorization') || '').replace('Bearer ', ''))
  if (!user) return risposta({ errore: 'Accesso richiesto' }, 401)
  const { data: io } = await db.from('mkt_staff').select('ruolo, permessi').eq('utente_id', user.id).maybeSingle()
  if (!io || !(io.ruolo === 'admin' || (io.permessi || []).includes('marketing'))) return risposta({ errore: 'Non hai il permesso Marketing' }, 403)

  try {
    const body = await req.json()
    if (body.azione === 'cerca') return risposta({ foto: await cercaFoto(String(body.q || '').slice(0, 100)) })
    if (body.azione === 'scegli') {
      const f = body.foto
      const { data: a } = await db.from('mkt_articoli_blog').select('id, gruppo_id').eq('id', body.articolo_id).single()
      if (!a) return risposta({ errore: 'Articolo non trovato' }, 404)
      const campi = { copertina_url: f.url, copertina_credito: f.autore, copertina_credito_url: f.autore_url }
      if (a.gruppo_id) await db.from('mkt_articoli_blog').update(campi).eq('gruppo_id', a.gruppo_id)
      else await db.from('mkt_articoli_blog').update(campi).eq('id', a.id)
      await segnalaUso(f.download)
      return risposta({ ok: true, ...campi })
    }
    if (body.azione === 'scegli_post') {
      const f = body.foto
      const DIM: Record<string, [number, number]> = { '9x16': [1080, 1920], '4x5': [1080, 1350], '1x1': [1080, 1080], '191x100': [1200, 628] }
      const conFoto = (u: string) => {
        const url = new URL(u, 'https://www.nocanty.com')
        const [w, h] = DIM[url.searchParams.get('formato') || '4x5'] || DIM['4x5']
        url.searchParams.set('foto', String(f.url).replace(/&w=\d+&h=\d+/, `&w=${w}&h=${h}`).replace('&fit=crop', '&fit=crop&crop=faces,entropy'))
        if (url.searchParams.get('stile') !== 'volto') url.searchParams.set('stile', 'foto')
        return url.pathname + url.search
      }
      const { data: posts } = await db.from('mkt_post_social').select('id, immagine_url, immagini, stato, stile').in('id', (body.post_ids || []).slice(0, 10))
      for (const p of posts || []) {
        if (p.stato === 'pubblicato') continue
        const immagini = p.immagini?.length ? [conFoto(p.immagini[0]), ...p.immagini.slice(1)] : null
        const immagine_url = immagini ? immagini[0] : p.immagine_url ? conFoto(p.immagine_url) : null
        // lo stile «volto» resta volto (l'immagine tiene il modello volto): conta così in «Cosa funziona»
        await db.from('mkt_post_social').update({ immagine_url, immagini, stile: immagini ? 'carosello' : p.stile === 'volto' ? 'volto' : 'foto' }).eq('id', p.id)
      }
      await segnalaUso(f.download)
      return risposta({ ok: true })
    }
    return risposta({ errore: 'Azione sconosciuta' }, 400)
  } catch (e) {
    return risposta({ errore: (e as Error).message }, 500)
  }
})
