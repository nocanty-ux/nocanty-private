// SteadyPost — collegamento guidato ai social («Collega con Facebook / LinkedIn / TikTok»).
//   POST { azione: 'inizia', canale }            (dal pannello, con il login) → { url } da aprire
//   GET  ?code=…&state=…                          (ritorno dal social) → salva e rimanda al pannello
//   POST { azione: 'scelte', stato }              (dal pannello) → pagine o organizzazioni tra cui scegliere (senza token)
//   POST { azione: 'scegli', stato, id }          (dal pannello) → collega quella scelta
// Facebook collega insieme la Pagina e l'account Instagram professionale collegato alla Pagina.
// Deploy: supabase functions deploy mkt-social-collega --no-verify-jwt
// Segreti: META_APP_ID, META_APP_SECRET, LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET, TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET, LINKEDIN_VERSION
// Nelle app dei social l'indirizzo di ritorno da registrare è: https://<progetto>.supabase.co/functions/v1/mkt-social-collega
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const db = createClient(URL_SB, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const RITORNO = `${URL_SB}/functions/v1/mkt-social-collega`
const PANNELLO = ('https://private.nocanty.com/dashboard/admin').replace(/\/$/, '') + '/marketing/canali'
const GRAPH = 'https://graph.facebook.com/v21.0'
const LI_VER = Deno.env.get('LINKEDIN_VERSION') || '202610'
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const risposta = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })
const torna = (q: string, pubblico = 'principale') => new Response(null, { status: 302, headers: { Location: `${PANNELLO}?${pubblico === 'secondo' ? 'p=secondo&' : ''}${q}` } })

async function json(r: Response) {
  const t = await r.text(); let d: any = {}
  try { d = t ? JSON.parse(t) : {} } catch { d = { raw: t } }
  if (!r.ok || d.error) throw new Error((d.error?.message || d.error_description || d.error || d.message || t || r.statusText).toString().slice(0, 300))
  return d
}

// Salva il collegamento (stessa forma del collegamento a mano)
// pubblico: «principale», oppure «secondo» per i profili propri del secondo pubblico
// profilo: «tutte» (un profilo per social) oppure il codice della lingua (un profilo per lingua, domanda D9)
let PROFILO = 'tutte'
async function salva(pubblico: string, canale: string, account_id: string, account_nome: string | null, access_token: string, refresh_token: string | null, scade: string | null) {
  const profilo = PROFILO
  const { data: c } = await db.from('mkt_canali_social').select('canale').eq('canale', canale).eq('pubblico', pubblico).eq('profilo', profilo).maybeSingle()
  const campi = { collegato: true, account_id, account_nome, token_scade_il: scade, ultimo_errore: null, aggiornato_il: new Date().toISOString() }
  if (c) await db.from('mkt_canali_social').update(campi).eq('canale', canale).eq('pubblico', pubblico).eq('profilo', profilo)
  else await db.from('mkt_canali_social').insert({ canale, pubblico, profilo, ...(profilo !== 'tutte' ? { lingue: [profilo] } : {}), ...campi })
  await db.from('mkt_canali_social_segreti').upsert({ canale, pubblico, profilo, access_token, refresh_token, aggiornato_il: new Date().toISOString() }, { onConflict: 'canale,pubblico,profilo' })
}
const pubblicoDi = (v: unknown) => (v === 'secondo' ? 'secondo' : 'principale')
const profiloDi = (v: unknown) => (typeof v === 'string' && /^[a-z]{2}$/.test(v) ? v : 'tutte')

// Chi chiama dal pannello deve avere il permesso «Impostazioni e collegamenti»
async function staff(req: Request) {
  const auth = req.headers.get('Authorization') || ''
  const utente = createClient(URL_SB, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data } = await utente.rpc('mkt_ha_permesso', { p_sezione: 'impostazioni' }).then(r => r, () => ({ data: false }))
  if (data === true) return true
  const { data: d2 } = await utente.rpc('mkt_is_admin').then(r => r, () => ({ data: false }))
  return d2 === true
}

function urlAccesso(canale: string, stato: string) {
  const q = (o: Record<string, string>) => new URLSearchParams(o).toString()
  if (canale === 'facebook' || canale === 'instagram') {
    const id = Deno.env.get('META_APP_ID'); if (!id) throw new Error('Manca il segreto META_APP_ID')
    return `https://www.facebook.com/v21.0/dialog/oauth?${q({ client_id: id, redirect_uri: RITORNO, state: stato, response_type: 'code',
      scope: 'pages_show_list,pages_manage_posts,pages_read_engagement,read_insights,instagram_basic,instagram_content_publish,instagram_manage_insights,business_management' })}`
  }
  if (canale === 'linkedin') {
    const id = Deno.env.get('LINKEDIN_CLIENT_ID'); if (!id) throw new Error('Manca il segreto LINKEDIN_CLIENT_ID')
    return `https://www.linkedin.com/oauth/v2/authorization?${q({ response_type: 'code', client_id: id, redirect_uri: RITORNO, state: stato,
      scope: 'w_organization_social r_organization_social rw_organization_admin' })}`
  }
  if (canale === 'tiktok') {
    const id = Deno.env.get('TIKTOK_CLIENT_KEY'); if (!id) throw new Error('Manca il segreto TIKTOK_CLIENT_KEY')
    return `https://www.tiktok.com/v2/auth/authorize/?${q({ client_key: id, response_type: 'code', redirect_uri: RITORNO, state: stato,
      scope: 'user.info.basic,video.publish,video.list' })}`
  }
  throw new Error('Social sconosciuto')
}

// Ritorno dal social: scambia il codice con i token e prepara le scelte
async function ritorno(canale: string, code: string, pubblico: string): Promise<{ scelte?: any[]; fatto?: string }> {
  if (canale === 'facebook' || canale === 'instagram') {
    const id = Deno.env.get('META_APP_ID')!, segreto = Deno.env.get('META_APP_SECRET')!
    const breve = await json(await fetch(`${GRAPH}/oauth/access_token?client_id=${id}&client_secret=${segreto}&redirect_uri=${encodeURIComponent(RITORNO)}&code=${code}`))
    // Token lungo dell'utente: i token delle Pagine che ne derivano non scadono
    const lungo = await json(await fetch(`${GRAPH}/oauth/access_token?grant_type=fb_exchange_token&client_id=${id}&client_secret=${segreto}&fb_exchange_token=${breve.access_token}`))
    const pagine = await json(await fetch(`${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&limit=100&access_token=${lungo.access_token}`))
    const scelte = (pagine.data || []).map((p: any) => ({ id: p.id, nome: p.name, token: p.access_token, ig: p.instagram_business_account || null }))
    if (!scelte.length) throw new Error('Nessuna Pagina Facebook gestita da questo account')
    return { scelte }
  }
  if (canale === 'linkedin') {
    const d = await json(await fetch('https://www.linkedin.com/oauth/v2/accessToken', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: RITORNO, client_id: Deno.env.get('LINKEDIN_CLIENT_ID')!, client_secret: Deno.env.get('LINKEDIN_CLIENT_SECRET')! }) }))
    const intest = { Authorization: `Bearer ${d.access_token}`, 'LinkedIn-Version': LI_VER, 'X-Restli-Protocol-Version': '2.0.0' }
    const acl = await json(await fetch('https://api.linkedin.com/rest/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED', { headers: intest }))
    const scelte = []
    for (const e of acl.elements || []) {
      const orgId = String(e.organization || '').split(':').pop()
      let nome = orgId
      try { nome = (await json(await fetch(`https://api.linkedin.com/rest/organizations/${orgId}`, { headers: intest }))).localizedName || orgId } catch { /* nome facoltativo */ }
      scelte.push({ id: orgId, nome, token: d.access_token, refresh: d.refresh_token || null,
        scade: new Date(Date.now() + Number(d.expires_in || 5184000) * 1000).toISOString() })
    }
    if (!scelte.length) throw new Error('Questo account non amministra nessuna pagina aziendale LinkedIn')
    return { scelte }
  }
  // TikTok: un solo account, si collega subito
  const d = await json(await fetch('https://open.tiktokapis.com/v2/oauth/token/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_key: Deno.env.get('TIKTOK_CLIENT_KEY')!, client_secret: Deno.env.get('TIKTOK_CLIENT_SECRET')!, code, grant_type: 'authorization_code', redirect_uri: RITORNO }) }))
  let nome: string | null = null
  try { nome = (await json(await fetch('https://open.tiktokapis.com/v2/user/info/?fields=display_name', { headers: { Authorization: `Bearer ${d.access_token}` } }))).data?.user?.display_name || null } catch { /* facoltativo */ }
  await salva(pubblico, 'tiktok', d.open_id, nome, d.access_token, d.refresh_token || null, new Date(Date.now() + Number(d.expires_in || 86400) * 1000).toISOString()) // la scadenza dell'accesso: si rinnova da solo con il refresh
  return { fatto: 'tiktok' }
}

// Collega la scelta (pagina Facebook + Instagram collegato, oppure organizzazione LinkedIn)
async function collegaScelta(canale: string, s: any, pubblico: string) {
  if (canale === 'facebook' || canale === 'instagram') {
    await salva(pubblico, 'facebook', s.id, s.nome, s.token, null, null)
    if (s.ig?.id) await salva(pubblico, 'instagram', s.ig.id, s.ig.username ? `@${s.ig.username}` : s.nome, s.token, null, null)
    return s.ig?.id ? 'facebook,instagram' : 'facebook'
  }
  await salva(pubblico, 'linkedin', s.id, s.nome, s.token, s.refresh, s.scade)
  return 'linkedin'
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const url = new URL(req.url)

  // Ritorno dal social
  if (req.method === 'GET') {
    const stato = url.searchParams.get('state') || '', code = url.searchParams.get('code')
    const { data: acc } = await db.from('mkt_social_accessi').select('*').eq('stato', stato).maybeSingle()
    if (!acc || Date.now() - new Date(acc.creato_il).getTime() > 30 * 6e4) return torna('errore=' + encodeURIComponent('Accesso scaduto: premi di nuovo Collega'))
    if (!code) return torna('errore=' + encodeURIComponent(url.searchParams.get('error_description') || 'Accesso annullato'))
    try {
      const pub = pubblicoDi(acc.pubblico)
      PROFILO = profiloDi(acc.profilo)
      const r = await ritorno(acc.canale, code, pub)
      if (r.fatto) { await db.from('mkt_social_accessi').delete().eq('stato', stato); return torna('collegato=' + r.fatto, pub) }
      if (r.scelte!.length === 1) {
        const fatto = await collegaScelta(acc.canale, r.scelte![0], pub)
        await db.from('mkt_social_accessi').delete().eq('stato', stato)
        return torna('collegato=' + fatto, pub)
      }
      await db.from('mkt_social_accessi').update({ scelte: r.scelte }).eq('stato', stato)
      return torna('scegli=' + stato, pub)
    } catch (e) {
      return torna('errore=' + encodeURIComponent(`${acc.canale}: ${(e as Error).message}`), pubblicoDi(acc.pubblico))
    }
  }

  // Dal pannello
  if (!(await staff(req))) return risposta({ errore: 'Non autorizzato' }, 401)
  const b = await req.json().catch(() => ({}))
  try {
    if (b.azione === 'inizia') {
      const stato = crypto.randomUUID().replace(/-/g, '')
      await db.from('mkt_social_accessi').delete().lt('creato_il', new Date(Date.now() - 864e5).toISOString())
      await db.from('mkt_social_accessi').insert({ stato, canale: String(b.canale), pubblico: pubblicoDi(b.pubblico), profilo: profiloDi(b.profilo) })
      return risposta({ url: urlAccesso(String(b.canale), stato) })
    }
    const { data: acc } = await db.from('mkt_social_accessi').select('*').eq('stato', String(b.stato || '')).maybeSingle()
    if (!acc?.scelte) return risposta({ errore: 'Accesso scaduto: premi di nuovo Collega' }, 400)
    if (b.azione === 'scelte') return risposta({ canale: acc.canale, scelte: acc.scelte.map((s: any) => ({ id: s.id, nome: s.nome, instagram: s.ig?.username || null })) })
    if (b.azione === 'scegli') {
      const s = acc.scelte.find((x: any) => String(x.id) === String(b.id))
      if (!s) return risposta({ errore: 'Scelta non trovata' }, 400)
      PROFILO = profiloDi(acc.profilo)
      const fatto = await collegaScelta(acc.canale, s, pubblicoDi(acc.pubblico))
      await db.from('mkt_social_accessi').delete().eq('stato', acc.stato)
      return risposta({ ok: true, collegato: fatto })
    }
    return risposta({ errore: 'Azione sconosciuta' }, 400)
  } catch (e) { return risposta({ errore: (e as Error).message }, 400) }
})
