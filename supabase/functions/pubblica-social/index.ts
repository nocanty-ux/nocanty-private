// Nocanty — pubblica sui social i post approvati e scaduti.
// La chiama il giro automatico del database (marketing_giro) ogni 10 minuti.
// Deploy: supabase functions deploy pubblica-social --no-verify-jwt
// Segreti: CHIAVE_CRON, SITE_URL, TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET, LINKEDIN_VERSION (es. 202610)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const SITE = (Deno.env.get('SITE_URL') || 'https://www.nocanty.com').replace(/\/$/, '')
const GRAPH = 'https://graph.facebook.com/v21.0'
const MAX_TENTATIVI = 3

type Post = {
  id: string; articolo_id: string | null; canale: string; lingua: string; testo: string
  immagine_url: string | null; immagini: string[] | null; link: string | null; tentativi: number
}
type Canale = { canale: string; account_id: string; lingue: string[]; token_scade_il: string | null }
type Esito = { id_esterno: string; link_esterno: string | null }

// Le immagini dei post (/api/slide) le genera l'area privata, non il sito
const IMG = (Deno.env.get('IMMAGINI_URL') || 'https://private.nocanty.com').replace(/\/$/, '')
const assoluto = (u: string) => (u.startsWith('http') ? u : IMG + (u.startsWith('/') ? u : '/' + u))

async function json(r: Response) {
  const t = await r.text()
  let d: any = {}
  try { d = t ? JSON.parse(t) : {} } catch { d = { raw: t } }
  if (!r.ok || d.error) throw new Error((d.error?.message || d.error?.code || d.message || t || r.statusText).toString().slice(0, 300))
  return d
}

// Link dell'articolo nella lingua del post (o quello italiano)
async function linkArticolo(p: Post): Promise<{ url: string | null; titolo: string | null; pubblicato: boolean }> {
  if (p.link) return { url: p.link, titolo: null, pubblicato: true }
  if (!p.articolo_id) return { url: null, titolo: null, pubblicato: true }
  const { data: base } = await db.from('articoli_blog').select('gruppo_id').eq('id', p.articolo_id).single()
  if (!base) return { url: null, titolo: null, pubblicato: true }
  const { data: vers } = await db.from('articoli_blog').select('slug, titolo, lingua, stato').eq('gruppo_id', base.gruppo_id)
  const a = vers?.find(v => v.lingua === p.lingua) || vers?.find(v => v.lingua === 'it')
  if (!a) return { url: null, titolo: null, pubblicato: true }
  // utm: così le statistiche sanno quale canale e quale articolo hanno portato visite e iscrizioni
  return { url: `${SITE}${a.lingua === 'en' ? '/en' : ''}/blog/${a.slug}?utm_source=${p.canale}&utm_medium=social&utm_campaign=${encodeURIComponent(a.slug)}`, titolo: a.titolo, pubblicato: a.stato === 'pubblicato' }
}

// ── Facebook: foto con didascalia, oppure post con link
async function facebook(p: Post, c: Canale, token: string, link: string | null): Promise<Esito> {
  const testo = link ? `${p.testo}\n\n${link}` : p.testo
  const img = p.immagine_url || p.immagini?.[0]
  const body = new URLSearchParams({ access_token: token })
  let d
  if (img) {
    body.set('url', assoluto(img)); body.set('caption', testo)
    d = await json(await fetch(`${GRAPH}/${c.account_id}/photos`, { method: 'POST', body }))
  } else {
    body.set('message', p.testo); if (link) body.set('link', link)
    d = await json(await fetch(`${GRAPH}/${c.account_id}/feed`, { method: 'POST', body }))
  }
  const id = d.post_id || d.id
  return { id_esterno: id, link_esterno: `https://www.facebook.com/${id}` }
}

// ── Instagram: immagine singola o carosello (i link nel testo non sono cliccabili)
async function instagram(p: Post, c: Canale, token: string): Promise<Esito> {
  const imgs = (p.immagini?.length ? p.immagini : p.immagine_url ? [p.immagine_url] : []).map(assoluto)
  if (!imgs.length) throw new Error('Instagram richiede almeno un\'immagine')
  const caption = p.testo
  const crea = (params: Record<string, string>) =>
    fetch(`${GRAPH}/${c.account_id}/media`, { method: 'POST', body: new URLSearchParams({ ...params, access_token: token }) }).then(json)
  let creationId: string
  if (imgs.length === 1) {
    creationId = (await crea({ image_url: imgs[0], caption })).id
  } else {
    const figli: string[] = []
    for (const u of imgs.slice(0, 10)) figli.push((await crea({ image_url: u, is_carousel_item: 'true' })).id)
    creationId = (await crea({ media_type: 'CAROUSEL', children: figli.join(','), caption })).id
  }
  // Instagram prepara il contenuto: aspetto che sia pronto (max ~30 s)
  for (let i = 0; i < 10; i++) {
    const s = await json(await fetch(`${GRAPH}/${creationId}?fields=status_code&access_token=${token}`))
    if (s.status_code === 'FINISHED') break
    if (s.status_code === 'ERROR') throw new Error('Instagram non ha accettato l\'immagine')
    await new Promise(r => setTimeout(r, 3000))
  }
  const pub = await json(await fetch(`${GRAPH}/${c.account_id}/media_publish`, {
    method: 'POST', body: new URLSearchParams({ creation_id: creationId, access_token: token }),
  }))
  let permalink: string | null = null
  try { permalink = (await json(await fetch(`${GRAPH}/${pub.id}?fields=permalink&access_token=${token}`))).permalink } catch { /* facoltativo */ }
  return { id_esterno: pub.id, link_esterno: permalink }
}

// ── LinkedIn: post della pagina aziendale con l'immagine grafica (o, senza immagine, con l'anteprima dell'articolo)
async function linkedin(p: Post, c: Canale, token: string, link: string | null, titolo: string | null): Promise<Esito> {
  const body: any = {
    author: `urn:li:organization:${c.account_id}`,
    commentary: p.testo.replace(/([\\(){}\[\]<>@|~_*#])/g, '\\$1'), // caratteri riservati di LinkedIn
    visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  }
  const img = p.immagine_url || p.immagini?.[0]
  if (img) {
    // Post con l'immagine grafica: si carica l'immagine, il link all'articolo va in fondo al testo
    const intest = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'LinkedIn-Version': Deno.env.get('LINKEDIN_VERSION') || '202610', 'X-Restli-Protocol-Version': '2.0.0' }
    const ini = await fetch('https://api.linkedin.com/rest/images?action=initializeUpload', { method: 'POST', headers: intest, body: JSON.stringify({ initializeUploadRequest: { owner: `urn:li:organization:${c.account_id}` } }) })
    if (!ini.ok) throw new Error(`LinkedIn immagine ${ini.status}: ${(await ini.text()).slice(0, 200)}`)
    const { value } = await ini.json()
    const foto = await fetch(assoluto(img))
    if (!foto.ok) throw new Error(`Immagine non trovata (${foto.status})`)
    const su = await fetch(value.uploadUrl, { method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: await foto.arrayBuffer() })
    if (!su.ok) throw new Error(`LinkedIn caricamento immagine ${su.status}`)
    if (link) body.commentary += `\n\n${link}`
    body.content = { media: { id: value.image, altText: (titolo || 'Nocanty').slice(0, 200) } }
  } else if (link) body.content = { article: { source: link, title: titolo || 'Nocanty' } }
  const r = await fetch('https://api.linkedin.com/rest/posts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`, 'Content-Type': 'application/json',
      'LinkedIn-Version': Deno.env.get('LINKEDIN_VERSION') || '202610', 'X-Restli-Protocol-Version': '2.0.0',
    },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error(`LinkedIn ${r.status}: ${(await r.text()).slice(0, 250)}`)
  const urn = r.headers.get('x-restli-id') || ''
  return { id_esterno: urn, link_esterno: urn ? `https://www.linkedin.com/feed/update/${urn}` : null }
}

// ── TikTok: carosello di foto (TikTok non accetta post di solo testo)
async function tokenTiktok(token: string, refresh: string | null, c: Canale): Promise<string> {
  const scade = c.token_scade_il ? new Date(c.token_scade_il).getTime() : 0
  if (scade - Date.now() > 30 * 60e3 || !refresh) return token
  const d = await json(await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_key: Deno.env.get('TIKTOK_CLIENT_KEY')!, client_secret: Deno.env.get('TIKTOK_CLIENT_SECRET')!,
      grant_type: 'refresh_token', refresh_token: refresh,
    }),
  }))
  await db.from('canali_social_segreti').update({ access_token: d.access_token, refresh_token: d.refresh_token, aggiornato_il: new Date().toISOString() }).eq('canale', 'tiktok')
  await db.from('canali_social').update({ token_scade_il: new Date(Date.now() + d.expires_in * 1000).toISOString() }).eq('canale', 'tiktok')
  return d.access_token
}

async function tiktok(p: Post, token: string): Promise<Esito> {
  const imgs = (p.immagini?.length ? p.immagini : p.immagine_url ? [p.immagine_url] : []).map(assoluto)
  if (!imgs.length) throw new Error('TikTok: serve almeno un\'immagine verticale (carosello)')
  const [titolo, ...resto] = p.testo.split('\n')
  const d = await json(await fetch('https://open.tiktokapis.com/v2/post/publish/content/init/', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({
      post_info: {
        title: titolo.slice(0, 90), description: resto.join('\n').trim().slice(0, 4000),
        privacy_level: Deno.env.get('TIKTOK_PRIVACY') || 'PUBLIC_TO_EVERYONE', disable_comment: false, auto_add_music: true,
      },
      source_info: { source: 'PULL_FROM_URL', photo_cover_index: 0, photo_images: imgs.slice(0, 35) },
      post_mode: 'DIRECT_POST', media_type: 'PHOTO',
    }),
  }))
  return { id_esterno: d.data?.publish_id, link_esterno: null }
}

Deno.serve(async req => {
  if (req.headers.get('x-chiave-cron') !== Deno.env.get('CHIAVE_CRON')) return new Response('Non autorizzato', { status: 401 })

  const { data: canali } = await db.from('canali_social').select('canale, account_id, lingue, token_scade_il').eq('collegato', true)
  const { data: segreti } = await db.from('canali_social_segreti').select('canale, access_token, refresh_token')
  const { data: posts } = await db.from('post_social').select('*')
    .eq('stato', 'programmato').lte('programmato_il', new Date().toISOString())
    .order('programmato_il').limit(15)

  const risultati: any[] = []
  for (const p of (posts || []) as Post[]) {
    const c = canali?.find(x => x.canale === p.canale) as Canale | undefined
    const s = segreti?.find(x => x.canale === p.canale)
    if (!c || !s?.access_token) continue // canale non ancora collegato: il post aspetta
    if (!c.lingue?.includes(p.lingua)) continue // lingua non pubblicata su questo canale
    try {
      const art = await linkArticolo(p)
      if (!art.pubblicato) continue // l'articolo non è ancora uscito: il post aspetta
      let e: Esito
      if (p.canale === 'facebook') e = await facebook(p, c, s.access_token, art.url)
      else if (p.canale === 'instagram') e = await instagram(p, c, s.access_token)
      else if (p.canale === 'linkedin') e = await linkedin(p, c, s.access_token, art.url, art.titolo)
      else e = await tiktok(p, await tokenTiktok(s.access_token, s.refresh_token, c))
      await db.from('post_social').update({
        stato: 'pubblicato', pubblicato_il: new Date().toISOString(), id_esterno: e.id_esterno, link_esterno: e.link_esterno, errore: null, updated_at: new Date().toISOString(),
      }).eq('id', p.id)
      risultati.push({ id: p.id, ok: true })
    } catch (err) {
      const msg = `${p.canale}: ${(err as Error).message}`
      const tentativi = p.tentativi + 1
      await db.from('post_social').update({
        tentativi, errore: msg, stato: tentativi >= MAX_TENTATIVI ? 'errore' : 'programmato', updated_at: new Date().toISOString(),
      }).eq('id', p.id)
      await db.from('canali_social').update({ ultimo_errore: msg, aggiornato_il: new Date().toISOString() }).eq('canale', p.canale)
      risultati.push({ id: p.id, ok: false, errore: msg })
    }
  }

  // Aggiorna i follower (una volta al giorno basta: lo faccio al primo giro dopo le 6)
  if (new Date().getUTCHours() === 5 && new Date().getUTCMinutes() < 10) {
    for (const c of canali || []) {
      const t = segreti?.find(x => x.canale === c.canale)?.access_token
      if (!t) continue
      try {
        let n: number | null = null
        if (c.canale === 'facebook') n = (await json(await fetch(`${GRAPH}/${c.account_id}?fields=followers_count&access_token=${t}`))).followers_count
        if (c.canale === 'instagram') n = (await json(await fetch(`${GRAPH}/${c.account_id}?fields=followers_count&access_token=${t}`))).followers_count
        if (c.canale === 'tiktok') n = (await json(await fetch('https://open.tiktokapis.com/v2/user/info/?fields=follower_count', { headers: { Authorization: `Bearer ${t}` } }))).data?.user?.follower_count
        if (n != null) await db.from('canali_social').update({ follower: n }).eq('canale', c.canale)
      } catch { /* i numeri non sono essenziali */ }
    }
  }

  return new Response(JSON.stringify({ pubblicati: risultati.filter(r => r.ok).length, risultati }), { headers: { 'Content-Type': 'application/json' } })
})
