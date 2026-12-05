// Nocanty — dati di Google per il Marketing (Search Console + Google Analytics 4)
//   POST { giorni: 7 | 28 | 90, confronto? }  → ricerche, clic, posizione su Google + visite del sito (+ totali del periodo prima)
//   Anche dal riepilogo del lunedì (funzione invia-email, intestazione x-chiave-cron)
// Solo staff con permesso Marketing, o il giro automatico con la chiave x-chiave-cron (il controllo lo fa la funzione).
// Deploy: supabase functions deploy mkt-google-dati --no-verify-jwt   (il giro del database la chiama senza token utente)
// Segreti (Supabase → Edge Functions → Secrets):
//   GOOGLE_SERVICE_ACCOUNT  il file JSON dell'account di servizio Google, incollato intero
//   GSC_SITE                sc-domain:nocanty.com
//   GA4_PROPERTY_ID         il numero della proprietà GA4 (es. 412345678)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const risposta = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// ── Accesso a Google con l'account di servizio (JWT firmato RS256) ──
const b64url = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b)
  let s = ''; bytes.forEach(x => s += String.fromCharCode(x))
  return btoa(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}
let cacheToken: { token: string; scade: number } | null = null
async function tokenGoogle(): Promise<string> {
  if (cacheToken && cacheToken.scade > Date.now() + 60_000) return cacheToken.token
  const sa = JSON.parse(Deno.env.get('GOOGLE_SERVICE_ACCOUNT') || '{}')
  if (!sa.client_email || !sa.private_key) throw new Error('Manca il segreto GOOGLE_SERVICE_ACCOUNT')
  const ora = Math.floor(Date.now() / 1000)
  const testa = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const corpo = b64url(JSON.stringify({
    iss: sa.client_email, aud: 'https://oauth2.googleapis.com/token', iat: ora, exp: ora + 3600,
    scope: 'https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/analytics.readonly',
  }))
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0))
  const chiave = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', chiave, new TextEncoder().encode(`${testa}.${corpo}`))
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${testa}.${corpo}.${b64url(firma)}` }),
  })
  const j = await r.json()
  if (!j.access_token) throw new Error('Google non ha dato l\'accesso: ' + (j.error_description || j.error || r.status))
  cacheToken = { token: j.access_token, scade: Date.now() + (j.expires_in || 3600) * 1000 }
  return j.access_token
}

const giorno = (d: Date) => d.toISOString().slice(0, 10)

// ── Search Console ──
async function searchConsole(token: string, da: string, a: string) {
  const sito = Deno.env.get('GSC_SITE') || 'sc-domain:nocanty.com'
  const chiedi = async (dimensioni: string[], righe = 25) => {
    const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(sito)}/searchAnalytics/query`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ startDate: da, endDate: a, dimensions: dimensioni, rowLimit: righe, dataState: 'all' }),
    })
    const j = await r.json()
    if (!r.ok) throw new Error('Search Console: ' + (j.error?.message || r.status))
    return (j.rows || []).map((x: any) => ({ chiave: x.keys || [], clic: x.clicks, impressioni: x.impressions, ctr: x.ctr, posizione: x.position }))
  }
  const [totale, perGiorno, ricerche, pagine, paesi, dispositivi] = await Promise.all([
    chiedi([], 1), chiedi(['date'], 500), chiedi(['query'], 50), chiedi(['page'], 50), chiedi(['country'], 15), chiedi(['device'], 5),
  ])
  return { totale: totale[0] || { clic: 0, impressioni: 0, ctr: 0, posizione: 0 }, perGiorno, ricerche, pagine, paesi, dispositivi }
}

// ── Google Analytics 4 ──
async function analytics(token: string, da: string, a: string) {
  const prop = Deno.env.get('GA4_PROPERTY_ID')
  if (!prop) return null
  const chiedi = async (dimensioni: string[], metriche: string[], righe = 25) => {
    const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:runReport`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateRanges: [{ startDate: da, endDate: a }],
        dimensions: dimensioni.map(name => ({ name })), metrics: metriche.map(name => ({ name })),
        limit: righe, orderBys: dimensioni[0] === 'date' ? [{ dimension: { dimensionName: 'date' } }] : [{ metric: { metricName: metriche[0] }, desc: true }],
      }),
    })
    const j = await r.json()
    if (!r.ok) throw new Error('Google Analytics: ' + (j.error?.message || r.status))
    return (j.rows || []).map((x: any) => ({ chiave: (x.dimensionValues || []).map((v: any) => v.value), valori: (x.metricValues || []).map((v: any) => Number(v.value)) }))
  }
  const m = ['sessions', 'activeUsers', 'screenPageViews', 'engagementRate']
  const [totale, perGiorno, pagine, canali, fonti, paesi, lingue, eventi, cta] = await Promise.all([
    chiedi([], m, 1), chiedi(['date'], ['sessions', 'activeUsers'], 400), chiedi(['pagePath'], ['screenPageViews', 'activeUsers'], 30),
    chiedi(['sessionDefaultChannelGroup'], ['sessions'], 12), chiedi(['sessionSource'], ['sessions'], 15),
    chiedi(['country'], ['sessions'], 15), chiedi(['language'], ['sessions'], 10),
    chiedi(['eventName'], ['eventCount', 'totalUsers'], 100),
    chiedi(['customEvent:cta', 'customEvent:posizione'], ['eventCount'], 30).catch(() => []),
  ])
  // Azioni sul sito: solo gli eventi nostri (pulsanti, iscrizioni, richieste, acquisti)
  // Eventi che il sito segnala ad Analytics (nomi standard di GA4 più cta_click)
  const NOSTRI = ['cta_click', 'generate_lead', 'sign_up', 'purchase']
  const azioni = Object.fromEntries(NOSTRI.map(n => { const r = eventi.find((x: any) => x.chiave[0] === n); return [n, { volte: r?.valori[0] || 0, persone: r?.valori[1] || 0 }] }))
  const t = totale[0]?.valori || [0, 0, 0, 0]
  return { totale: { sessioni: t[0], utenti: t[1], pagine: t[2], coinvolgimento: t[3] }, perGiorno, pagine, canali, fonti, paesi, lingue, azioni, cta }
}

async function totaleGsc(token: string, da: string, a: string) {
  const sito = Deno.env.get('GSC_SITE') || 'sc-domain:nocanty.com'
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(sito)}/searchAnalytics/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ startDate: da, endDate: a, rowLimit: 1, dataState: 'all' }),
  })
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || String(r.status))
  const x = j.rows?.[0]; return { clic: x?.clicks || 0, impressioni: x?.impressions || 0, ctr: x?.ctr || 0, posizione: x?.position || 0 }
}
async function totaleGa(token: string, da: string, a: string) {
  const prop = Deno.env.get('GA4_PROPERTY_ID'); if (!prop) return null
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:runReport`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ dateRanges: [{ startDate: da, endDate: a }], metrics: ['sessions', 'activeUsers', 'screenPageViews'].map(name => ({ name })) }),
  })
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || String(r.status))
  const v = (j.rows?.[0]?.metricValues || []).map((m: any) => Number(m.value)); return { sessioni: v[0] || 0, utenti: v[1] || 0, pagine: v[2] || 0 }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const cron = !!Deno.env.get('CHIAVE_CRON') && req.headers.get('x-chiave-cron') === Deno.env.get('CHIAVE_CRON')
  if (!cron) {
    const { data: { user } } = await db.auth.getUser((req.headers.get('Authorization') || '').replace('Bearer ', ''))
    if (!user) return risposta({ errore: 'Accesso richiesto' }, 401)
    const { data: io } = await db.from('mkt_staff').select('ruolo, permessi').eq('utente_id', user.id).maybeSingle()
    if (!io || !(io.ruolo === 'admin' || (io.permessi || []).includes('marketing'))) return risposta({ errore: 'Non hai il permesso Marketing' }, 403)
  }

  if (!Deno.env.get('GOOGLE_SERVICE_ACCOUNT')) return risposta({ configurato: false })
  try {
    const { giorni = 28, confronto = false } = await req.json().catch(() => ({}))
    const n = [7, 28, 90].includes(Number(giorni)) ? Number(giorni) : 28
    // Search Console ha i dati con 2-3 giorni di ritardo
    const fine = new Date(Date.now() - 2 * 864e5), inizio = new Date(fine.getTime() - (n - 1) * 864e5)
    const token = await tokenGoogle()
    const [gsc, ga] = await Promise.allSettled([
      searchConsole(token, giorno(inizio), giorno(fine)),
      analytics(token, giorno(new Date(Date.now() - (n - 1) * 864e5)), 'today'),
    ])
    // Totali del periodo precedente, per il confronto (riepilogo del lunedì)
    let precedente = null
    if (confronto) {
      const fineP = new Date(inizio.getTime() - 864e5), inizioP = new Date(fineP.getTime() - (n - 1) * 864e5)
      const [g2, a2] = await Promise.allSettled([totaleGsc(token, giorno(inizioP), giorno(fineP)), totaleGa(token, giorno(new Date(Date.now() - (2 * n - 1) * 864e5)), giorno(new Date(Date.now() - n * 864e5)))])
      precedente = { searchConsole: g2.status === 'fulfilled' ? g2.value : null, analytics: a2.status === 'fulfilled' ? a2.value : null }
    }
    return risposta({
      configurato: true, giorni: n, da: giorno(inizio), a: giorno(fine), precedente,
      searchConsole: gsc.status === 'fulfilled' ? gsc.value : { errore: String((gsc as PromiseRejectedResult).reason?.message || gsc) },
      analytics: ga.status === 'fulfilled' ? ga.value : { errore: String((ga as PromiseRejectedResult).reason?.message || ga) },
    })
  } catch (e) {
    return risposta({ configurato: true, errore: String((e as Error).message || e) }, 500)
  }
})
