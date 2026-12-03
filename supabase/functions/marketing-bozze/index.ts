// Nocanty — porta d'ingresso delle bozze scritte da Claude (compito settimanale).
//   GET  → contesto: linee editoriali, articoli già usciti, canali e lingue attive, parole vietate
//          + marketing automatico IA: interruttore, obiettivi, limiti, risultati delle ultime settimane, piani precedenti
//   POST → { piano: {...}, piano_pro: {...}, articoli: [...], post: [...], newsletter: {...}, post_gruppi: [...], newsletter_pro: {...}, campagne_testi: [...] }
//          articoli e post hanno pubblico: clienti | professionisti; tra i due pubblici almeno 2 ore, i professionisti al massimo la metà dei post: tutto entra come «da approvare»
//          ogni post: stile (foto|olga|carosello|citazione), tono, foto_cerca, titolo_immagine, testo_immagine, slide, pubblico → l'immagine la crea il sistema (/api/slide)
//          post_gruppi = presentazione degli articoli nei gruppi e community approvati (Telegram collegati: escono da soli; gli altri a mano)
//   GET ?richieste=1 → richieste del pannello in coda (le segna «in corso»); POST con richiesta_id le chiude
//   POST → { gruppi_proposti: [{ piattaforma, nome, link, lingua, luogo?, iscritti?, privacy?, note? }] }: gruppi trovati dall'IA,
//          entrano come «proposto» in Gruppi e community (Antonio accetta o scarta). Si può mandare da solo, anche senza contenuti.
// Deploy: supabase functions deploy marketing-bozze --no-verify-jwt
// Segreto: CHIAVE_MARKETING (la stessa scritta nel compito programmato)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ── Unsplash (stesso codice in foto-copertina e marketing-bozze: ogni funzione è un file unico) ──
const KEY = Deno.env.get('UNSPLASH_ACCESS_KEY') || ''
const UTM = 'utm_source=nocanty&utm_medium=referral'

type Foto = { id: string; raw?: string; anteprima: string; url: string; autore: string; autore_url: string; download: string; descrizione: string }

async function cercaFoto(q: string, quante = 12, orientamento = 'landscape'): Promise<Foto[]> {
  if (!KEY) throw new Error('Manca il segreto UNSPLASH_ACCESS_KEY')
  const r = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=${quante}&orientation=${orientamento}&content_filter=high`, {
    headers: { Authorization: `Client-ID ${KEY}`, 'Accept-Version': 'v1' },
  })
  if (!r.ok) throw new Error(`Unsplash: ${r.status}`)
  const j = await r.json()
  return (j.results || []).map((f: any) => ({
    id: f.id,
    anteprima: f.urls.small,
    url: `${f.urls.raw}&w=1600&h=1000&fit=crop&q=80&auto=format`,
    raw: f.urls.raw,
    autore: f.user.name,
    autore_url: `${f.user.links.html}?${UTM}`,
    download: f.links.download_location,
    descrizione: f.alt_description || '',
  }))
}

// Unsplash chiede di "segnalare il download" quando una foto viene usata
async function segnalaUso(download: string) {
  if (!KEY || !download) return
  await fetch(download, { headers: { Authorization: `Client-ID ${KEY}` } }).catch(() => {})
}

// La foto deve andare d'accordo con il tono del testo: sui temi seri niente persone che ridono, feste, matrimoni, brindisi
const ALLEGRE = /smil|laugh|happy|happi|joy|cheer|celebrat|party|fun\b|excit|wedding|bride|groom|toast|champagne|dancing|kiss|honeymoon|vacation|beach/i
async function fotoAdatta(cerca: string, tono: string, orientamento: string): Promise<Foto | null> {
  const lista = await cercaFoto(cerca, 15, orientamento)
  const ok = tono === 'positivo' ? lista : lista.filter(f => !ALLEGRE.test(f.descrizione || ''))
  return ok[0] || null
}
const DIM: Record<string, [number, number]> = { '9x16': [1080, 1920], '4x5': [1080, 1350], '1x1': [1080, 1080], '191x100': [1200, 628] }
const ORIENT: Record<string, string> = { '9x16': 'portrait', '4x5': 'portrait', '1x1': 'squarish', '191x100': 'landscape' }
function slide(param: Record<string, string | number | undefined>) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(param)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  return `/api/slide?${q.toString()}`
}

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
// Lingue attive: Impostazioni marketing → Lingue (impostazioni_sito.lingue_attive); la prima è la principale
let LINGUE = ['it', 'en']
async function caricaLingue() {
  const { data } = await db.from('impostazioni_sito').select('valore').eq('chiave', 'lingue_attive').maybeSingle()
  try { const l = JSON.parse(data?.valore || 'null'); if (Array.isArray(l) && l.length) LINGUE = l } catch { /* resta il predefinito */ }
}
const CANALI = ['facebook', 'instagram', 'tiktok', 'linkedin']
const LIMITI: Record<string, number> = { facebook: 2000, instagram: 2200, tiktok: 2200, linkedin: 3000 }
const SITO = 'https://www.nocanty.com'
// Link all'articolo nella lingua del gruppo (se il sito non ha quella lingua: italiano, la lingua del Paese in cui vivono)
const linkGruppo = (lingua: string, slug: string, codice: string, piattaforma: string) =>
  `${SITO}${lingua === 'it' ? '' : '/' + lingua}/blog/${slug}?utm_source=${piattaforma}&utm_medium=gruppo&utm_campaign=gruppo-${codice}`

const risposta = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d, null, 1), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } })

// Marketing automatico IA: interruttore, obiettivi, limiti (Admin → Marketing → Marketing automatico IA)
async function impostazioniIa(chiave = 'marketing_ia') {
  const { data } = await db.from('impostazioni_sito').select('valore').eq('chiave', chiave).maybeSingle()
  try { return { attivo: false, ...JSON.parse(data?.valore || '{}') } } catch { return { attivo: false } }
}

// Visite alle pagine del blog (tutte le lingue) e iscrizioni partite da lì, per ogni articolo delle ultime 8 settimane
async function risultatiContenuti() {
  const da = new Date(Date.now() - 56 * 864e5)
  const [{ data: articoli }, { data: post }, { data: visite }, { data: iscr }] = await Promise.all([
    db.from('articoli_blog').select('id, titolo, slug, lingua, gruppo_id, categoria, pubblicato_il, piano_id')
      .eq('stato', 'pubblicato').gte('pubblicato_il', da.toISOString()),
    db.from('post_social').select('canale, lingua, pubblicato_il, articolo_id, piano_id, testo')
      .eq('stato', 'pubblicato').gte('pubblicato_il', da.toISOString()),
    db.from('visite_pagine').select('giorno, pagina, fonte, visite').gte('giorno', da.toISOString().slice(0, 10)),
    db.from('iscrizioni_origine').select('fonte, pagina, campagna, created_at').eq('tipo', 'cliente').gte('created_at', da.toISOString()),
  ])
  const senzaLingua = (p: string) => (p || '').replace(/^\/(en|fr|ru)(?=\/|$)/, '') || '/'
  const visitePer: Record<string, number> = {}, fontiPer: Record<string, number> = {}
  for (const v of visite || []) {
    visitePer[senzaLingua(v.pagina)] = (visitePer[senzaLingua(v.pagina)] || 0) + v.visite
    fontiPer[v.fonte] = (fontiPer[v.fonte] || 0) + v.visite
  }
  const iscrPer: Record<string, number> = {}, iscrFonte: Record<string, number> = {}
  for (const i of iscr || []) {
    const p = senzaLingua(i.pagina || '/'); iscrPer[p] = (iscrPer[p] || 0) + 1
    iscrFonte[i.fonte] = (iscrFonte[i.fonte] || 0) + 1
  }
  const slugGruppo: Record<string, string[]> = {}
  for (const a of articoli || []) (slugGruppo[a.gruppo_id || a.id] ||= []).push(a.slug)
  const perArticolo = (articoli || []).filter(a => (a.lingua || 'it') === 'it').map(a => {
    const slugs = slugGruppo[a.gruppo_id || a.id] || [a.slug]
    return {
      titolo: a.titolo, slug: a.slug, categoria: a.categoria, uscito: a.pubblicato_il, dal_piano_ia: !!a.piano_id,
      visite: slugs.reduce((n, s) => n + (visitePer[`/blog/${s}`] || 0), 0),
      iscrizioni_partite_da_qui: slugs.reduce((n, s) => n + (iscrPer[`/blog/${s}`] || 0), 0),
      post_usciti: (post || []).filter(p => p.articolo_id === a.id).map(p => `${p.canale}/${p.lingua}`),
    }
  })
  const top = (o: Record<string, number>, n: number) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => ({ chi: k, quante: v }))
  return {
    periodo: 'ultime 8 settimane',
    articoli: perArticolo,
    post_usciti_per_canale: (post || []).reduce((o: Record<string, number>, p) => ({ ...o, [p.canale]: (o[p.canale] || 0) + 1 }), {}),
    visite_per_fonte: fontiPer,
    pagine_piu_visitate: top(visitePer, 15),
    iscrizioni_per_fonte: iscrFonte,
    iscrizioni_per_pagina_di_ingresso: top(iscrPer, 10),
  }
}

// Google (Search Console e Analytics), dalla funzione google-dati con la chiave dei compiti programmati
async function datiGoogle() {
  const chiave = Deno.env.get('CHIAVE_CRON')
  if (!chiave) return null
  try {
    const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/google-dati`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-chiave-cron': chiave, Authorization: `Bearer ${Deno.env.get('SUPABASE_ANON_KEY') || ''}` },
      body: JSON.stringify({ giorni: 28, confronto: true }),
    })
    return r.ok ? await r.json() : null
  } catch { return null }
}

// Formati dei post (Impostazioni marketing → Formati dei post) e foto di Antonio (cartella «olga» del kit): come devono essere fatte le immagini
async function formatiPost(chiave = 'formati_post'): Promise<Record<string, any>> {
  const { data } = await db.from('impostazioni_sito').select('valore').eq('chiave', chiave).maybeSingle()
  try { return JSON.parse(data?.valore || '{}') } catch { return {} }
}
async function fotoOlga(): Promise<string[]> {
  const { data } = await db.storage.from('risorse').list('olga', { limit: 100 })
  return (data || []).filter((f: any) => f.name && !f.name.startsWith('.')).map((f: any) => db.storage.from('risorse').getPublicUrl(`olga/${f.name}`).data.publicUrl)
}
async function contestoGrafica() {
  return {
    formati_post: await formatiPost(),
    formati_post_pro: await formatiPost('formati_post_pro'),
    foto_olga: (await fotoOlga()).length,
    // Come scrivere ogni post: il sistema crea da solo l'immagine con il modello grafico indicato
    come_fare_i_post: {
      stile: "uno di: foto (foto simbolica vera + una frase in italiano sopra: è lo stile preferito di Antonio), olga (foto di Antonio + una sua frase: solo se foto_olga > 0), carosello (5-7 slide di consigli), citazione (frase su sfondo scuro). Rispetta le percentuali di formati_post[canale].stili nella settimana, canale per canale",
      tono: "serio | neutro | positivo: il tono del testo. Sui temi delicati (fallimenti, debiti, paura di rischiare) è serio: niente persone che ridono",
      foto_cerca: "OBBLIGATORIO per foto e carosello: 3-8 parole IN INGLESE per una foto simbolica coerente con il testo (es. mercato: 'busy market street from above'; micronicchia: 'single red apple among green apples'; metodo: 'chess pieces on board close up'; decisione: 'crossroads path in forest'). Niente stereotipi da guru: auto di lusso, soldi in mano, yacht",
      titolo_immagine: "il testo grande sull'immagine (max 90 caratteri; per olga e citazione è la frase)",
      testo_immagine: "facoltativo, una riga sotto il titolo (max 140 caratteri)",
      slide: "solo per carosello: 4-6 oggetti { titolo, testo } (la prima slide di copertina la fa il sistema con foto e titolo_immagine)",
      pubblico: "clienti = Imprenditori (chi ha un'idea o un'attività e vuole capire se regge) oppure professionisti = Academy (chi vuole entrare nel percorso formativo Nocanty). Per l'Academy usa formati_post_pro, linee_editoriali_pro e il link /academy",
      testo: "rispetta formati_post[canale] (Imprenditori) o formati_post_pro[canale] (Academy): max_caratteri, hashtag_n, hashtag_fissi in fondo, invito finale, emoji",
      immagine: "non mandare immagine_url né immagini: le crea il sistema",
    },
    // Articoli: «foto» = parole in inglese della scena per la copertina, «tono» = serio | neutro | positivo (come per i post)
    come_fare_le_copertine: "ogni articolo italiano: foto (3-8 parole in inglese per una foto simbolica coerente con il tema) e tono",
  }
}

// Marketing Academy (pubblico «professionisti» nel codice del kit): newsletter ogni 2 settimane, testi delle campagne a pagamento
async function contestoProfessionisti() {
  const ogni = Number((await db.from('impostazioni_sito').select('valore').eq('chiave', 'pro_newsletter_ogni_giorni').maybeSingle()).data?.valore || 14)
  const { data: ultima } = await db.from('campagne_email').select('programmata_il').eq('destinatari', 'contatti_pro').neq('stato', 'scartata').order('programmata_il', { ascending: false }).limit(1).maybeSingle()
  const prossima = ultima?.programmata_il ? new Date(new Date(ultima.programmata_il).getTime() + ogni * 864e5) : new Date()
  const { count: contatti } = await db.from('contatti_pro').select('id', { count: 'exact', head: true }).in('stato', ['nuovo', 'in_serie']).not('consenso_il', 'is', null)
  const { data: campagne } = await db.from('campagne_pubblicita').select('id, nome, piattaforma, pubblico').is('testo_annuncio', null).neq('stato', 'finita')
  return {
    professionisti: {
      newsletter_da_preparare: prossima.getTime() < Date.now() + 7 * 864e5,
      newsletter_ogni_giorni: ogni,
      newsletter_data_minima: prossima.toISOString(),
      contatti_con_consenso: contatti || 0,
      // newsletter_pro: { titolo, oggetto: {it,en}, anteprima, contenuto: {it,en} (HTML), programmata_il } — per chi ha chiesto informazioni sull'Academy:
      // un esercizio pratico sul metodo, novità dell'Academy, invito a scoprirla su /academy. Mai promesse di guadagno
      campagne_da_scrivere: campagne || [],
      // campagne_testi: [{ id, titolo_annuncio (max 70), testo_annuncio (max 200) }] — per la piattaforma e il pubblico indicati, per far conoscere l'Academy
    },
  }
}

async function paroleVietate(): Promise<string[]> {
  const { data } = await db.from('impostazioni_sito').select('valore').eq('chiave', 'parole_vietate').single()
  return (data?.valore || '').split(',').map((s: string) => s.trim().toLowerCase()).filter(Boolean)
}

// Controlli automatici: parole vietate, lunghezze, chiusura con invito all'azione
function controlla(testo: string, vietate: string[], min: number, max: number, cosa: string): string[] {
  const err: string[] = []
  const t = testo.toLowerCase()
  for (const v of vietate) if (t.includes(v)) err.push(`${cosa}: parola vietata «${v}»`)
  const n = testo.replace(/<[^>]+>/g, '').length
  if (n < min) err.push(`${cosa}: troppo corto (${n} caratteri, minimo ${min})`)
  if (n > max) err.push(`${cosa}: troppo lungo (${n} caratteri, massimo ${max})`)
  return err
}

Deno.serve(async req => {
  const chiaveMk = Deno.env.get('CHIAVE_MARKETING')
  if (!chiaveMk || req.headers.get('x-chiave-marketing') !== chiaveMk) return risposta({ errore: 'Non autorizzato' }, 401)
  await caricaLingue()

  // Coda delle richieste dal pannello (pulsante «Crea i post di questa settimana» in Canali social): le controlla il compito orario
  if (req.method === 'GET' && new URL(req.url).searchParams.get('richieste')) {
    // Una richiesta rimasta «in corso» da più di 2 ore torna in coda (il compito si è interrotto)
    await db.from('richieste_ia').update({ stato: 'in_coda' }).eq('stato', 'in_corso').lt('created_at', new Date(Date.now() - 2 * 36e5).toISOString())
    const { data: coda } = await db.from('richieste_ia').select('id, tipo, canale, created_at').eq('stato', 'in_coda').order('created_at')
    if (coda?.length) await db.from('richieste_ia').update({ stato: 'in_corso' }).in('id', coda.map(r => r.id))
    return risposta({ richieste: coda || [] })
  }

  if (req.method === 'GET') {
    const [{ data: imp }, { data: articoli }, { data: canali }, { data: inCoda }] = await Promise.all([
      db.from('impostazioni_sito').select('chiave, valore').in('chiave', ['linee_editoriali', 'linee_editoriali_pro', 'parole_vietate', 'piano_settimana']),
      db.from('articoli_blog').select('titolo, slug, lingua, stato, categoria, pubblicato_il, programmato_il, pubblico')
        .eq('lingua', 'it').neq('stato', 'scartato').order('created_at', { ascending: false }).limit(80),
      db.from('canali_social').select('canale, collegato, lingue'),
      db.from('post_social').select('canale, programmato_il, pubblico').in('stato', ['da_approvare', 'programmato']).gte('programmato_il', new Date().toISOString()),
    ])
    const ia = await impostazioniIa()
    const iaPro = await impostazioniIa('marketing_ia_pro')
    const unaAttiva = ia.attivo || iaPro.attivo
    const [numeri, contenuti, google, { data: piani }] = unaAttiva ? await Promise.all([
      db.rpc('marketing_numeri_settimane', { p_settimane: 8 }).then(r => r.data),
      risultatiContenuti(),
      datiGoogle(),
      db.from('marketing_piani').select('settimana, pubblico, stato, analisi, strategia, voci').order('settimana', { ascending: false }).limit(12),
    ]) : [null, null, null, { data: null }]
    return risposta({
      oggi: new Date().toISOString(),
      // Lingue attive: la prima è la principale (articoli e newsletter in tutte; social nelle lingue del canale)
      lingue: LINGUE,
      // modalita "ia": l'IA decide argomenti, canali, giorni e orari; "calendario": segue piano_settimana deciso da Antonio
      // limiti.post_canale = { facebook, instagram, linkedin, tiktok }: post al giorno su ciascun social (se manca vale post_giorno; 0 = niente post lì)
      modalita: ia.attivo ? 'ia' : 'calendario',
      marketing_ia: ia,
      // Lo stesso per l'Academy (pubblico «professionisti»): interruttore, obiettivi, limiti (anche post_settimana per canale), note
      modalita_pro: iaPro.attivo ? 'ia' : 'calendario',
      marketing_ia_pro: iaPro,
      // Regole tra i due pubblici: mai un post per gli Imprenditori (clienti) e uno per l'Academy (professionisti) a meno di 2 ore (qualsiasi social);
      // se si può, non lo stesso social nello stesso giorno; l'Academy pubblica meno (al massimo la metà dei post degli Imprenditori)
      regola_due_pubblici: { distanza_minima_ore: 2, evita_stesso_social_stesso_giorno: true, professionisti_al_massimo_meta: true },
      // Calendario unico: { blog|newsletter|facebook|instagram|tiktok|linkedin|telegram: { "1".."7": ["HH:MM" (Imprenditori) | "HH:MM|pro" (Academy), ...] } }, 1 = lunedì, ora italiana
      piano_settimana: (() => { try { return JSON.parse(imp?.find(x => x.chiave === 'piano_settimana')?.valore || 'null') } catch { return null } })(),
      risultati: unaAttiva ? { settimane: numeri, contenuti, google } : null,
      piani_precedenti: piani,
      // Gruppi e community approvati (Facebook, Telegram, WhatsApp…): per ogni articolo nuovo un post di presentazione nella lingua del gruppo
      gruppi_community: (await db.from('gruppi_community').select('id, pubblico, piattaforma, nome, lingua, luogo, regole, stato, post_settimana, collegato, telegram_tipo').in('stato', ['approvato', 'nostro'])).data || [],
      // Tutti i gruppi già noti (anche scartati): per non riproporli nella ricerca settimanale
      // Post per i gruppi già in calendario (da approvare o da pubblicare), per non fare doppioni
      post_gruppi_in_calendario: ((await db.from('post_gruppi').select('gruppo_id, dal, stato').in('stato', ['da_approvare', 'da_pubblicare']).gte('dal', new Date(Date.now() - 864e5).toISOString())).data || []),
      gruppi_gia_noti: ((await db.from('gruppi_community').select('link, piattaforma, stato')).data || []).map((g: any) => g.link),
      // Newsletter per argomento: ogni lista esce ogni 2 settimane, a turno. Prepara (campo newsletter = elenco, ognuna con «lista»)
      // quelle con da_preparare = true, partendo da chi aspetta da più tempo, mai due nella stessa settimana se si può (almeno 4 giorni tra una e l'altra)
      liste_newsletter: await (async () => {
        const { data: ls } = await db.from('liste_newsletter').select('codice, nome, descrizione').eq('attiva', true).order('ordine')
        const { data: cs } = await db.from('campagne_email').select('lista, programmata_il').not('lista', 'is', null).neq('stato', 'scartata').order('programmata_il', { ascending: false })
        return (ls || []).map((l: any) => {
          const ultima = (cs || []).find((c: any) => c.lista === l.codice)?.programmata_il || null
          const minima = ultima ? new Date(new Date(ultima).getTime() + 14 * 864e5) : new Date()
          return { ...l, ultima, data_minima: minima.toISOString(), da_preparare: minima.getTime() < Date.now() + 7 * 864e5 }
        })
      })(),
      linee_editoriali_pro: imp?.find(x => x.chiave === 'linee_editoriali_pro')?.valore || null,
      linee_editoriali: imp?.find(x => x.chiave === 'linee_editoriali')?.valore || null,
      parole_vietate: imp?.find(x => x.chiave === 'parole_vietate')?.valore || '',
      articoli_esistenti: articoli,
      canali,
      post_gia_in_calendario: inCoda,
      // Da dove arriva chi si iscrive e chi paga (ultimi 90 giorni)
      chi_paga: (await db.rpc('marketing_chi_paga', { p_giorni: 90 })).data || null,
      // I NOSTRI gruppi Telegram e Facebook (aperti a tutti): ogni settimana, per ogni canale social collegato, 1 post che invita a entrare
      // in uno di questi gruppi, nella lingua del gruppo. Nel campo link del post usa link_social.
      nostri_gruppi: (((await db.from('gruppi_community').select('nome, piattaforma, lingua, luogo, telegram_tipo, codice, link').eq('stato', 'nostro').eq('pubblico', 'clienti').in('piattaforma', ['telegram', 'facebook'])).data) || [])
        .map((g: any) => ({ ...g, link_social: g.link })),
      // Chi siamo e i due pubblici, in breve
      pubblici: { clienti: 'Imprenditori: chi ha un\'idea o un\'attività e vuole capire se regge (metodo in 6 fasi)', professionisti: 'Academy Nocanty: percorso formativo, pagina /academy' },
      ...(await contestoGrafica()),
      ...(await contestoProfessionisti()),
    })
  }

  if (req.method !== 'POST') return risposta({ errore: 'Metodo non ammesso' }, 405)

  let body: any
  try { body = await req.json() } catch { return risposta({ errore: 'JSON non valido' }, 400) }
  // Chiusura di una richiesta del pannello: { richiesta_id, errore } se non si è potuto fare; con i post, si chiude da sola alla fine
  const richiestaId: string | null = body.richiesta_id || null
  if (richiestaId && body.errore) {
    await db.from('richieste_ia').update({ stato: 'errore', esito: String(body.errore).slice(0, 500), fatta_il: new Date().toISOString() }).eq('id', richiestaId)
    return risposta({ ok: true })
  }
  const articoli: any[] = body.articoli || []
  const post: any[] = body.post || []
  // newsletter: un oggetto o un elenco, una per lista (liste_newsletter)
  const newsletters: any[] = (Array.isArray(body.newsletter) ? body.newsletter : body.newsletter ? [body.newsletter] : []).filter(Boolean)
  const newsletter: any = newsletters[0] || null
  const piano: any = body.piano || null
  const pianoPro: any = body.piano_pro || null
  const postGruppi: any[] = body.post_gruppi || []
  const newsletterPro: any = body.newsletter_pro || null
  const campagneTesti: any[] = Array.isArray(body.campagne_testi) ? body.campagne_testi : []

  // Gruppi proposti dalla ricerca settimanale (Telegram, Facebook, WhatsApp…): solo nuovi, mai doppioni
  let nProposti = 0
  if (Array.isArray(body.gruppi_proposti) && body.gruppi_proposti.length) {
    const { data: noti } = await db.from('gruppi_community').select('link')
    const gia = new Set((noti || []).map((g: any) => String(g.link).toLowerCase().replace(/\/+$/, '')))
    const PIATT = ['facebook', 'telegram', 'whatsapp', 'vk', 'ok', 'reddit', 'linkedin', 'altro']
    const righe = body.gruppi_proposti.filter((g: any) => g?.nome && /^https?:\/\//.test(g?.link || '') && !gia.has(String(g.link).toLowerCase().replace(/\/+$/, '')))
      .slice(0, 40).map((g: any) => ({
        piattaforma: PIATT.includes(g.piattaforma) ? g.piattaforma : 'altro', nome: String(g.nome).slice(0, 150), link: String(g.link).slice(0, 300),
        lingua: String(g.lingua || 'it').slice(0, 5), luogo: g.luogo ? String(g.luogo).slice(0, 80) : null, iscritti: Number.isFinite(Number(g.iscritti)) && g.iscritti !== null && g.iscritti !== '' ? Math.round(Number(g.iscritti)) : null,
        privacy: g.privacy === 'pubblico' ? 'pubblico' : 'privato', note: g.note ? String(g.note).slice(0, 500) : null, stato: 'proposto', proposto_da: 'ia',
        pubblico: g.pubblico === 'professionisti' ? 'professionisti' : 'clienti',
      }))
    if (righe.length) {
      const { error } = await db.from('gruppi_community').insert(righe)
      if (error) return risposta({ ok: false, errori: [error.message] }, 400)
    }
    nProposti = righe.length
    if (!body.articoli?.length && !body.post?.length && !body.newsletter && !body.post_gruppi?.length && !body.piano && !body.piano_pro && !body.newsletter_pro && !body.campagne_testi?.length) return risposta({ ok: true, gruppi_proposti: nProposti })
  }
  const vietate = await paroleVietate()
  const ia = await impostazioniIa()
  const iaPro = await impostazioniIa('marketing_ia_pro')

  // 1. Validazione di tutto prima di scrivere qualsiasi cosa
  const errori: string[] = []
  for (const [i, a] of articoli.entries()) {
    const id = `articolo ${i + 1} (${a.gruppo}/${a.lingua})`
    if (!a.gruppo || !LINGUE.includes(a.lingua) || !a.titolo || !a.slug || !a.contenuto || !a.programmato_il) errori.push(`${id}: mancano gruppo, lingua, titolo, slug, contenuto o programmato_il`)
    if (a.contenuto) errori.push(...controlla(a.contenuto, vietate, 2500, 15000, id))
    if (a.titolo && a.titolo.length > 110) errori.push(`${id}: titolo oltre 110 caratteri`)
    if (a.estratto && a.estratto.length > 170) errori.push(`${id}: estratto oltre 170 caratteri (serve per Google)`)
    if (/<script|<iframe|on\w+=/i.test(a.contenuto || '')) errori.push(`${id}: HTML non ammesso (script/iframe/eventi)`)
  }
  const gruppiIt = new Set(articoli.filter(a => a.lingua === LINGUE[0]).map(a => a.gruppo))
  for (const g of new Set(articoli.map(a => a.gruppo))) if (!gruppiIt.has(g)) errori.push(`gruppo ${g}: manca la versione nella lingua principale (${LINGUE[0]})`)
  for (const [i, p] of post.entries()) {
    const id = `post ${i + 1} (${p.canale}/${p.lingua})`
    if (!CANALI.includes(p.canale) || !LINGUE.includes(p.lingua) || !p.testo || !p.programmato_il) errori.push(`${id}: mancano canale, lingua, testo o programmato_il`)
    if (p.testo) errori.push(...controlla(p.testo, vietate, 40, LIMITI[p.canale] || 2000, id))
    const stileOk = ['foto', 'olga', 'carosello', 'citazione'].includes(p.stile)
    if (!stileOk && ['instagram', 'tiktok'].includes(p.canale) && !p.immagine_url && !p.immagini?.length) errori.push(`${id}: manca stile (foto, olga, carosello o citazione)`)
    if (p.stile && !stileOk) errori.push(`${id}: stile sconosciuto «${p.stile}»`)
    if (['foto', 'carosello'].includes(p.stile) && !String(p.foto_cerca || '').trim()) errori.push(`${id}: per lo stile ${p.stile} serve foto_cerca (parole in inglese che descrivono la scena)`)
    if (stileOk && !String(p.titolo_immagine || '').trim()) errori.push(`${id}: manca titolo_immagine`)
    if (p.titolo_immagine && p.titolo_immagine.length > 120) errori.push(`${id}: titolo_immagine oltre 120 caratteri`)
    if (p.stile === 'carosello' && (!Array.isArray(p.slide) || p.slide.length < 3 || p.slide.length > 8)) errori.push(`${id}: il carosello vuole da 3 a 8 slide { titolo, testo }`)
    if (p.tono && !['serio', 'neutro', 'positivo'].includes(p.tono)) errori.push(`${id}: tono deve essere serio, neutro o positivo`)
    if (p.pubblico && !['clienti', 'professionisti'].includes(p.pubblico)) errori.push(`${id}: pubblico deve essere clienti o professionisti`)
    if (p.gruppo && !gruppiIt.has(p.gruppo) && !p.articolo_slug) errori.push(`${id}: gruppo ${p.gruppo} non presente tra gli articoli inviati`)
    if (p.link && !String(p.link).startsWith(SITO + '/') && !/^https:\/\/(t\.me|(www\.)?facebook\.com)\//.test(String(p.link))) errori.push(`${id}: il link deve essere una pagina di ${SITO} o il link di uno dei nostri gruppi (link_social di nostri_gruppi)`)
  }
  if (newsletterPro) {
    if (!newsletterPro.oggetto?.it || !newsletterPro.contenuto?.it || !newsletterPro.programmata_il) errori.push('newsletter_pro: servono oggetto.it, contenuto.it e programmata_il')
    for (const l of LINGUE) if (newsletterPro.contenuto?.[l]) errori.push(...controlla(newsletterPro.contenuto[l], vietate, 300, 20000, `newsletter_pro (${l})`))
    if (/<script|<iframe|on\w+=/i.test(JSON.stringify(newsletterPro.contenuto || {}))) errori.push('newsletter_pro: HTML non ammesso (script/iframe/eventi)')
  }
  for (const [i, c] of campagneTesti.entries()) {
    if (!c.id || !c.titolo_annuncio || !c.testo_annuncio) errori.push(`campagna ${i + 1}: servono id, titolo_annuncio e testo_annuncio`)
    else errori.push(...controlla(`${c.titolo_annuncio} ${c.testo_annuncio}`, vietate, 30, 300, `campagna ${i + 1}`))
  }
  const listeOk = new Set(((await db.from('liste_newsletter').select('codice').eq('attiva', true)).data || []).map((x: any) => x.codice))
  for (const [i, nl] of newsletters.entries()) {
    const id = `newsletter ${i + 1}${nl.lista ? ` (${nl.lista})` : ''}`
    if (!nl.oggetto?.it || !nl.contenuto?.it || !nl.programmata_il) errori.push(`${id}: servono oggetto.it, contenuto.it e programmata_il`)
    if (listeOk.size && !listeOk.has(nl.lista)) errori.push(`${id}: lista mancante o sconosciuta (una di: ${[...listeOk].join(', ')})`)
    for (const l of LINGUE) if (nl.contenuto?.[l]) errori.push(...controlla(nl.contenuto[l], vietate, 300, 20000, `${id} (${l})`))
    if (/<script|<iframe|on\w+=/i.test(JSON.stringify(nl.contenuto || {}))) errori.push(`${id}: HTML non ammesso (script/iframe/eventi)`)
  }
  // Niente post su social non collegati: non uscirebbero mai
  if (post.length) {
    const { data: cs } = await db.from('canali_social').select('canale, collegato')
    const ok = new Set((cs || []).filter((c: any) => c.collegato).map((c: any) => c.canale))
    for (const c of new Set(post.map(p => p.canale))) if (!ok.has(c)) errori.push(`post su ${c}: il canale non è collegato, togli questi post`)
  }
  // Il piano: perché questi contenuti, in questi canali, in questi giorni
  // Post per i gruppi e le community
  const { data: gruppiOk } = postGruppi.length
    ? await db.from('gruppi_community').select('id, lingua, codice, piattaforma').in('stato', ['approvato', 'nostro']).in('id', [...new Set(postGruppi.map(x => x.gruppo_id))])
    : { data: [] as any[] }
  for (const [i, g] of postGruppi.entries()) {
    const id = `post gruppo ${i + 1}`
    if (!g.gruppo_id || !g.testo || (!g.gruppo && !g.articolo_slug && !g.quando)) errori.push(`${id}: servono gruppo_id, testo e gruppo (articolo nuovo), articolo_slug oppure quando (post senza articolo)`)
    if (g.pagina && !/^\/[a-z0-9\-\/]*$/.test(g.pagina)) errori.push(`${id}: pagina deve essere un percorso del sito, es. /da-dove-iniziare`)
    else if (!(gruppiOk || []).some((x: any) => x.id === g.gruppo_id)) errori.push(`${id}: il gruppo non esiste o non è approvato`)
    if (g.testo) errori.push(...controlla(g.testo, vietate, 80, 1200, id))
    if (/https?:\/\//i.test(g.testo || '')) errori.push(`${id}: niente link nel testo, lo aggiunge il sistema`)
    if (g.gruppo && !gruppiIt.has(g.gruppo)) errori.push(`${id}: articolo ${g.gruppo} non presente tra quelli inviati`)
  }

  // Ogni contenuto ha il suo pubblico: clienti (di base) o professionisti
  const pub = (x: any) => (x?.pubblico === 'professionisti' ? 'professionisti' : 'clienti')
  for (const a of articoli) if (a.pubblico && !['clienti', 'professionisti'].includes(a.pubblico)) errori.push(`articolo ${a.gruppo}: pubblico deve essere clienti o professionisti`)
  const artPro = articoli.filter(a => pub(a) === 'professionisti'), artCli = articoli.filter(a => pub(a) === 'clienti')
  const postPro = post.filter(p => pub(p) === 'professionisti'), postCli = post.filter(p => pub(p) === 'clienti')
  const haCli = artCli.length || postCli.length || newsletter, haPro = artPro.length || postPro.length || newsletterPro

  // Piano e limiti solo per il pubblico in cui decide l'IA (con il calendario non servono)
  const controllaPiano = (pi: any, nome: string) => {
    if (!pi || !pi.analisi || !pi.strategia || !Array.isArray(pi.voci) || !pi.voci.length) errori.push(`${nome}: servono analisi, strategia e voci`)
    for (const [i, v] of (pi?.voci || []).entries()) if (!v.tipo || !v.quando || !v.argomento || !v.motivo) errori.push(`${nome}, voce ${i + 1}: servono tipo, quando, argomento e motivo`)
  }
  if (ia.attivo && !richiestaId && haCli) controllaPiano(piano, 'piano')
  if (iaPro.attivo && !richiestaId && haPro) controllaPiano(pianoPro, 'piano_pro')
  const controllaLimiti = (lim: any, arts: any[], posts: any[], nl: any, nome: string) => {
    const nArt = new Set(arts.map(a => a.gruppo)).size
    if (lim.articoli != null && nArt > Number(lim.articoli)) errori.push(`${nome}: troppi articoli (${nArt}, massimo ${lim.articoli} a settimana)`)
    if (lim.newsletter != null && nl && Number(lim.newsletter) < 1) errori.push(`${nome}: la newsletter è disattivata nei limiti`)
    if (lim.post_giorno != null || lim.post_canale) {
      const conta: Record<string, number> = {}
      for (const p of posts) { const k = `${p.canale}|${String(p.programmato_il).slice(0, 10)}|${p.lingua}`; conta[k] = (conta[k] || 0) + 1 }
      for (const [k, n] of Object.entries(conta)) { const m = Number(lim.post_canale?.[k.split('|')[0]] ?? lim.post_giorno); if (n > m) errori.push(`${nome}: troppi post (${n} su ${k.replaceAll('|', ' ')}, massimo ${m} al giorno su questo social)`) }
    }
    if (lim.post_settimana != null) {
      const conta: Record<string, number> = {}
      for (const p of posts) { const k = `${p.canale}|${p.lingua}`; conta[k] = (conta[k] || 0) + 1 }
      for (const [k, n] of Object.entries(conta)) if (n > Number(lim.post_settimana)) errori.push(`${nome}: troppi post (${n} su ${k.replace('|', ' ')}, massimo ${lim.post_settimana} a settimana per canale)`)
    }
  }
  if (ia.attivo) controllaLimiti(ia.limiti || {}, artCli, postCli, newsletter, 'clienti')
  if (iaPro.attivo) controllaLimiti(iaPro.limiti || {}, artPro, postPro, newsletterPro, 'professionisti')
  // I professionisti pubblicano meno: al massimo la metà dei post delle clienti (contati sulla settimana, tutti i social)
  if (postPro.length && postCli.length && postPro.length > Math.ceil(postCli.length / 2)) errori.push(`troppi post per i professionisti: ${postPro.length}, al massimo la metà di quelli per le clienti (${Math.ceil(postCli.length / 2)})`)
  // Mai un post per le clienti e uno per i professionisti a meno di 2 ore, su qualsiasi social (anche con quelli già in calendario)
  if (post.length) {
    const { data: gia } = await db.from('post_social').select('canale, programmato_il, pubblico').in('stato', ['da_approvare', 'programmato']).gte('programmato_il', new Date(Date.now() - 2 * 36e5).toISOString())
    const tutti = [...(gia || []).map((x: any) => ({ ...x, gia: true })), ...post]
    const ore2 = 2 * 36e5
    for (const [i, p] of post.entries()) {
      const t = new Date(p.programmato_il).getTime()
      const vicino = tutti.find(x => x !== p && pub(x) !== pub(p) && Math.abs(new Date(x.programmato_il).getTime() - t) < ore2)
      if (vicino) errori.push(`post ${i + 1} (${p.canale} ${p.programmato_il}, ${pub(p)}): c'è un post per ${pub(vicino)} su ${vicino.canale} alle ${vicino.programmato_il}${vicino.gia ? ' (già in calendario)' : ''}: tra clienti e professionisti servono almeno 2 ore`)
    }
  }
  if (errori.length) return risposta({ ok: false, errori }, 422)

  const lunedi = (() => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Zurich' })); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10) })()
  let pianoId: string | null = null, pianoProId: string | null = null
  const salvaPiano = async (pi: any, imp: any, pubblico: string) => {
    const { data, error } = await db.from('marketing_piani').insert({
      settimana: lunedi, pubblico, analisi: pi.analisi, strategia: pi.strategia, obiettivi: imp.obiettivi || null, voci: pi.voci,
    }).select('id').single()
    if (error) throw new Error(error.message)
    return data.id as string
  }
  try {
    if (ia.attivo && piano) pianoId = await salvaPiano(piano, ia, 'clienti')
    if (iaPro.attivo && pianoPro) pianoProId = await salvaPiano(pianoPro, iaPro, 'professionisti')
  } catch (e) { return risposta({ ok: false, errori: [(e as Error).message] }, 400) }
  const pianoDi = (x: any) => (pub(x) === 'professionisti' ? pianoProId : pianoId)

  // 2. Articoli: un gruppo_id per gruppo, la versione italiana fa da riferimento per i post
  const gruppoId: Record<string, string> = {}
  const idItaliano: Record<string, string> = {}
  for (const g of new Set(articoli.map(a => a.gruppo))) gruppoId[g] = crypto.randomUUID()
  const righe = articoli.map(a => ({
    titolo: a.titolo, slug: a.slug, estratto: a.estratto || null, contenuto: a.contenuto, categoria: a.categoria || null,
    copertina_url: a.copertina_url || null, autore_nome: a.autore_nome || 'Antonio Nocera', lingua: a.lingua,
    gruppo_id: gruppoId[a.gruppo], programmato_il: a.programmato_il, stato: 'da_approvare', fonte: 'claude', piano_id: pianoDi(a), pubblico: pub(a),
    tono: a.tono || null, foto_cerca: a.foto || null,
  }))
  const { data: inseriti, error: e1 } = await db.from('articoli_blog').insert(righe).select('id, gruppo_id, lingua, slug')
  if (e1) return risposta({ ok: false, errori: [e1.message] }, 400)
  for (const r of inseriti || []) if (r.lingua === 'it') {
    const g = Object.keys(gruppoId).find(k => gruppoId[k] === r.gruppo_id)!
    idItaliano[g] = r.id
  }

  // Copertina automatica: foto Unsplash dalle parole chiave "foto" (in inglese) della versione italiana
  for (const g of Object.keys(gruppoId)) {
    const it = articoli.find(x => x.gruppo === g && x.lingua === 'it')
    if (!it?.foto || it.copertina_url) continue
    try {
      const f = await fotoAdatta(String(it.foto), it.tono || 'neutro', 'landscape')
      if (f) {
        await db.from('articoli_blog').update({ copertina_url: f.url, copertina_credito: f.autore, copertina_credito_url: f.autore_url }).eq('gruppo_id', gruppoId[g])
        await segnalaUso(f.download)
      }
    } catch { /* senza foto l'articolo esce lo stesso: si può sceglierla dall'editor */ }
  }

  // Post legati a un articolo già esistente (per slug italiano)
  const slugEsterni = [...new Set(post.filter(p => p.articolo_slug).map(p => p.articolo_slug))]
  const perSlug: Record<string, string> = {}
  if (slugEsterni.length) {
    const { data } = await db.from('articoli_blog').select('id, slug').in('slug', slugEsterni)
    for (const r of data || []) perSlug[r.slug] = r.id
  }

  // Immagini dei post: il modello grafico scelto, con una foto adatta al tema e al tono del testo
  const formati = await formatiPost()
  const formatiPro = await formatiPost('formati_post_pro')
  const olga = await fotoOlga()
  let nOlga = Math.floor(Math.random() * Math.max(olga.length, 1))
  const usate = new Set<string>()
  for (const p of post) {
    if (!['foto', 'olga', 'carosello', 'citazione'].includes(p.stile)) continue
    const formato = (pub(p) === 'professionisti' ? formatiPro : formati)[p.canale]?.formato || (p.canale === 'tiktok' ? '9x16' : ['instagram'].includes(p.canale) ? '4x5' : '191x100')
    const [w, h] = DIM[formato] || DIM['4x5']
    const tono = p.tono || 'neutro'
    let foto = ''
    if (p.stile === 'foto' || p.stile === 'carosello') {
      try {
        const lista = await cercaFoto(String(p.foto_cerca), 15, ORIENT[formato] || 'landscape')
        const adatte = (tono === 'positivo' ? lista : lista.filter(f => !ALLEGRE.test(f.descrizione || ''))).filter(f => !usate.has(f.id))
        const f = adatte[0]
        if (f) { usate.add(f.id); foto = `${f.raw}&w=${w}&h=${h}&fit=crop&crop=faces,entropy&q=80&auto=format`; await segnalaUso(f.download) }
      } catch { /* senza foto: il modello torna testo, si può cambiare con «Cambia foto» */ }
    }
    if (p.stile === 'olga' && olga.length) { foto = olga[nOlga % olga.length]; nOlga++ }
    const base = { formato, foto: foto || undefined }
    if (p.stile === 'carosello') {
      const tot = p.slide.length + 1
      p.immagini = [slide({ ...base, stile: foto ? 'foto' : 'testo', titolo: p.titolo_immagine, testo: p.testo_immagine, n: 1, tot }),
        ...p.slide.map((x: any, i: number) => slide({ formato, stile: 'testo', titolo: x.titolo, testo: x.testo, n: i + 2, tot }))]
      p.immagine_url = p.immagini[0]
    } else {
      p.immagine_url = slide({ ...base, stile: p.stile === 'foto' && !foto ? 'citazione' : p.stile, titolo: p.titolo_immagine, testo: p.testo_immagine })
    }
  }

  const righePost = post.map(p => ({
    articolo_id: p.gruppo ? idItaliano[p.gruppo] : perSlug[p.articolo_slug] || null,
    canale: p.canale, lingua: p.lingua, testo: p.testo, immagine_url: p.immagine_url || null, immagini: p.immagini || null,
    link: p.link || null, programmato_il: p.programmato_il, stato: 'da_approvare', fonte: 'claude', piano_id: pianoDi(p),
    stile: p.stile || null, tono: p.tono || null, foto_cerca: p.foto_cerca || null, pubblico: pub(p),
  }))
  const { error: e2 } = righePost.length ? await db.from('post_social').insert(righePost) : { error: null }
  if (e2) return risposta({ ok: false, errori: [e2.message], nota: 'Gli articoli sono stati inseriti, i post no' }, 400)

  if (newsletters.length) {
    const { error: e3 } = await db.from('campagne_email').insert(newsletters.map(nl => ({
      titolo: nl.titolo || `Newsletter ${new Date(nl.programmata_il).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}`,
      oggetto: nl.oggetto, anteprima: nl.anteprima || {}, contenuto: nl.contenuto, lista: nl.lista || null,
      destinatari: nl.destinatari || 'clienti', programmata_il: nl.programmata_il, stato: 'da_approvare', fonte: 'claude', piano_id: pianoId,
    })))
    if (e3) return risposta({ ok: false, errori: [e3.message], nota: 'Articoli e post inseriti, la newsletter no' }, 400)
  }

  if (newsletterPro) {
    const { error: e5 } = await db.from('campagne_email').insert({
      titolo: newsletterPro.titolo || `Academy ${new Date(newsletterPro.programmata_il).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}`,
      oggetto: newsletterPro.oggetto, anteprima: newsletterPro.anteprima || {}, contenuto: newsletterPro.contenuto,
      destinatari: 'contatti_pro', programmata_il: newsletterPro.programmata_il, stato: 'da_approvare', fonte: 'claude', piano_id: pianoProId,
    })
    if (e5) return risposta({ ok: false, errori: [e5.message], nota: 'Il resto è stato inserito, la newsletter per l\'Academy no' }, 400)
  }
  for (const c of campagneTesti) {
    await db.from('campagne_pubblicita').update({ titolo_annuncio: String(c.titolo_annuncio).slice(0, 120), testo_annuncio: String(c.testo_annuncio).slice(0, 400) }).eq('id', c.id).is('testo_annuncio', null)
  }

  // Post per i gruppi: link all'articolo nella lingua del gruppo, uscita = uscita dell'articolo
  let nGruppi = 0
  if (postGruppi.length) {
    const gruppiPer: Record<string, string> = Object.fromEntries(Object.entries(gruppoId))
    const slugEsistenti = [...new Set(postGruppi.filter(g => g.articolo_slug).map(g => g.articolo_slug))]
    const { data: esistenti } = slugEsistenti.length ? await db.from('articoli_blog').select('gruppo_id, slug').in('slug', slugEsistenti) : { data: [] as any[] }
    const idGruppi = [...new Set([...Object.values(gruppiPer), ...(esistenti || []).map((x: any) => x.gruppo_id)].filter(Boolean))]
    const { data: versioni } = idGruppi.length
      ? await db.from('articoli_blog').select('id, gruppo_id, lingua, slug, programmato_il, pubblicato_il').in('gruppo_id', idGruppi).neq('stato', 'scartato')
      : { data: [] as any[] }
    const righeG = postGruppi.map(g => {
      const gr = (gruppiOk || []).find((x: any) => x.id === g.gruppo_id)!
      const gid = g.gruppo ? gruppiPer[g.gruppo] : (esistenti || []).find((x: any) => x.slug === g.articolo_slug)?.gruppo_id
      const vs = (versioni || []).filter((v: any) => v.gruppo_id === gid)
      const v = vs.find((x: any) => x.lingua === gr.lingua) || vs.find((x: any) => (x.lingua || 'it') === 'it') || vs[0]
      if (!v && g.quando) {
        // Post senza articolo (consiglio, domanda, risposta): link facoltativo a una pagina del sito
        const lp = gr.lingua === 'en' ? '/en' : ''
        return {
          gruppo_id: gr.id, articolo_id: null, testo: g.testo, dal: g.quando, stato: 'da_approvare', fonte: 'claude',
          link: g.pagina ? `${SITO}${lp}${g.pagina}?utm_source=${gr.piattaforma}&utm_medium=gruppo&utm_campaign=gruppo-${gr.codice}` : null,
        }
      }
      if (!v) return null
      return {
        gruppo_id: gr.id, articolo_id: v.id, testo: g.testo, link: linkGruppo(v.lingua || 'it', v.slug, gr.codice, gr.piattaforma),
        dal: g.quando || v.pubblicato_il || v.programmato_il || new Date().toISOString(), stato: 'da_approvare', fonte: 'claude',
      }
    }).filter(Boolean)
    if (righeG.length) {
      const { error: e4 } = await db.from('post_gruppi').insert(righeG)
      if (e4) return risposta({ ok: false, errori: [e4.message], nota: 'Il resto è stato inserito, i post per i gruppi no' }, 400)
    }
    nGruppi = righeG.length
  }

  if (richiestaId) await db.from('richieste_ia').update({ stato: 'fatta', fatta_il: new Date().toISOString(), esito: `${righePost.length} post da approvare` }).eq('id', richiestaId)
  return risposta({ ok: true, gruppi_proposti: nProposti, post_gruppi: nGruppi, piano: pianoId, piano_pro: pianoProId, articoli: inseriti?.length || 0, post: righePost.length, newsletter: newsletters.length, newsletter_pro: !!newsletterPro, campagne_testi: campagneTesti.length })
})
