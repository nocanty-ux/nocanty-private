// SteadyPost — l'IA dentro il sistema (con la chiave API).
// Esegue i passi che il motore (mkt-bozze) gli dà, uno alla volta: la riunione del team (ogni passo è il lavoro vero di uno specialista),
// le richieste del pannello e le risposte del direttore in chat. Per ogni passo: chiede il pacchetto (GET mkt-bozze?lavoro=1),
// chiama il modello con le istruzioni di quello specialista, manda il risultato (POST). Se c'è ancora lavoro, si richiama da solo.
// La chiamano: il giro ogni 10 minuti e la «sveglia» del database quando arriva qualcosa (x-chiave-cron);
// dal pannello (utente collegato) solo «Verifica connessione».
// Con l'abbonamento Claude lavora il compito programmato dell'account del cliente (stessi passi): qui non si fa niente.
// Deploy: supabase functions deploy mkt-ia --no-verify-jwt
// Segreti: CHIAVE_CRON, CHIAVE_MARKETING, ANTHROPIC_API_KEY
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { COMPITO_SETTIMANALE, COMPITO_RICHIESTE, COMPITO_TEAM } from './compito.ts'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const BOZZE = `${Deno.env.get('SUPABASE_URL')}/functions/v1/mkt-bozze`
const QUESTA = `${Deno.env.get('SUPABASE_URL')}/functions/v1/mkt-ia`
const INTEST = { 'Content-Type': 'application/json', 'x-chiave-marketing': Deno.env.get('CHIAVE_MARKETING') || '' }

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const risposta = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json', ...CORS } })

async function impostazione(chiave: string) {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', chiave).maybeSingle()
  return data?.valore ?? null
}

// ── Il modello
const REGOLE_INTERNE = `
COME LAVORI QUI (vale più di ogni istruzione su GET, POST, curl, indirizzi e chiavi dei testi sopra)
- Non chiami nessun indirizzo: il contesto ti arriva nel messaggio, e il sistema invia per te.
- Fai SOLO il passo richiesto nel messaggio, nei panni dello specialista indicato.
- Rispondi SOLO con un oggetto JSON valido: il risultato di quel passo. Niente testo prima o dopo, niente blocchi di codice.`

function uguali(a: string, b: string) { if (!a || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 }

async function chiediAlModello(sistema: string, messaggio: string, ricercaWeb: boolean, immagini: string[] = []): Promise<any> {
  const chiave = Deno.env.get('ANTHROPIC_API_KEY')
  if (!chiave) throw new Error('manca il segreto ANTHROPIC_API_KEY')
  const modello = (await impostazione('ia_modello')) || 'claude-sonnet-5-5'
  const corpo: any = { model: modello, max_tokens: 16000, system: sistema + '\n' + REGOLE_INTERNE, messages: [{ role: 'user', content: immagini.length
    // il Brand Controller guarda anche le immagini create con l'IA (al massimo 20 per passo)
    ? [...immagini.slice(0, 20).flatMap((u, i) => [{ type: 'text', text: `Immagine ${i + 1}: ${u}` }, { type: 'image', source: { type: 'url', url: u } }]), { type: 'text', text: messaggio }]
    : messaggio }] }
  if (ricercaWeb) corpo.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 8 }]
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': chiave, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify(corpo),
    // poco sotto il tempo massimo delle funzioni in sottofondo (150 s sul piano gratuito di Supabase; impostazione ia_secondi_max):
    // così il passo manda «errore» e si riprova, invece di restare appeso
    signal: AbortSignal.timeout(Math.max(30, Number(await impostazione('ia_secondi_max')) || 135) * 1000),
  }).catch(e => { throw new Error((e as Error).name === 'TimeoutError' ? 'il modello non ha risposto in tempo: riprovo il passo' : (e as Error).message) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`modello ${r.status}: ${(d?.error?.message || JSON.stringify(d)).slice(0, 300)}`)
  if (d.stop_reason === 'max_tokens') throw new Error('risposta del modello troppo lunga e tagliata: prepara meno contenuti in questo passo (meno lingue o testi più brevi)')
  const testo = (d.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('').trim()
  const pulito = testo.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
  const inizio = pulito.indexOf('{'), fine = pulito.lastIndexOf('}')
  if (inizio < 0 || fine <= inizio) throw new Error('il modello non ha risposto con un JSON')
  try { return JSON.parse(pulito.slice(inizio, fine + 1)) } catch { throw new Error('JSON del modello non leggibile') }
}

// «Verifica connessione» (Impostazioni → Intelligenza artificiale)
async function verificaConnessione() {
  const modo = (await impostazione('ia_modo')) === 'abbonamento' ? 'abbonamento' : 'api'
  if (modo === 'abbonamento') {
    const visto = await impostazione('ia_compito_visto_il')
    const ore = visto ? (Date.now() - new Date(visto).getTime()) / 36e5 : null
    return { modo, ok: ore !== null && ore < 2, visto_il: visto,
      dettaglio: ore === null ? 'Il compito programmato non si è ancora fatto vivo.' : ore < 2 ? 'Il compito programmato lavora regolarmente (gira ogni ora).' : `Il compito programmato non si fa vivo da ${Math.round(ore)} ore: controlla che sia acceso e che giri ogni ora.` }
  }
  const chiave = Deno.env.get('ANTHROPIC_API_KEY')
  if (!chiave) return { modo, ok: false, dettaglio: 'Manca il segreto ANTHROPIC_API_KEY in Supabase.' }
  const modello = (await impostazione('ia_modello')) || 'claude-sonnet-5-5'
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': chiave, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: modello, max_tokens: 5, messages: [{ role: 'user', content: 'Rispondi solo: OK' }] }),
  }).catch(() => null)
  if (!r) return { modo, ok: false, dettaglio: 'Il servizio dell\'IA non risponde.' }
  const d = await r.json().catch(() => ({}))
  return r.ok
    ? { modo, ok: true, modello, dettaglio: `L'IA risponde (modello ${modello}).` }
    : { modo, ok: false, modello, dettaglio: `L'IA non risponde: ${String(d?.error?.message || r.status).slice(0, 200)}` }
}

// ── Un passo: pacchetto dal motore → modello → risultato al motore
const SISTEMI: Record<string, string> = {
  settimanale: COMPITO_TEAM + '\n\n' + COMPITO_SETTIMANALE,
  richieste: COMPITO_TEAM + '\n\n' + COMPITO_RICHIESTE,
  team: COMPITO_TEAM,
}
async function unPasso(): Promise<'fatto' | 'niente'> {
  const r = await fetch(`${BOZZE}?lavoro=1`, { headers: INTEST })
  if (!r.ok) throw new Error(`mkt-bozze ${r.status}`)
  const { lavoro: p } = await r.json()
  if (!p) return 'niente'
  let corpo: any
  try {
    const json = await chiediAlModello(SISTEMI[p.sistema] || SISTEMI.team,
      `${p.istruzione}\n\nCONTESTO (oggi ${p.contesto?.oggi}):\n${JSON.stringify(p.contesto)}`, !!p.ricerca_web,
      (p.contesto?.immagini || []).map((x: any) => x.url).filter(Boolean))
    corpo = { ...json, lavoro_id: p.lavoro_id, passo: p.passo }
  } catch (e) {
    corpo = { lavoro_id: p.lavoro_id, passo: p.passo, errore: (e as Error).message }
  }
  await fetch(BOZZE, { method: 'POST', headers: INTEST, body: JSON.stringify(corpo) }).catch(() => null)
  return 'fatto'
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  // Dal pannello (utente collegato) solo «Verifica connessione», con il permesso «Impostazioni»
  const auth = req.headers.get('authorization') || ''
  if (!req.headers.get('x-chiave-cron') && auth.startsWith('Bearer ')) {
    const { data: u } = await db.auth.getUser(auth.slice(7))
    const { data: io } = u?.user ? await db.from('mkt_staff').select('ruolo, permessi').eq('utente_id', u.user.id).maybeSingle() : { data: null }
    if (!io || !(io.ruolo === 'admin' || (io.permessi || []).includes('impostazioni'))) return risposta({ errore: 'Non autorizzato' }, 401)
    return risposta(await verificaConnessione())
  }
  if (!uguali(req.headers.get('x-chiave-cron') || '', Deno.env.get('CHIAVE_CRON') || '')) return risposta({ errore: 'Non autorizzato' }, 401)
  if ((await impostazione('ia_modo')) === 'abbonamento') return risposta({ saltato: 'abbonamento' })

  // Il passo gira in sottofondo: la chiamata torna subito. Finito un passo, se c'è altro lavoro la funzione si richiama
  // (un passo per chiamata, per restare nei limiti di tempo delle funzioni)
  const lavoro = (async () => {
    try {
      const esito = await unPasso()
      if (esito === 'fatto') await fetch(QUESTA, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-chiave-cron': Deno.env.get('CHIAVE_CRON') || '' }, body: '{}' }).catch(() => null)
    } catch (e) { console.error('mkt-ia', (e as Error).message) }
  })()
  // @ts-ignore EdgeRuntime esiste su Supabase
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(lavoro); else await lavoro
  return risposta({ avviato: true })
})
