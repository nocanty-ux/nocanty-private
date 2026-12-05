// Nocanty — pubblica sui social i post approvati e scaduti.
// La chiama il giro automatico del database (mkt_giro) ogni 10 minuti.
// Deploy: supabase functions deploy mkt-pubblica-social --no-verify-jwt
// Segreti: CHIAVE_CRON, SITE_URL, TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET, LINKEDIN_VERSION (es. 202610)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const SITE = (Deno.env.get('SITE_URL') || 'https://www.nocanty.com').replace(/\/$/, '')
const GRAPH = 'https://graph.facebook.com/v21.0'
const MAX_TENTATIVI = 3

type Post = {
  id: string; articolo_id: string | null; canale: string; lingua: string; testo: string
  immagine_url: string | null; immagini: string[] | null; link: string | null; tentativi: number; pubblico?: string | null
}
type Canale = { canale: string; pubblico: string; profilo: string; account_id: string; lingue: string[]; token_scade_il: string | null }

// Profili social del secondo pubblico: «stessi» (escono sui profili del pubblico principale) o «propri» (impostazione social_pubblico_2)
let PROFILI_PROPRI = false
const profiloDi = (pubblico?: string | null) => (PROFILI_PROPRI && pubblico === 'secondo' ? 'secondo' : 'principale')
// Domanda D9: un profilo per social («tutte») o un profilo per ogni lingua (profilo = lingua del post)
let PER_LINGUA = false
const profiloLingua = (lingua: string) => (PER_LINGUA ? lingua : 'tutte')
type Esito = { id_esterno: string; link_esterno: string | null }

// Le immagini dei post (/api/slide) le genera il pannello, non il sito
const IMG = (Deno.env.get('IMMAGINI_URL') || 'https://private.nocanty.com').replace(/\/$/, '')
const assoluto = (u: string) => (u.startsWith('http') ? u : IMG + (u.startsWith('/') ? u : '/' + u))

async function json(r: Response) {
  const t = await r.text()
  let d: any = {}
  try { d = t ? JSON.parse(t) : {} } catch { d = { raw: t } }
  if (!r.ok || d.error) throw new Error((d.error?.message || d.error?.code || d.message || t || r.statusText).toString().slice(0, 300))
  return d
}

// Link dell'articolo nella lingua del post (o quello nella lingua principale)
async function linkArticolo(p: Post): Promise<{ url: string | null; titolo: string | null; pubblicato: boolean }> {
  if (p.link) return { url: p.link, titolo: null, pubblicato: true }
  if (!p.articolo_id) return { url: null, titolo: null, pubblicato: true }
  const { data: base } = await db.from('mkt_articoli_blog').select('gruppo_id').eq('id', p.articolo_id).single()
  if (!base) return { url: null, titolo: null, pubblicato: true }
  const { data: vers } = await db.from('mkt_articoli_blog').select('slug, titolo, lingua, stato').eq('gruppo_id', base.gruppo_id)
  const { data: imp } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'lingue_attive').maybeSingle()
  let lp = 'it'; try { lp = JSON.parse(imp?.valore || '[]')[0] || lp } catch { /* predefinita */ }
  const a = vers?.find(v => v.lingua === p.lingua) || vers?.find(v => v.lingua === lp)
  if (!a) return { url: null, titolo: null, pubblicato: true }
  // utm: così le statistiche sanno quale canale e quale articolo hanno portato visite e iscrizioni;
  // utm_content = id del post: così SteadyPost conta i clic di ogni singolo post (per imparare gli orari migliori)
  return { url: `${SITE}${a.lingua === lp ? '' : '/' + a.lingua}/blog/${a.slug}?utm_source=${p.canale}&utm_medium=social&utm_campaign=${encodeURIComponent(a.slug)}&utm_content=${p.id}`, titolo: a.titolo, pubblicato: a.stato === 'pubblicato' }
}

// ── Facebook: foto con didascalia, oppure post con link
async function facebook(p: Post, c: Canale, token: string, link: string | null): Promise<Esito> {
  const testo = link ? `${p.testo}\n\n${link}` : p.testo
  const img = p.immagine_url || p.immagini?.[0]
  const body = new URLSearchParams({ access_token: token })
  let d
  if ((p.immagini?.length || 0) > 1) {
    // Carosello → Reel: su Facebook le pagine non possono pubblicare un carosello che si scorre,
    // quindi le slide diventano un video verticale che scorre da solo (/api/reel sul pannello)
    const reel = `${IMG.replace(/\/api\/slide$/, "")}/api/reel?i=${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(p.immagini!.map(assoluto))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
    const inizio = await json(await fetch(`${GRAPH}/${c.account_id}/video_reels`, { method: 'POST',
      body: new URLSearchParams({ access_token: token, upload_phase: 'start' }) }))
    const video = inizio.video_id
    if (!video) throw new Error('facebook: reel non avviato')
    await json(await fetch(`https://rupload.facebook.com/video-upload/${GRAPH.split('/').pop()}/${video}`, { method: 'POST',
      headers: { Authorization: `OAuth ${token}`, file_url: reel } }))
    await json(await fetch(`${GRAPH}/${c.account_id}/video_reels`, { method: 'POST',
      body: new URLSearchParams({ access_token: token, upload_phase: 'finish', video_id: video, video_state: 'PUBLISHED', description: testo }) }))
    return { id_esterno: video, link_esterno: `https://www.facebook.com/reel/${video}` }
  } else if (img) {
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
  await db.from('mkt_canali_social_segreti').update({ access_token: d.access_token, refresh_token: d.refresh_token, aggiornato_il: new Date().toISOString() }).eq('canale', 'tiktok').eq('pubblico', c.pubblico).eq('profilo', c.profilo)
  await db.from('mkt_canali_social').update({ token_scade_il: new Date(Date.now() + d.expires_in * 1000).toISOString() }).eq('canale', 'tiktok').eq('pubblico', c.pubblico).eq('profilo', c.profilo)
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

// ── Numeri dei post (per imparare gli orari migliori): letti 1 e 3 giorni dopo l'uscita.
// Facebook e Instagram: persone raggiunte e interazioni. LinkedIn: interazioni (mi piace e commenti).
// TikTok: visualizzazioni e interazioni, trovando il video per orario di pubblicazione. I clic al sito arrivano a parte, dal sito.
const LI_INTEST = (t: string) => ({ Authorization: `Bearer ${t}`, 'LinkedIn-Version': Deno.env.get('LINKEDIN_VERSION') || '202610', 'X-Restli-Protocol-Version': '2.0.0' })
async function numeriPost(p: any, c: Canale, token: string): Promise<{ raggiunti: number; interazioni: number }> {
  if (p.canale === 'facebook') {
    const d = await json(await fetch(`${GRAPH}/${p.id_esterno}?fields=reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares,insights.metric(post_impressions_unique)&access_token=${token}`))
    const raggiunti = Number(d.insights?.data?.[0]?.values?.[0]?.value || 0)
    return { raggiunti, interazioni: Number(d.reactions?.summary?.total_count || 0) + Number(d.comments?.summary?.total_count || 0) + Number(d.shares?.count || 0) }
  }
  if (p.canale === 'instagram') {
    const d = await json(await fetch(`${GRAPH}/${p.id_esterno}/insights?metric=reach,total_interactions&access_token=${token}`))
    const v = (n: string) => Number(d.data?.find((x: any) => x.name === n)?.values?.[0]?.value || 0)
    return { raggiunti: v('reach'), interazioni: v('total_interactions') }
  }
  if (p.canale === 'linkedin') {
    const d = await json(await fetch(`https://api.linkedin.com/rest/socialActions/${encodeURIComponent(p.id_esterno)}`, { headers: LI_INTEST(token) }))
    return { raggiunti: 0, interazioni: Number(d.likesSummary?.totalLikes || 0) + Number(d.commentsSummary?.aggregatedTotalComments || 0) }
  }
  // TikTok: l'id del post è quello della pubblicazione; il video si trova per orario (entro 30 minuti)
  const d = await json(await fetch('https://open.tiktokapis.com/v2/video/list/?fields=id,create_time,like_count,comment_count,share_count,view_count', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ max_count: 20 }) }))
  const t = new Date(p.pubblicato_il).getTime() / 1000
  const v = (d.data?.videos || []).find((x: any) => Math.abs(Number(x.create_time) - t) < 1800)
  if (!v) throw new Error('video non trovato')
  return { raggiunti: Number(v.view_count || 0), interazioni: Number(v.like_count || 0) + Number(v.comment_count || 0) + Number(v.share_count || 0) }
}

async function leggiNumeri(canali: Canale[], segreti: any[]) {
  const ora = Date.now()
  const { data: posts } = await db.from('mkt_post_social').select('id, canale, pubblico, lingua, id_esterno, pubblicato_il')
    .eq('stato', 'pubblicato').not('id_esterno', 'is', null)
    .gte('pubblicato_il', new Date(ora - 8 * 864e5).toISOString()).lte('pubblicato_il', new Date(ora - 20 * 36e5).toISOString())
  if (!posts?.length) return 0
  const { data: gia } = await db.from('mkt_post_numeri').select('post_id, letture, letto_il').in('post_id', posts.map(p => p.id))
  let letti = 0
  for (const p of posts) {
    const g = gia?.find(x => x.post_id === p.id)
    // due letture: dopo 1 giorno e dopo 3 giorni
    if (g && (g.letture >= 2 || (g.letto_il && ora - new Date(g.letto_il).getTime() < 44 * 36e5))) continue
    const pr = profiloDi(p.pubblico), pl = profiloLingua(p.lingua)
    const c = canali.find(x => x.canale === p.canale && x.pubblico === pr && x.profilo === pl)
    const s = segreti.find(x => x.canale === p.canale && x.pubblico === pr && x.profilo === pl)
    if (!c || !s?.access_token) continue
    try {
      const token = p.canale === 'tiktok' ? await tokenTiktok(s.access_token, s.refresh_token, c) : s.access_token
      const n = await numeriPost(p, c, token)
      await db.from('mkt_post_numeri').upsert({ post_id: p.id, raggiunti: n.raggiunti, interazioni: n.interazioni, letture: (g?.letture || 0) + 1, letto_il: new Date().toISOString(), ultimo_errore: null, aggiornato_il: new Date().toISOString() }, { onConflict: 'post_id', ignoreDuplicates: false })
      letti++
    } catch (e) {
      await db.from('mkt_post_numeri').upsert({ post_id: p.id, ultimo_errore: `${p.canale}: ${(e as Error).message}`.slice(0, 300), aggiornato_il: new Date().toISOString() }, { onConflict: 'post_id' })
    }
  }
  return letti
}

Deno.serve(async req => {
  if (req.headers.get('x-chiave-cron') !== Deno.env.get('CHIAVE_CRON')) return new Response('Non autorizzato', { status: 401 })

  PROFILI_PROPRI = ((await db.from('mkt_impostazioni').select('valore').eq('chiave', 'social_pubblico_2').maybeSingle()).data?.valore || 'stessi') === 'propri'
  PER_LINGUA = ((await db.from('mkt_impostazioni').select('valore').eq('chiave', 'social_profili').maybeSingle()).data?.valore || 'per_social') === 'per_lingua'
  const { data: canali } = await db.from('mkt_canali_social').select('canale, pubblico, profilo, account_id, lingue, token_scade_il').eq('collegato', true)
  const { data: segreti } = await db.from('mkt_canali_social_segreti').select('canale, pubblico, profilo, access_token, refresh_token')
  // Si leggono più post di quelli che si pubblicano: quelli che aspettano (social non collegato, lingua non attiva sul social,
  // articolo non ancora uscito) non devono bloccare la coda di quelli che possono uscire (al massimo 15 pubblicazioni per giro)
  const { data: posts } = await db.from('mkt_post_social').select('*')
    .eq('stato', 'programmato').lte('programmato_il', new Date().toISOString())
    .order('programmato_il').limit(300)

  const risultati: any[] = []
  let tentati = 0
  for (const p of (posts || []) as Post[]) {
    if (tentati >= 15) break
    const pr = profiloDi(p.pubblico), pl = profiloLingua(p.lingua)
    const c = canali?.find(x => x.canale === p.canale && x.pubblico === pr && x.profilo === pl) as Canale | undefined
    const s = segreti?.find(x => x.canale === p.canale && x.pubblico === pr && x.profilo === pl)
    if (!c || !s?.access_token) continue // canale non ancora collegato: il post aspetta
    if (!c.lingue?.includes(p.lingua)) continue // lingua non pubblicata su questo canale
    try {
      const art = await linkArticolo(p)
      if (!art.pubblicato) continue // l'articolo non è ancora uscito: il post aspetta
      // Lo prende solo questo giro: se nel frattempo un altro giro (o «Rigenera il sito», che rilancia il giro) l'ha già preso,
      // updated_at è cambiato e qui si passa oltre (altrimenti il post uscirebbe due volte sul social).
      // Un post toccato negli ultimi 3 minuti si lascia al giro dopo: può essere quello che un altro giro sta pubblicando proprio ora
      // (Instagram e Facebook impiegano anche decine di secondi) e che risulta ancora «programmato»
      const { data: preso } = await db.from('mkt_post_social').update({ updated_at: new Date().toISOString() })
        .eq('id', p.id).eq('stato', 'programmato').eq('updated_at', (p as any).updated_at)
        .lt('updated_at', new Date(Date.now() - 3 * 6e4).toISOString()).select('id')
      if (!preso?.length) continue
      tentati++
      let e: Esito
      if (p.canale === 'facebook') e = await facebook(p, c, s.access_token, art.url)
      else if (p.canale === 'instagram') e = await instagram(p, c, s.access_token)
      else if (p.canale === 'linkedin') e = await linkedin(p, c, s.access_token, art.url, art.titolo)
      else e = await tiktok(p, await tokenTiktok(s.access_token, s.refresh_token, c))
      await db.from('mkt_post_social').update({
        stato: 'pubblicato', pubblicato_il: new Date().toISOString(), id_esterno: e.id_esterno, link_esterno: e.link_esterno, errore: null, updated_at: new Date().toISOString(),
      }).eq('id', p.id)
      // Il collegamento funziona di nuovo: si toglie l'errore rimasto da un tentativo precedente (altrimenti l'allarme resta rosso)
      await db.from('mkt_canali_social').update({ ultimo_errore: null }).eq('canale', p.canale).eq('pubblico', pr).eq('profilo', pl).not('ultimo_errore', 'is', null)
      risultati.push({ id: p.id, ok: true })
    } catch (err) {
      const msg = `${p.canale}: ${(err as Error).message}`
      const tentativi = p.tentativi + 1
      await db.from('mkt_post_social').update({
        tentativi, errore: msg, stato: tentativi >= MAX_TENTATIVI ? 'errore' : 'programmato', updated_at: new Date().toISOString(),
      }).eq('id', p.id)
      await db.from('mkt_canali_social').update({ ultimo_errore: msg, aggiornato_il: new Date().toISOString() }).eq('canale', p.canale).eq('pubblico', pr).eq('profilo', pl)
      risultati.push({ id: p.id, ok: false, errore: msg })
    }
  }

  // Aggiorna i follower e legge i numeri dei post (una volta al giorno basta: al primo giro dopo le 5:00 UTC)
  if (new Date().getUTCHours() === 5 && new Date().getUTCMinutes() < 10) {
    try { await leggiNumeri((canali || []) as Canale[], segreti || []) } catch { /* i numeri non fermano le pubblicazioni */ }
    // LinkedIn: l'accesso dura 60 giorni; 10 giorni prima si rinnova da solo con il refresh token (collegamento guidato)
    for (const li of (canali || []).filter(x => x.canale === 'linkedin') as Canale[]) {
      const sli = segreti?.find(x => x.canale === 'linkedin' && x.pubblico === li.pubblico && x.profilo === li.profilo)
      if (!sli?.refresh_token || !li.token_scade_il || new Date(li.token_scade_il).getTime() - Date.now() >= 10 * 864e5) continue
      try {
        const d = await json(await fetch('https://www.linkedin.com/oauth/v2/accessToken', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: sli.refresh_token, client_id: Deno.env.get('LINKEDIN_CLIENT_ID') || '', client_secret: Deno.env.get('LINKEDIN_CLIENT_SECRET') || '' }) }))
        await db.from('mkt_canali_social_segreti').update({ access_token: d.access_token, refresh_token: d.refresh_token || sli.refresh_token, aggiornato_il: new Date().toISOString() }).eq('canale', 'linkedin').eq('pubblico', li.pubblico).eq('profilo', li.profilo)
        await db.from('mkt_canali_social').update({ token_scade_il: new Date(Date.now() + Number(d.expires_in || 5184000) * 1000).toISOString(), ultimo_errore: null }).eq('canale', 'linkedin').eq('pubblico', li.pubblico).eq('profilo', li.profilo)
      } catch (e) { await db.from('mkt_canali_social').update({ ultimo_errore: `Rinnovo LinkedIn: ${(e as Error).message}`.slice(0, 300) }).eq('canale', 'linkedin').eq('pubblico', li.pubblico).eq('profilo', li.profilo) }
    }
    for (const c of canali || []) {
      const t = segreti?.find(x => x.canale === c.canale && x.pubblico === c.pubblico && x.profilo === c.profilo)?.access_token
      if (!t) continue
      try {
        let n: number | null = null
        if (c.canale === 'facebook') n = (await json(await fetch(`${GRAPH}/${c.account_id}?fields=followers_count&access_token=${t}`))).followers_count
        if (c.canale === 'instagram') n = (await json(await fetch(`${GRAPH}/${c.account_id}?fields=followers_count&access_token=${t}`))).followers_count
        if (c.canale === 'tiktok') n = (await json(await fetch('https://open.tiktokapis.com/v2/user/info/?fields=follower_count', { headers: { Authorization: `Bearer ${t}` } }))).data?.user?.follower_count
        if (n != null) await db.from('mkt_canali_social').update({ follower: n }).eq('canale', c.canale).eq('pubblico', c.pubblico).eq('profilo', c.profilo)
      } catch { /* i numeri non sono essenziali */ }
    }
  }

  return new Response(JSON.stringify({ pubblicati: risultati.filter(r => r.ok).length, risultati }), { headers: { 'Content-Type': 'application/json' } })
})
