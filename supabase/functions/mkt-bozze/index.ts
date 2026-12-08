// Nocanty — il motore del reparto marketing: contesto, passi del team e salvataggio dei contenuti.
//   GET           → contesto completo (linee editoriali, canali, risultati, piani, DNA aziendale…)
//   GET ?lavoro=1 → il prossimo passo da fare: { lavoro: { lavoro_id, passo, specialista, sistema, istruzione, contesto } } oppure { lavoro: null }
//   POST { lavoro_id, passo, ...JSON del passo } → risultato del passo (422 con gli errori da correggere; al terzo tentativo il passo si salta)
//   POST { piano?, articoli?, post?, newsletter?, post_gruppi?, ... } → salvataggio diretto (strumenti e prove)
// La riunione della settimana: analisi (Data Analyst) → concorrenti (Competitor Analyst, una volta al mese) → piano (Direttore, con un compito
// per ogni specialista) → seo → email → post:<social> → gruppi → annunci → controllo (Brand Controller) → rifai:<specialista> → chiusura (Direttore).
// Ogni passo scrive il suo messaggio nella chat della riunione. Lo usano allo stesso modo l'IA interna (mkt-ia) e il compito con l'abbonamento Claude.
// Deploy: supabase functions deploy mkt-bozze --no-verify-jwt
// Segreto: CHIAVE_MARKETING (la usa la funzione mkt-ia, l'IA interna)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ── Unsplash (stesso codice in mkt-foto-copertina e mkt-bozze: ogni funzione è un file unico) ──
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

// La foto deve andare d'accordo con il tono del testo: sui temi seri niente persone che ridono, feste, brindisi
const ALLEGRE = /smil|laugh|happy|happi|joy|cheer|celebrat|party|fun\b|excit|toast|champagne|dancing|vacation|beach/i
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
// Lingue attive: Impostazioni marketing → Lingue (mkt_impostazioni, chiave lingue_attive); la prima è la principale
let LINGUE = ['it']
const LP = () => LINGUE[0]
async function caricaLingue() {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'lingue_attive').maybeSingle()
  try { const l = JSON.parse(data?.valore || 'null'); if (Array.isArray(l) && l.length) LINGUE = l } catch { /* resta il predefinito */ }
}
// HTML che non deve entrare negli articoli e nelle newsletter scritti dall'IA (il sito li mostra così come sono;
// l'anteprima del pannello li ripulisce, quindi chi approva non li vedrebbe): script, cornici, eventi, link javascript:/data:, meta, base, form, oggetti.
// Vale anche sul testo JSON delle newsletter (lì le virgolette sono precedute da una barra rovesciata)
const HTML_VIETATO = /<\s*(script|iframe|frame|object|embed|applet|meta|base|form|link|style)\b|\bon\w+\s*=|(href|src|action|formaction)\s*=\s*\\?["']?\s*(javascript|vbscript|data):|srcdoc\s*=/i
const CANALI = ['facebook', 'instagram', 'tiktok', 'linkedin']
const LIMITI: Record<string, number> = { facebook: 2000, instagram: 2200, tiktok: 2200, linkedin: 3000 }
const SITO = 'https://www.nocanty.com'
// Link all'articolo nella lingua del gruppo (se l'articolo non c'è in quella lingua: la lingua principale)
const linkGruppo = (lingua: string, slug: string, codice: string, piattaforma: string) =>
  `${SITO}${lingua === LP() ? '' : '/' + lingua}/blog/${slug}?utm_source=${piattaforma}&utm_medium=gruppo&utm_campaign=gruppo-${codice}`

const risposta = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d, null, 1), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } })

// Marketing automatico IA: interruttore, obiettivi, limiti (Admin → Marketing → Marketing automatico IA)
// 2.0.7: settore sensibile (salute, legale, finanza): un contenuto bocciato dal Brand Controller non si pubblica
async function settoreSensibile() {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'settore_sensibile').maybeSingle()
  return data?.valore === 'si'
}
async function impostazioniIa(chiave = 'marketing_ia') {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', chiave).maybeSingle()
  try { return { attivo: false, ...JSON.parse(data?.valore || '{}') } } catch { return { attivo: false } }
}

// Il team: specialisti accesi o spenti (spento = la riunione salta il suo passo). Il direttore c'è sempre.
const TEAM_BASE = { data: true, concorrenti: true, social: true, gruppi: true, seo: true, email: true, annunci: true, brand: true }
async function ruoliIa(): Promise<Record<string, boolean>> {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'ia_ruoli').maybeSingle()
  try {
    const v = JSON.parse(data?.valore || '{}')
    // valori della 1.4.9–1.5.0: piano → seo ed email, post → social
    return { ...TEAM_BASE, ...(v.piano === false ? { seo: false, email: false } : {}), ...(v.post === false ? { social: false } : {}), ...v }
  } catch { return { ...TEAM_BASE } }
}
// Ricerca di gruppi nuovi: ogni settimana, ogni 2 settimane o una volta al mese (Agente IA); «Esegui ora» la forza
const GIORNI_RICERCA: Record<string, number> = { settimana: 7, '2settimane': 14, mese: 30 }
async function ricercaGruppi() {
  const { data } = await db.from('mkt_impostazioni').select('chiave, valore').in('chiave', ['ia_gruppi_ricerca', 'ia_gruppi_cercati_il', 'ia_gruppi_forza'])
  const v = Object.fromEntries((data || []).map((r: any) => [r.chiave, r.valore]))
  const ogni = GIORNI_RICERCA[v.ia_gruppi_ricerca] ? v.ia_gruppi_ricerca : 'settimana'
  const ultima = v.ia_gruppi_cercati_il || null
  // un giorno di margine: il giro settimanale non deve scivolare di una settimana per poche ore
  const da_fare = v.ia_gruppi_forza === 'si' || !ultima || Date.now() - new Date(ultima).getTime() > (GIORNI_RICERCA[ogni] - 1) * 864e5
  return { ogni, ultima, da_fare }
}

// Frasi del giorno: da scrivere solo se attive (impostazione frasi_del_giorno = «si»)
async function contestoFrasi() {
  const { data: imp } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'frasi_del_giorno').maybeSingle()
  if ((imp?.valore || 'no') !== 'si' || (await ambitoIa()).frasi === false) return { attive: false }
  // tutto l'anno che viene, 60 giorni per volta (i più vicini prima): le frasi poi si approvano nel pannello
  const { data: mancanti } = await db.rpc('mkt_frasi_mancanti', { p_giorni: 365 })
  const { data: ultime } = await db.from('mkt_frasi').select('testo').order('id', { ascending: false }).limit(80)
  return { attive: true, giorni_da_scrivere: (mancanti || []).slice(0, Math.max(15, Math.min(60, Math.floor(180 / Math.max(LINGUE.length, 1))))), lingue: LINGUE, ultime_frasi: (ultime || []).map((x: any) => x.testo) }
}

// Di cosa si occupa l'IA (Impostazioni → Intelligenza artificiale): un interruttore per ogni social, blog e newsletter.
// Ciò che è spento si fa a mano nel calendario: l'IA non lo prepara e qui si scarta comunque.
async function ambitoIa(): Promise<Record<string, boolean>> {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'ia_ambito').maybeSingle()
  const base = { facebook: true, instagram: true, linkedin: true, tiktok: true, blog: true, newsletter: true, frasi: true }
  try { return { ...base, ...JSON.parse(data?.valore || '{}') } } catch { return base }
}

// Domanda D9: un profilo per social o uno per lingua
async function profiliSocial(): Promise<'per_social' | 'per_lingua'> {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'social_profili').maybeSingle()
  return data?.valore === 'per_lingua' ? 'per_lingua' : 'per_social'
}

// Domanda C5: il secondo pubblico scrive solo nella lingua principale?
async function secondoSoloPrincipale(): Promise<boolean> {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'secondo_solo_lingua_principale').maybeSingle()
  return (data?.valore || 'si') !== 'no'
}

// Profili social del secondo pubblico: «stessi» del principale o «propri» (domanda B7, si cambia in Canali social)
async function profiliSecondo(): Promise<'stessi' | 'propri'> {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'social_pubblico_2').maybeSingle()
  return data?.valore === 'propri' ? 'propri' : 'stessi'
}

// Regole scelte all'installazione (domande B5, B6, D5), modificabili in Impostazioni marketing
async function regole() {
  const { data } = await db.from('mkt_impostazioni').select('chiave, valore').in('chiave', ['regole_due_pubblici', 'newsletter_ritmo'])
  let r: any = {}
  try { r = JSON.parse(data?.find((x: any) => x.chiave === 'regole_due_pubblici')?.valore || '{}') } catch { r = {} }
  const ore = Math.max(0, Number(r.distanza_ore ?? 2) || 0)
  const quota = r.quota_secondo === 'uguale' ? 1 : r.quota_secondo === 'terzo' ? 1 / 3 : 0.5
  const ritmo = data?.find((x: any) => x.chiave === 'newsletter_ritmo')?.valore || 'due_settimane'
  const giorni = ritmo === 'settimanale' ? 7 : ritmo === 'mensile' ? 30 : 14
  return { ore, quota, quota_testo: r.quota_secondo || 'meta', ritmo, giorni }
}

// Visite alle pagine del blog (tutte le lingue) e iscrizioni partite da lì, per ogni articolo delle ultime 8 settimane
async function risultatiContenuti() {
  const da = new Date(Date.now() - 56 * 864e5)
  const [{ data: articoli }, { data: post }, { data: visite }, { data: iscr }] = await Promise.all([
    db.from('mkt_articoli_blog').select('id, titolo, slug, lingua, gruppo_id, categoria, pubblicato_il, piano_id')
      .eq('stato', 'pubblicato').gte('pubblicato_il', da.toISOString()),
    db.from('mkt_post_social').select('canale, lingua, pubblicato_il, articolo_id, piano_id, testo')
      .eq('stato', 'pubblicato').gte('pubblicato_il', da.toISOString()),
    db.from('mkt_visite_pagine').select('giorno, pagina, fonte, visite').gte('giorno', da.toISOString().slice(0, 10)),
    db.from('mkt_iscrizioni').select('fonte, pagina, campagna, created_at').eq('tipo', 'principale').gte('created_at', da.toISOString()),
  ])
  // Toglie dal percorso il prefisso delle lingue attive diverse dalla principale (/en/…, /de/…)
  const altre = LINGUE.slice(1).join('|')
  const senzaLingua = (p: string) => (altre ? (p || '').replace(new RegExp(`^\\/(${altre})(?=\\/|$)`), '') : (p || '')) || '/'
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
  const perArticolo = (articoli || []).filter(a => (a.lingua || LP()) === LP()).map(a => {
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

// Google (Search Console e Analytics), dalla funzione mkt-google-dati con la chiave dei compiti programmati
async function datiGoogle() {
  const chiave = Deno.env.get('CHIAVE_CRON')
  if (!chiave) return null
  try {
    const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/mkt-google-dati`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-chiave-cron': chiave, Authorization: `Bearer ${Deno.env.get('SUPABASE_ANON_KEY') || ''}` },
      body: JSON.stringify({ giorni: 28, confronto: true }),
    })
    return r.ok ? await r.json() : null
  } catch { return null }
}

// Formati dei post (Impostazioni marketing → Formati dei post) e foto di Antonio Nocera (cartella «volto» del kit): come devono essere fatte le immagini
async function formatiPost(chiave = 'formati_post'): Promise<Record<string, any>> {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', chiave).maybeSingle()
  try { return JSON.parse(data?.valore || '{}') } catch { return {} }
}
async function fotoVolto(): Promise<string[]> {
  const { data } = await db.storage.from('mkt_risorse').list('volto', { limit: 100 })
  return (data || []).filter((f: any) => f.name && !f.name.startsWith('.')).map((f: any) => db.storage.from('mkt_risorse').getPublicUrl(`volto/${f.name}`).data.publicUrl)
}
async function contestoGrafica() {
  return {
    formati_post: await formatiPost(),
    formati_post_pro: await formatiPost('formati_post_pro'),
    foto_volto: (await fotoVolto()).length,
    // Come scrivere ogni post: il sistema crea da solo l'immagine con il modello grafico indicato
    come_fare_i_post: {
      stile: "uno di: foto (foto simbolica vera + una frase nella lingua del post sopra), volto (foto di Antonio Nocera + una sua frase: solo se foto_volto > 0), carosello (5-7 slide di consigli), citazione (frase su sfondo scuro). Rispetta le percentuali di formati_post[canale].stili nella settimana, canale per canale",
      tono: "serio | neutro | positivo: il tono del testo. Sui temi delicati (problemi, perdite, paure) è serio: niente persone che ridono",
      foto_cerca: "OBBLIGATORIO per foto e carosello: 3-8 parole IN INGLESE per una foto simbolica coerente con il testo (es. 'busy street from above', 'hands writing in a notebook', 'crossroads path in forest'). Niente immagini stereotipate o fuori tema rispetto al settore",
      titolo_immagine: "il testo grande sull'immagine (max 90 caratteri; per volto e citazione è la frase)",
      testo_immagine: "facoltativo, una riga sotto il titolo (max 140 caratteri)",
      slide: "solo per carosello: 4-6 oggetti { titolo, testo } (la prima slide di copertina la fa il sistema con foto e titolo_immagine)",
      pubblico: "principale = Imprenditori (imprenditori e aspiranti imprenditori con un’idea o un’attività da rilanciare che vogliono metodo, non motivazione vuota; devono iscriversi alla newsletter o proporre il loro progetto) oppure secondo = Academy (chi vuole imparare a costruire un’impresa con i corsi dell’Academy; deve lasciare l’email e iscriversi all’Academy). Per il pubblico Academy usa formati_post_pro, linee_editoriali_pro e il link /academy",
      testo: "rispetta formati_post[canale] (Imprenditori) o formati_post_pro[canale] (Academy): max_caratteri, hashtag_n, hashtag_fissi in fondo, invito finale, emoji",
      immagine: "non mandare immagine_url né immagini: le crea il sistema",
      promo: "true se il post parla di un'offerta, uno sconto, un prezzo o una promozione (serve per le immagini create con l'IA)",
      foto_ia: "facoltativo, per foto e carosello quando immagini_ia.modo non è «gratuite»: la scena IN INGLESE per un'immagine creata con l'IA (soggetto, luogo, luce, inquadratura, 15-40 parole; niente scritte nell'immagine). Se manca si usa foto_cerca",
    },
    // Immagini create con l'IA (Graphic Designer): gratuite = solo foto pronte; ia = tutte le foto; misto = solo quelle in «per»
    immagini_ia: await immaginiConf().then(c => ({ modo: c.modo || 'gratuite', per: c.per || [] })),
    // Articoli: «foto» = parole in inglese della scena per la copertina, «tono» = serio | neutro | positivo (come per i post)
    come_fare_le_copertine: "ogni articolo nella lingua principale: foto (3-8 parole in inglese per una foto simbolica coerente con il tema) e tono; se immagini_ia.modo non è «gratuite» anche foto_ia (la scena in inglese per l'immagine creata con l'IA, 15-40 parole, niente scritte)",
  }
}

// Marketing Academy (pubblico «secondo» nel codice del kit, aggiunta facoltativa): newsletter ogni 2 settimane, testi delle campagne a pagamento
async function aggiunte(): Promise<string[]> {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'aggiunte').maybeSingle()
  return String(data?.valore || '').split(',').map(x => x.trim()).filter(Boolean)
}
async function contestoSecondo() {
  if (!(await aggiunte()).includes('secondo_pubblico')) return {}
  const ogni = Number((await db.from('mkt_impostazioni').select('valore').eq('chiave', 'pro_newsletter_ogni_giorni').maybeSingle()).data?.valore || 14)
  const { data: ultima } = await db.from('mkt_campagne_email').select('programmata_il').eq('destinatari', 'contatti_secondo').neq('stato', 'scartata').order('programmata_il', { ascending: false }).limit(1).maybeSingle()
  const prossima = ultima?.programmata_il ? new Date(new Date(ultima.programmata_il).getTime() + ogni * 864e5) : new Date()
  const { count: contatti } = await db.from('mkt_contatti_secondo').select('id', { count: 'exact', head: true }).in('stato', ['nuovo', 'in_serie']).not('consenso_il', 'is', null)
  return {
    secondo: {
      newsletter_da_preparare: prossima.getTime() < Date.now() + 7 * 864e5,
      newsletter_ogni_giorni: ogni,
      newsletter_data_minima: prossima.toISOString(),
      contatti_con_consenso: contatti || 0,
      // newsletter_pro: { titolo, oggetto: {lingua: testo}, anteprima, contenuto: {lingua: testo} (HTML), programmata_il } — per chi ha chiesto informazioni sul pubblico Academy:
      // novità del prodotto per il pubblico Academy, invito a scoprirlo su /academy. Niente promesse che il prodotto non può mantenere
    },
  }
}

// Aggiunta «campagne a pagamento»: campagne da completare e limiti di spesa. L'IA propone, lo staff approva.
async function contestoPubblicita() {
  if (!(await aggiunte()).includes('pubblicita')) return {}
  const { data: imp } = await db.from('mkt_impostazioni').select('chiave, valore').in('chiave', ['pubblicita_tetto_mese', 'pubblicita_budget_giorno_max', 'pubblicita_ia_proposte'])
  const v = Object.fromEntries((imp || []).map(r => [r.chiave, r.valore]))
  const { data: richieste } = await db.from('mkt_richieste_ia').select('canale').eq('tipo', 'annunci_pubblicita').in('stato', ['in_coda', 'in_corso'])
  const chieste = (richieste || []).map(r => r.canale).filter(Boolean)
  const { data: campagne } = await db.from('mkt_campagne_pubblicita').select('id, nome, piattaforma, obiettivo, pubblico, pubblico_scelto, lingue, budget_giorno, dal, al, link_destinazione, stato')
    .in('stato', ['bozza', 'rifiutata', 'errore'])
  const { data: risultati } = await db.from('mkt_campagne_pubblicita').select('nome, piattaforma, obiettivo, spesa_reale, impressioni, click, dal, al')
    .in('stato', ['attiva', 'in_pausa', 'finita']).order('created_at', { ascending: false }).limit(10)
  const { data: account } = await db.from('mkt_account_pubblicita').select('piattaforma, collegato, automatico, valuta')
  const { data: spesa } = await db.rpc('mkt_pubblicita_spesa_mese')
  return {
    pubblicita: {
      proposte_settimanali: v.pubblicita_ia_proposte !== 'no',
      tetto_mese: Number(v.pubblicita_tetto_mese) || null, budget_giorno_massimo: Number(v.pubblicita_budget_giorno_max) || null, spesa_del_mese: spesa || 0,
      account: account || [],
      // campagne create dallo staff (o rimandate) a cui mancano gli annunci: quelle in «chieste» hanno la precedenza
      campagne_da_completare: (campagne || []).map(c => ({ ...c, chiesta: chieste.includes(c.id) })),
      risultati_recenti: risultati || [],
      // annunci: [{ campagna_id, lingua, titolo (max 40), testo (max 300), invito_azione: LEARN_MORE|SIGN_UP|SHOP_NOW|CONTACT_US|DOWNLOAD, formato: 1x1|4x5|9x16, immagine_url?, foto? }]
      //   foto: la scena IN INGLESE per l'immagine dell'annuncio creata con l'IA (solo se immagini_ia.modo non è «gratuite»)
      //   2-3 annunci per campagna e per lingua della campagna (varianti diverse da confrontare)
      // campagne_pubblicita: al massimo 1 nuova proposta a settimana se proposte_settimanali, con budget_giorno entro i limiti:
      //   [{ nome, piattaforma: meta|linkedin|google|tiktok, obiettivo: traffico|iscrizioni|vendite|notorieta|interazioni, pubblico (età, zona, interessi),
      //      pubblico_scelto: principale|secondo, lingue: [...], budget_giorno, dal, al (date), link_destinazione, perche (1 frase), annunci: [ come sopra, senza campagna_id ] }]
      // Tutto entra «da approvare»: non spende niente finché lo staff non approva.
    },
  }
}

async function paroleVietate(): Promise<string[]> {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'parole_vietate').single()
  return (data?.valore || '').split(',').map((s: string) => s.trim().toLowerCase()).filter(Boolean)
}

// Rischio di un post per l'approvazione automatica: «basso» solo se l'IA lo dice E il testo non contiene
// prezzi, sconti, offerte, promesse, percentuali o cifre con valuta, né parole vietate. Altrimenti «alto» (serve l'approvazione).
const SEGNALI_RISCHIO = /\d+([.,]\d+)?\s?(%|€|\$|£|eur\b|euro|chf|usd)|gratis|gratuit|scont|offert|promo|coupon|garantit|garanzia|prezz|costa\b|risultat[io] (sicur|garantit)|guadagn|guari|cura\b|miracol|ultim[ie] post|solo oggi/i
function rischioDi(testo: string, dichiarato: unknown, vietate: string[]): 'basso' | 'alto' {
  if (dichiarato !== 'basso') return 'alto'
  const t = (testo || '').toLowerCase()
  if (SEGNALI_RISCHIO.test(t) || vietate.some(v => v && t.includes(v))) return 'alto'
  return 'basso'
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

// Contesto completo (quello che il GET restituisce): lo legge ogni passo del team
async function contestoCompleto(): Promise<any> {
  const [{ data: imp }, { data: articoli }, { data: canali }, { data: inCoda }] = await Promise.all([
    db.from('mkt_impostazioni').select('chiave, valore').in('chiave', ['linee_editoriali', 'linee_editoriali_pro', 'parole_vietate', 'piano_settimana']),
    db.from('mkt_articoli_blog').select('titolo, slug, lingua, stato, categoria, pubblicato_il, programmato_il, pubblico')
      .eq('lingua', LP()).neq('stato', 'scartato').order('created_at', { ascending: false }).limit(80),
    db.from('mkt_canali_social').select('canale, pubblico, profilo, collegato, lingue'),
    db.from('mkt_post_social').select('canale, programmato_il, pubblico').in('stato', ['da_approvare', 'programmato']).gte('programmato_il', new Date().toISOString()),
  ])
  const ia = await impostazioniIa()
  const iaPro = await impostazioniIa('marketing_ia_pro')
  const reg = await regole()
  const unaAttiva = ia.attivo || iaPro.attivo
  const [numeri, contenuti, google, { data: piani }] = unaAttiva ? await Promise.all([
    db.rpc('mkt_numeri_settimane', { p_settimane: 8 }).then(r => r.data),
    risultatiContenuti(),
    datiGoogle(),
    db.from('mkt_marketing_piani').select('settimana, pubblico, stato, analisi, strategia, voci').order('settimana', { ascending: false }).limit(12),
  ]) : [null, null, null, { data: null }]
  return ({
    oggi: new Date().toISOString(),
    // Lingue attive: la prima è la principale (articoli e newsletter in tutte; social nelle lingue del canale)
    lingue: LINGUE,
    // modalita "ia" (automatico): l'IA decide argomenti, canali, giorni e orari; "manuale": l'IA non scrive niente per quel pubblico (fa tutto Antonio Nocera)
    // limiti.post_canale = { facebook, instagram, linkedin, tiktok }: post al giorno su ciascun social (se manca vale post_giorno; 0 = niente post lì)
    modalita: ia.attivo ? 'ia' : 'manuale',
    marketing_ia: ia,
    // Lo stesso per il pubblico Academy (pubblico «secondo»): interruttore, obiettivi, limiti (anche post_settimana per canale), note
    modalita_pro: iaPro.attivo ? 'ia' : 'manuale',
    marketing_ia_pro: iaPro,
    // Di cosa si occupa l'IA: social, blog e newsletter spenti qui non si preparano (li fa il proprietario a mano)
    ia_ambito: await ambitoIa(),
    // Agente IA: ruoli accesi (un ruolo spento non si prepara) e ricerca di gruppi nuovi (gruppi_proposti solo se da_fare).
    // marketing_ia.regole e marketing_ia_pro.regole: regole fisse del proprietario, valgono SEMPRE; note: istruzioni solo per la prossima settimana
    ia_ruoli: await ruoliIa(),
    gruppi_ricerca: await ricercaGruppi(),
    // Regole tra i due pubblici: mai un post per il pubblico Imprenditori (principale) e uno per il pubblico Academy (secondo) a meno di distanza_minima_ore (qualsiasi social);
    // se si può, non lo stesso social nello stesso giorno; il pubblico Academy pubblica al massimo quota_secondo × i post del pubblico Imprenditori (1 = uguale, 0,5 = metà, 0,33 = un terzo)
    regola_due_pubblici: { distanza_minima_ore: reg.ore, evita_stesso_social_stesso_giorno: true, quota_secondo: Math.round(reg.quota * 100) / 100 },
    // Ogni lista della newsletter esce ogni newsletter_ogni_giorni giorni (7 settimanale, 14 ogni 2 settimane, 30 mensile)
    newsletter_ogni_giorni: reg.giorni,
    // Calendario unico: { blog|newsletter|facebook|instagram|tiktok|linkedin|telegram: { "1".."7": ["HH:MM" (Imprenditori) | "HH:MM|pro" (Academy), ...] } }, 1 = lunedì, ora del fuso Europe/Zurich
    // Orari migliori imparati dai numeri dei post: per «canale:pubblico» → celle (giorno 1-7 × fascia di 2 ore, indice 1 = nella media) e le 3 migliori
    orari_migliori: (await db.rpc('mkt_orari_migliori')).data || {},
    // 1 post su 5 in un orario da provare (fascia con meno di 3 post misurati), segnato con prova: true; gli altri nelle fasce migliori
    regola_prove: { quota_prova: 0.2, post_minimi_per_fascia: 3 },
    // Cosa funziona oltre agli orari: per «canale:pubblico» → formati (stile), toni e argomenti (categoria dell'articolo) con post e indice
    cosa_funziona: (await db.rpc('mkt_cosa_funziona')).data || {},
    piano_settimana: (() => { try { return JSON.parse(imp?.find(x => x.chiave === 'piano_settimana')?.valore || 'null') } catch { return null } })(),
    risultati: unaAttiva ? { settimane: numeri, contenuti, google } : null,
    piani_precedenti: piani,
    // Gruppi e community approvati (Facebook, Telegram, WhatsApp…): per ogni articolo nuovo un post di presentazione nella lingua del gruppo
    gruppi_community: (await db.from('mkt_gruppi_community').select('id, pubblico, piattaforma, nome, lingua, luogo, regole, stato, post_settimana, collegato, telegram_tipo').in('stato', ['approvato', 'nostro'])).data || [],
    // Tutti i gruppi già noti (anche scartati): per non riproporli nella ricerca settimanale
    // Post per i gruppi già in calendario (da approvare o da pubblicare), per non fare doppioni
    post_gruppi_in_calendario: ((await db.from('mkt_post_gruppi').select('gruppo_id, dal, stato').in('stato', ['da_approvare', 'da_pubblicare']).gte('dal', new Date(Date.now() - 864e5).toISOString())).data || []),
    gruppi_gia_noti: ((await db.from('mkt_gruppi_community').select('link, piattaforma, stato')).data || []).map((g: any) => g.link),
    // Newsletter per argomento: ogni lista esce ogni newsletter_ogni_giorni giorni, a turno. Prepara (campo newsletter = elenco, ognuna con «lista»)
    // quelle con da_preparare = true, partendo da chi aspetta da più tempo, mai due nella stessa settimana se si può (almeno 4 giorni tra una e l'altra)
    liste_newsletter: await (async () => {
      const { data: ls } = await db.from('mkt_liste_newsletter').select('codice, nome, descrizione').eq('attiva', true).order('ordine')
      const { data: cs } = await db.from('mkt_campagne_email').select('lista, programmata_il').not('lista', 'is', null).neq('stato', 'scartata').order('programmata_il', { ascending: false })
      return (ls || []).map((l: any) => {
        const ultima = (cs || []).find((c: any) => c.lista === l.codice)?.programmata_il || null
        const minima = ultima ? new Date(new Date(ultima).getTime() + reg.giorni * 864e5) : new Date()
        return { ...l, ultima, data_minima: minima.toISOString(), da_preparare: minima.getTime() < Date.now() + 7 * 864e5 }
      })
    })(),
    linee_editoriali_pro: imp?.find(x => x.chiave === 'linee_editoriali_pro')?.valore || null,
    linee_editoriali: imp?.find(x => x.chiave === 'linee_editoriali')?.valore || null,
    parole_vietate: imp?.find(x => x.chiave === 'parole_vietate')?.valore || '',
    articoli_esistenti: articoli,
    // Un rigo per social e pubblico. Con profili_pubblico_2 = «propri» i post del pubblico Academy escono sui righi con pubblico «secondo»
    // (solo dove sono collegati); con «stessi» escono sui profili del pubblico Imprenditori
    canali,
    profili_pubblico_2: await profiliSecondo(),
    // Domanda D9: per_social = un profilo per social (profilo «tutte», pubblica nelle sue lingue); per_lingua = un profilo per ogni lingua
    // (profilo = codice della lingua): un post esce solo se il profilo della sua lingua è collegato
    profili_social: await profiliSocial(),
    // Lingue in cui scrivere per il pubblico Academy (domanda C5): solo la principale oppure tutte le lingue attive
    lingue_pubblico_2: (await secondoSoloPrincipale()) ? [LP()] : LINGUE,
    // Frasi del giorno (solo se attive, domanda D7): fino a 60 giorni dell'anno che viene ancora da scrivere e le ultime frasi, per non ripetersi
    frasi_del_giorno: await contestoFrasi(),
    post_gia_in_calendario: inCoda,
    // Da dove arriva chi si iscrive e chi paga (ultimi 90 giorni)
    chi_paga: (await db.rpc('mkt_chi_paga', { p_giorni: 90 })).data || null,
    // I NOSTRI gruppi Telegram e Facebook (aperti a tutti): ogni settimana, per ogni canale social collegato, 1 post che invita a entrare
    // in uno di questi gruppi, nella lingua del gruppo. Nel campo link del post usa link_social.
    nostri_gruppi: (((await db.from('mkt_gruppi_community').select('nome, piattaforma, lingua, luogo, telegram_tipo, codice, link').eq('stato', 'nostro').eq('pubblico', 'principale').in('piattaforma', ['telegram', 'facebook'])).data) || [])
      .map((g: any) => ({ ...g, link_social: g.link })),
    // Chi siamo e i due pubblici, in breve
    pubblici: { principale: 'Imprenditori: imprenditori e aspiranti imprenditori con un’idea o un’attività da rilanciare che vogliono metodo, non motivazione vuota; devono iscriversi alla newsletter o proporre il loro progetto', secondo: 'Academy: chi vuole imparare a costruire un’impresa con i corsi dell’Academy; deve lasciare l’email e iscriversi all’Academy, pagina /academy' },
    ...(await contestoGrafica()),
    ...(await contestoSecondo()),
    ...(await contestoPubblicita()),
  })
}

// Salvataggio dei contenuti (piano, articoli, post, newsletter, post per i gruppi, annunci, frasi): tutto entra «da approvare»
async function salva(body: any): Promise<Response> {
  // Chiusura di una richiesta del pannello: { richiesta_id, errore } se non si è potuto fare; con i post, si chiude da sola alla fine
  const richiestaId: string | null = body.richiesta_id || null
  // Seguito di un giro dell'IA interna (mkt-ia): i passi dopo il primo si agganciano al piano già salvato e non lo rimandano
  const giro: { piano_id?: string | null; piano_pro_id?: string | null } | null = body.giro_ia && typeof body.giro_ia === 'object' ? body.giro_ia : null
  // «aiuto_post»: un solo post chiesto a mano dal Calendario; social, pubblico, orario e lingua sono quelli scelti nel pannello
  const richiesta: any = richiestaId ? (await db.from('mkt_richieste_ia').select('tipo, canale, pubblico, dati').eq('id', richiestaId).maybeSingle()).data : null
  const aiuto = richiesta?.tipo === 'aiuto_post' || (richiesta?.tipo === 'su_richiesta' && (richiesta?.dati?.cosa || 'post') === 'post' && !!richiesta?.canale)
  // Dal motore dei passi: il lavoro che li ha prodotti, la revisione del Brand Controller, «Esegui ora» in Manuale (vale come richiesta a mano)
  const lavoroId: string | null = body.lavoro_contenuti || null
  const revisioneIniziale: string | null = body.revisione_iniziale === 'attesa' ? 'attesa' : null
  const aMano = !!richiestaId || body.manuale === true
  if (richiestaId && body.errore) {
    await db.from('mkt_richieste_ia').update({ stato: 'errore', esito: String(body.errore).slice(0, 500), fatta_il: new Date().toISOString() }).eq('id', richiestaId)
    return risposta({ ok: true })
  }

  // Frasi del giorno (richiesta «frasi»): { richiesta_id, frasi: [{ giorno_anno, testo, traduzioni: { <lingua>: testo } }] }
  // Si salvano solo i giorni «da scrivere»: vuoti, o con una frase già uscita l'anno scorso. Una frase corretta dallo staff non si tocca mai.
  if (Array.isArray(body.frasi)) {
    const vietateF = await paroleVietate()
    const { data: mancanti } = await db.rpc('mkt_frasi_mancanti', { p_giorni: 365 })
    const vuoti = new Set<number>((mancanti || []) as number[])
    const errori: string[] = []
    const righe: any[] = []
    for (const [i, f] of body.frasi.entries()) {
      const id = `frase ${i + 1}`, g = Number(f?.giorno_anno), t = String(f?.testo || '').trim()
      if (!Number.isInteger(g) || g < 1 || g > 366) { errori.push(`${id}: giorno_anno deve essere un numero da 1 a 366`); continue }
      if (!vuoti.has(g)) continue // giorno già coperto (o corretto a mano): si ignora
      if (t.length < 10 || t.length > 240) errori.push(`${id}: il testo deve avere tra 10 e 240 caratteri`)
      const trad: Record<string, string> = {}
      for (const l of LINGUE.slice(1)) {
        const x = String(f?.traduzioni?.[l] || '').trim()
        if (!x) errori.push(`${id}: manca la traduzione in ${l}`)
        else trad[l] = x.slice(0, 280)
      }
      for (const v of vietateF) if (v && (t + ' ' + Object.values(trad).join(' ')).toLowerCase().includes(v)) errori.push(`${id}: parola vietata «${v}»`)
      if (/https?:\/\/|<[^>]+>/i.test(t)) errori.push(`${id}: niente link né HTML`)
      righe.push({ giorno_anno: g, testo: t, traduzioni: trad, categoria: f?.categoria ? String(f.categoria).slice(0, 40) : null, attiva: true, scritta_il: new Date().toISOString(), a_mano: false, approvata: false, approvata_il: null })
    }
    if (errori.length) return risposta({ ok: false, errori }, 422)
    if (righe.length) {
      const { error } = await db.from('mkt_frasi').upsert(righe, { onConflict: 'giorno_anno' })
      if (error) return risposta({ ok: false, errori: [error.message] }, 400)
    }
    if (richiestaId) await db.from('mkt_richieste_ia').update({ stato: 'fatta', fatta_il: new Date().toISOString(), esito: `${righe.length} frasi del giorno scritte` }).eq('id', richiestaId)
    return risposta({ ok: true, frasi: righe.length })
  }
  // Ciò che non è dato all'IA (ia_ambito) si scarta: quel canale lo gestisce il proprietario a mano
  const ambito = await ambitoIa()
  const articoli: any[] = ambito.blog === false && !aMano ? [] : body.articoli || []
  const post: any[] = aiuto
    ? (body.post || []).slice(0, 1).map((x: any) => ({ ...x, canale: richiesta.canale, pubblico: richiesta.pubblico, programmato_il: richiesta.dati?.quando || x.programmato_il, lingua: richiesta.dati?.lingua || x.lingua }))
    : (body.post || []).filter((x: any) => aMano || ambito[x?.canale] !== false)
  if (!articoli.length) for (const x of [...post, ...(body.post_gruppi || [])]) if (x && x.gruppo) { delete x.gruppo }
  if (aiuto && !post.length) return risposta({ ok: false, errori: ['manca il post richiesto (campo "post" con un post)'] }, 422)
  // newsletter: un oggetto o un elenco, una per lista (liste_newsletter)
  const newsletters: any[] = ambito.newsletter === false && !aMano ? [] : (Array.isArray(body.newsletter) ? body.newsletter : body.newsletter ? [body.newsletter] : []).filter(Boolean)
  const newsletter: any = newsletters[0] || null
  const piano: any = body.piano || null
  const pianoPro: any = body.piano_pro || null
  const postGruppi: any[] = body.post_gruppi || []
  const newsletterPro: any = ambito.newsletter === false && !aMano ? null : body.newsletter_pro || null
  const campagneNuove: any[] = Array.isArray(body.campagne_pubblicita) ? body.campagne_pubblicita : []
  const annunci: any[] = Array.isArray(body.annunci) ? body.annunci : []

  // Gruppi proposti dalla ricerca settimanale (Telegram, Facebook, WhatsApp…): solo nuovi, mai doppioni
  let nProposti = 0
  // la ricerca di gruppi nuovi è fatta (anche se non ha trovato niente): si conta da adesso per la prossima
  if (Array.isArray(body.gruppi_proposti) && (await ricercaGruppi()).da_fare) {
    await db.from('mkt_impostazioni').upsert([
      { chiave: 'ia_gruppi_cercati_il', valore: new Date().toISOString(), aggiornato_il: new Date().toISOString() },
      { chiave: 'ia_gruppi_forza', valore: 'no', aggiornato_il: new Date().toISOString() },
    ])
  }
  if (Array.isArray(body.gruppi_proposti) && body.gruppi_proposti.length) {
    const { data: noti } = await db.from('mkt_gruppi_community').select('link')
    const gia = new Set((noti || []).map((g: any) => String(g.link).toLowerCase().replace(/\/+$/, '')))
    const PIATT = ['facebook', 'telegram', 'whatsapp', 'vk', 'ok', 'reddit', 'linkedin', 'altro']
    const righe = body.gruppi_proposti.filter((g: any) => g?.nome && /^https?:\/\//.test(g?.link || '') && !gia.has(String(g.link).toLowerCase().replace(/\/+$/, '')))
      .slice(0, 40).map((g: any) => ({
        piattaforma: PIATT.includes(g.piattaforma) ? g.piattaforma : 'altro', nome: String(g.nome).slice(0, 150), link: String(g.link).slice(0, 300),
        lingua: String(g.lingua || LP()).slice(0, 5), luogo: g.luogo ? String(g.luogo).slice(0, 80) : null, iscritti: Number.isFinite(Number(g.iscritti)) && g.iscritti !== null && g.iscritti !== '' ? Math.round(Number(g.iscritti)) : null,
        privacy: g.privacy === 'pubblico' ? 'pubblico' : 'privato', note: g.note ? String(g.note).slice(0, 500) : null, stato: 'proposto', proposto_da: 'ia',
        pubblico: g.pubblico === 'secondo' ? 'secondo' : 'principale',
      }))
    if (righe.length) {
      const { error } = await db.from('mkt_gruppi_community').insert(righe)
      if (error) return risposta({ ok: false, errori: [error.message] }, 400)
    }
    nProposti = righe.length
    if (!body.articoli?.length && !body.post?.length && !body.newsletter && !body.post_gruppi?.length && !body.piano && !body.piano_pro && !body.newsletter_pro && !campagneNuove.length && !annunci.length) return risposta({ ok: true, gruppi_proposti: nProposti })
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
    if (HTML_VIETATO.test(a.contenuto || '')) errori.push(`${id}: HTML non ammesso (script, iframe, eventi, link javascript:, meta, form…)`)
  }
  // Domanda C5: il secondo pubblico scrive solo nella lingua principale (impostazione secondo_solo_lingua_principale)
  const soloLP2 = await secondoSoloPrincipale()
  if (soloLP2) {
    for (const [i, a] of articoli.entries()) if (a.pubblico === 'secondo' && a.lingua !== LP()) errori.push(`articolo ${i + 1} (${a.gruppo}/${a.lingua}): il pubblico secondo scrive solo in ${LP()}`)
    for (const [i, p] of post.entries()) if (p.pubblico === 'secondo' && p.lingua !== LP()) errori.push(`post ${i + 1} (${p.canale}/${p.lingua}): il pubblico secondo scrive solo in ${LP()}`)
  }
  const gruppiIt = new Set(articoli.filter(a => a.lingua === LINGUE[0]).map(a => a.gruppo))
  for (const g of new Set(articoli.map(a => a.gruppo))) if (!gruppiIt.has(g)) errori.push(`gruppo ${g}: manca la versione nella lingua principale (${LINGUE[0]})`)
  for (const [i, p] of post.entries()) {
    const id = `post ${i + 1} (${p.canale}/${p.lingua})`
    if (!CANALI.includes(p.canale) || !LINGUE.includes(p.lingua) || !p.testo || !p.programmato_il) errori.push(`${id}: mancano canale, lingua, testo o programmato_il`)
    if (p.testo) errori.push(...controlla(p.testo, vietate, 40, LIMITI[p.canale] || 2000, id))
    const stileOk = ['foto', 'volto', 'carosello', 'citazione'].includes(p.stile)
    if (!stileOk && ['instagram', 'tiktok'].includes(p.canale) && !p.immagine_url && !p.immagini?.length) errori.push(`${id}: manca stile (foto, volto, carosello o citazione)`)
    if (p.stile && !stileOk) errori.push(`${id}: stile sconosciuto «${p.stile}»`)
    if (['foto', 'carosello'].includes(p.stile) && !String(p.foto_cerca || '').trim()) errori.push(`${id}: per lo stile ${p.stile} serve foto_cerca (parole in inglese che descrivono la scena)`)
    if (stileOk && !String(p.titolo_immagine || '').trim()) errori.push(`${id}: manca titolo_immagine`)
    if (p.titolo_immagine && p.titolo_immagine.length > 120) errori.push(`${id}: titolo_immagine oltre 120 caratteri`)
    if (p.stile === 'carosello' && (!Array.isArray(p.slide) || p.slide.length < 3 || p.slide.length > 8)) errori.push(`${id}: il carosello vuole da 3 a 8 slide { titolo, testo }`)
    if (p.tono && !['serio', 'neutro', 'positivo'].includes(p.tono)) errori.push(`${id}: tono deve essere serio, neutro o positivo`)
    if (p.pubblico && !['principale', 'secondo'].includes(p.pubblico)) errori.push(`${id}: pubblico deve essere principale o secondo`)
    if (p.gruppo && !gruppiIt.has(p.gruppo) && !p.articolo_slug) errori.push(`${id}: gruppo ${p.gruppo} non presente tra gli articoli inviati`)
    if (p.link && !String(p.link).startsWith(SITO + '/') && !/^https:\/\/(t\.me|(www\.)?facebook\.com)\//.test(String(p.link))) errori.push(`${id}: il link deve essere una pagina di ${SITO} o il link di uno dei nostri gruppi (link_social di nostri_gruppi)`)
  }
  if (newsletterPro) {
    if (!newsletterPro.oggetto?.[LP()] || !newsletterPro.contenuto?.[LP()] || !newsletterPro.programmata_il) errori.push(`newsletter_pro: servono oggetto.${LP()}, contenuto.${LP()} e programmata_il`)
    for (const l of LINGUE) if (newsletterPro.contenuto?.[l]) errori.push(...controlla(newsletterPro.contenuto[l], vietate, 300, 20000, `newsletter_pro (${l})`))
    if (HTML_VIETATO.test(JSON.stringify(newsletterPro.contenuto || {}))) errori.push('newsletter_pro: HTML non ammesso (script, iframe, eventi, link javascript:, meta, form…)')
  }
  // Pubblicità: annunci e campagne proposte (entrano «da approvare», non spendono niente)
  const AZIONI = ['LEARN_MORE', 'SIGN_UP', 'SHOP_NOW', 'CONTACT_US', 'DOWNLOAD']
  const controllaAnnuncio = (a: any, cosa: string) => {
    if (!a?.testo) errori.push(`${cosa}: manca il testo`)
    else errori.push(...controlla(`${a.titolo || ''} ${a.testo}`, vietate, 20, 340, cosa))
    if (a?.lingua && !LINGUE.includes(a.lingua)) errori.push(`${cosa}: lingua ${a.lingua} non attiva`)
    if (a?.invito_azione && !AZIONI.includes(a.invito_azione)) errori.push(`${cosa}: invito_azione non valido`)
  }
  for (const [i, a] of annunci.entries()) { if (!a.campagna_id) errori.push(`annuncio ${i + 1}: manca campagna_id`); controllaAnnuncio(a, `annuncio ${i + 1}`) }
  if (campagneNuove.length) {
    const { data: lim } = await db.from('mkt_impostazioni').select('valore').eq('chiave', 'pubblicita_budget_giorno_max').maybeSingle()
    const max = Number(lim?.valore) || 0
    for (const [i, c] of campagneNuove.entries()) {
      if (!c.nome || !c.piattaforma || !Number(c.budget_giorno)) errori.push(`campagna ${i + 1}: servono nome, piattaforma e budget_giorno`)
      if (max && Number(c.budget_giorno) > max) errori.push(`campagna ${i + 1}: budget_giorno ${c.budget_giorno} oltre il massimo ${max}`)
      if (!Array.isArray(c.annunci) || !c.annunci.length) errori.push(`campagna ${i + 1}: servono gli annunci`)
      for (const [k, a] of (c.annunci || []).entries()) controllaAnnuncio(a, `campagna ${i + 1}, annuncio ${k + 1}`)
    }
  }
  const listeOk = new Set(((await db.from('mkt_liste_newsletter').select('codice').eq('attiva', true)).data || []).map((x: any) => x.codice))
  // Ritmo della newsletter scelto all'installazione (domanda D5, impostazione newsletter_ritmo): ogni lista esce al massimo ogni «giorni» giorni
  const ritmoNl = newsletters.length ? await regole() : null
  const ultimeNl: Record<string, number> = {}
  if (ritmoNl) {
    const { data: cs } = await db.from('mkt_campagne_email').select('lista, programmata_il').not('lista', 'is', null).neq('stato', 'scartata').neq('destinatari', 'contatti_secondo')
    for (const c of cs || []) { const t = new Date(c.programmata_il).getTime(); if (c.programmata_il && !(ultimeNl[c.lista] >= t)) ultimeNl[c.lista] = t }
  }
  const nuoveNl: Record<string, number[]> = {}
  for (const [i, nl] of newsletters.entries()) {
    const id = `newsletter ${i + 1}${nl.lista ? ` (${nl.lista})` : ''}`
    if (!nl.oggetto?.[LP()] || !nl.contenuto?.[LP()] || !nl.programmata_il) errori.push(`${id}: servono oggetto.${LP()}, contenuto.${LP()} e programmata_il`)
    if (listeOk.size && !listeOk.has(nl.lista)) errori.push(`${id}: lista mancante o sconosciuta (una di: ${[...listeOk].join(', ')})`)
    if (ritmoNl && nl.lista && nl.programmata_il) {
      // un giorno di tolleranza: l'orario può spostarsi di qualche ora rispetto alla newsletter prima
      const t = new Date(nl.programmata_il).getTime(), minimo = (ritmoNl.giorni - 1) * 864e5
      const vicine = [ultimeNl[nl.lista], ...(nuoveNl[nl.lista] || [])].filter(x => x !== undefined && Math.abs(t - (x as number)) < minimo)
      if (vicine.length) errori.push(`${id}: la lista ${nl.lista} esce ogni ${ritmoNl.giorni} giorni (ritmo ${ritmoNl.ritmo}): esce troppo presto dopo la precedente, guarda data_minima in liste_newsletter`)
      ;(nuoveNl[nl.lista] ||= []).push(t)
    }
    for (const l of LINGUE) if (nl.contenuto?.[l]) errori.push(...controlla(nl.contenuto[l], vietate, 300, 20000, `${id} (${l})`))
    if (HTML_VIETATO.test(JSON.stringify(nl.contenuto || {}))) errori.push(`${id}: HTML non ammesso (script, iframe, eventi, link javascript:, meta, form…)`)
  }
  // Niente post su social non collegati: non uscirebbero mai
  if (post.length) {
    const { data: cs } = await db.from('mkt_canali_social').select('canale, pubblico, profilo, collegato, lingue')
    const propri = (await profiliSecondo()) === 'propri'
    const perLingua = (await profiliSocial()) === 'per_lingua'
    const ok = new Set((cs || []).filter((c: any) => c.collegato).map((c: any) => `${c.canale}|${c.pubblico || 'principale'}|${c.profilo || 'tutte'}`))
    // Un profilo per social pubblica solo nelle sue lingue (Canali social → Lingue pubblicate): un post in un'altra lingua non uscirebbe mai
    if (!perLingua) for (const [i, p] of post.entries()) {
      const c = (cs || []).find((x: any) => x.collegato && x.canale === p.canale && x.pubblico === (propri && p.pubblico === 'secondo' ? 'secondo' : 'principale') && (x.profilo || 'tutte') === 'tutte')
      if (c && Array.isArray(c.lingue) && !c.lingue.includes(p.lingua)) errori.push(`post ${i + 1} (${p.canale}/${p.lingua}): questo profilo pubblica solo in ${c.lingue.join(', ')} (vedi canali, campo lingue)`)
    }
    const serve = new Set(post.map(p => `${p.canale}|${propri && p.pubblico === 'secondo' ? 'secondo' : 'principale'}|${perLingua ? p.lingua : 'tutte'}`))
    for (const k of serve) if (!ok.has(k)) {
      const [c, pr, pl] = k.split('|')
      const dove = `${c}${pl !== 'tutte' ? ` in ${pl}` : ''}`
      errori.push(pr === 'secondo' ? `post su ${dove} per il secondo pubblico: il suo profilo non è collegato, togli questi post` : `post su ${dove}: il profilo non è collegato, togli questi post`)
    }
  }
  // Il piano: perché questi contenuti, in questi canali, in questi giorni
  // Post per i gruppi e le community
  const { data: gruppiOk } = postGruppi.length
    ? await db.from('mkt_gruppi_community').select('id, lingua, codice, piattaforma').in('stato', ['approvato', 'nostro']).in('id', [...new Set(postGruppi.map(x => x.gruppo_id))])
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

  // Ogni contenuto ha il suo pubblico: principale (di base) o secondo (aggiunta «secondo pubblico»)
  const pub = (x: any) => (x?.pubblico === 'secondo' ? 'secondo' : 'principale')
  for (const a of articoli) if (a.pubblico && !['principale', 'secondo'].includes(a.pubblico)) errori.push(`articolo ${a.gruppo}: pubblico deve essere principale o secondo`)
  const artPro = articoli.filter(a => pub(a) === 'secondo'), artCli = articoli.filter(a => pub(a) === 'principale')
  const postPro = post.filter(p => pub(p) === 'secondo'), postCli = post.filter(p => pub(p) === 'principale')
  const haCli = artCli.length || postCli.length || newsletter, haPro = artPro.length || postPro.length || newsletterPro

  // Piano e limiti solo per il pubblico in cui decide l'IA (con il calendario non servono)
  const controllaPiano = (pi: any, nome: string) => {
    if (!pi || !pi.analisi || !pi.strategia || !Array.isArray(pi.voci) || !pi.voci.length) errori.push(`${nome}: servono analisi, strategia e voci`)
    for (const [i, v] of (pi?.voci || []).entries()) if (!v.tipo || !v.quando || !v.argomento || !v.motivo) errori.push(`${nome}, voce ${i + 1}: servono tipo, quando, argomento e motivo`)
  }
  if (ia.attivo && !richiestaId && !giro && haCli) controllaPiano(piano, 'piano')
  if (iaPro.attivo && !richiestaId && !giro && haPro) controllaPiano(pianoPro, 'piano_pro')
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
  if (ia.attivo) controllaLimiti(ia.limiti || {}, artCli, postCli, newsletter, 'principale')
  if (iaPro.attivo) controllaLimiti(iaPro.limiti || {}, artPro, postPro, newsletterPro, 'secondo')
  // Il secondo pubblico pubblica meno: al massimo la quota scelta dei post del pubblico principale (contati sulla settimana, tutti i social)
  const reg = await regole()
  if (postPro.length && postCli.length && postPro.length > Math.ceil(postCli.length * reg.quota)) errori.push(`troppi post per il secondo pubblico: ${postPro.length}, al massimo ${Math.ceil(postCli.length * reg.quota)} (${reg.quota_testo === 'uguale' ? 'quanti' : reg.quota_testo === 'terzo' ? 'un terzo di' : 'la metà di'} quelli per il principale, che sono ${postCli.length})`)
  // Mai un post per il pubblico principale e uno per il secondo a meno della distanza scelta, su qualsiasi social (anche con quelli già in calendario)
  if (post.length && reg.ore > 0) {
    const { data: gia } = await db.from('mkt_post_social').select('canale, programmato_il, pubblico').in('stato', ['da_approvare', 'programmato']).gte('programmato_il', new Date(Date.now() - reg.ore * 36e5).toISOString())
    const tutti = [...(gia || []).map((x: any) => ({ ...x, gia: true })), ...post]
    const ore2 = reg.ore * 36e5
    for (const [i, p] of post.entries()) {
      const t = new Date(p.programmato_il).getTime()
      const vicino = tutti.find(x => x !== p && pub(x) !== pub(p) && Math.abs(new Date(x.programmato_il).getTime() - t) < ore2)
      if (vicino) errori.push(`post ${i + 1} (${p.canale} ${p.programmato_il}, ${pub(p)}): c'è un post per ${pub(vicino)} su ${vicino.canale} alle ${vicino.programmato_il}${vicino.gia ? ' (già in calendario)' : ''}: tra i due pubblici servono almeno ${reg.ore} ore`)
    }
  }
  // Manuale (interruttore spento): l'IA non scrive niente per quel pubblico, salvo una richiesta fatta a mano dal pannello
  if (!aMano) {
    if (haCli && !ia.attivo) errori.push('il pubblico principale è in manuale: l\'IA non deve preparare contenuti per lui')
    if (haPro && !iaPro.attivo) errori.push('il secondo pubblico è in manuale: l\'IA non deve preparare contenuti per lui')
    if (postGruppi.length && !ia.attivo && !iaPro.attivo) errori.push('marketing in manuale: niente post per i gruppi')
  }
  if (errori.length) return risposta({ ok: false, errori }, 422)

  // Il piano è per la SETTIMANA SUCCESSIVA (compito settimanale): si salva con il suo lunedì, così il pannello lo mette
  // accanto ai numeri della settimana in cui escono i contenuti (non di quella in cui è stato scritto)
  const lunedi = (() => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Zurich' })); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 7); return d.toISOString().slice(0, 10) })()
  let pianoId: string | null = giro?.piano_id || null, pianoProId: string | null = giro?.piano_pro_id || null
  const salvaPiano = async (pi: any, imp: any, pubblico: string) => {
    // le istruzioni della settimana (note) restano nel percorso di questo piano e poi si svuotano: valgono una volta
    const note = String(imp.note || '').trim() || null
    const { data, error } = await db.from('mkt_marketing_piani').insert({
      settimana: lunedi, pubblico, analisi: pi.analisi, strategia: pi.strategia, obiettivi: imp.obiettivi || null, voci: pi.voci, istruzioni: note,
    }).select('id').single()
    if (error) throw new Error(error.message)
    if (note) {
      const chiave = pubblico === 'secondo' ? 'marketing_ia_pro' : 'marketing_ia'
      const { data: ora } = await db.from('mkt_impostazioni').select('valore').eq('chiave', chiave).maybeSingle()
      try {
        const v = JSON.parse(ora?.valore || '{}')
        if (String(v.note || '').trim() === note) await db.from('mkt_impostazioni').update({ valore: JSON.stringify({ ...v, note: '' }), aggiornato_il: new Date().toISOString() }).eq('chiave', chiave)
      } catch { /* impostazione illeggibile: la nota resta */ }
    }
    return data.id as string
  }
  try {
    if (ia.attivo && piano) pianoId = await salvaPiano(piano, ia, 'principale')
    if (iaPro.attivo && pianoPro) pianoProId = await salvaPiano(pianoPro, iaPro, 'secondo')
  } catch (e) { return risposta({ ok: false, errori: [(e as Error).message] }, 400) }
  const pianoDi = (x: any) => (pub(x) === 'secondo' ? pianoProId : pianoId)

  // 2. Articoli: un gruppo_id per gruppo, la versione nella lingua principale fa da riferimento per i post
  const gruppoId: Record<string, string> = {}
  const idItaliano: Record<string, string> = {}
  for (const g of new Set(articoli.map(a => a.gruppo))) gruppoId[g] = crypto.randomUUID()
  const righe = articoli.map(a => ({
    titolo: a.titolo, slug: a.slug, estratto: a.estratto || null, contenuto: a.contenuto, categoria: a.categoria || null,
    copertina_url: a.copertina_url || null, autore_nome: a.autore_nome || 'Antonio Nocera', lingua: a.lingua,
    gruppo_id: gruppoId[a.gruppo], programmato_il: a.programmato_il, stato: 'da_approvare', fonte: 'claude', piano_id: pianoDi(a), pubblico: pub(a),
    tono: a.tono || null, foto_cerca: a.foto || null, lavoro_id: lavoroId, revisione: revisioneIniziale,
  }))
  const { data: inseriti, error: e1 } = await db.from('mkt_articoli_blog').insert(righe).select('id, gruppo_id, lingua, slug')
  if (e1) return risposta({ ok: false, errori: [e1.message] }, 400)
  for (const r of inseriti || []) if (r.lingua === LP()) {
    const g = Object.keys(gruppoId).find(k => gruppoId[k] === r.gruppo_id)!
    idItaliano[g] = r.id
  }

  // Copertina automatica: foto Unsplash dalle parole chiave "foto" (in inglese) della versione nella lingua principale
  for (const g of Object.keys(gruppoId)) {
    const it = articoli.find(x => x.gruppo === g && x.lingua === LP())
    if (!it?.foto || it.copertina_url) continue
    try {
      const f = await fotoAdatta(String(it.foto), it.tono || 'neutro', 'landscape')
      if (f) {
        await db.from('mkt_articoli_blog').update({ copertina_url: f.url, copertina_credito: f.autore, copertina_credito_url: f.autore_url }).eq('gruppo_id', gruppoId[g])
        await segnalaUso(f.download)
      }
    } catch { /* senza foto l'articolo esce lo stesso: si può sceglierla dall'editor */ }
  }
  {
    const c = await immaginiConf()
    if (serveIA(c, 'articolo')) {
      const righeImm = Object.keys(gruppoId).map(g => {
        const it = articoli.find(x => x.gruppo === g && x.lingua === LP())
        return it?.foto ? { tipo: 'articolo', rif: gruppoId[g], lavoro_id: lavoroId, tono: it.tono || null, prompt: String(it.foto_ia || it.foto).slice(0, 800), formato: '191x100' } : null
      }).filter(Boolean)
      for (const x of righeImm as any[]) await db.from('mkt_articoli_blog').update({ immagine_ia: 'da_fare' }).eq('gruppo_id', x.rif)
      await inCodaImmagini(righeImm)
    }
  }

  // Post legati a un articolo già esistente (per slug)
  const slugEsterni = [...new Set(post.filter(p => p.articolo_slug).map(p => p.articolo_slug))]
  const perSlug: Record<string, string> = {}
  if (slugEsterni.length) {
    const { data } = await db.from('mkt_articoli_blog').select('id, slug').in('slug', slugEsterni)
    for (const r of data || []) perSlug[r.slug] = r.id
  }

  // Immagini dei post: il modello grafico scelto, con una foto adatta al tema e al tono del testo
  const formati = await formatiPost()
  const formatiPro = await formatiPost('formati_post_pro')
  const volto = await fotoVolto()
  let nVolto = Math.floor(Math.random() * Math.max(volto.length, 1))
  const usate = new Set<string>()
  for (const p of post) {
    if (!['foto', 'volto', 'carosello', 'citazione'].includes(p.stile)) continue
    const formato = (pub(p) === 'secondo' ? formatiPro : formati)[p.canale]?.formato || (p.canale === 'tiktok' ? '9x16' : ['instagram'].includes(p.canale) ? '4x5' : '191x100')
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
    if (p.stile === 'volto' && volto.length) { foto = volto[nVolto % volto.length]; nVolto++ }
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
    prova: p.prova === true,
    rischio: rischioDi(p.testo, p.rischio, vietate),
    lavoro_id: lavoroId, revisione: revisioneIniziale, richiesta_id: richiestaId,
  }))
  const confImm = await immaginiConf()
  const daIA = post.map(p => serveIA(confImm, 'post', p))
  righePost.forEach((rp: any, i: number) => { if (daIA[i]) rp.immagine_ia = 'da_fare' })
  const { data: postInseriti, error: e2 } = righePost.length ? await db.from('mkt_post_social').insert(righePost).select('id') : { data: [], error: null }
  if (e2) return risposta({ ok: false, errori: [e2.message], nota: 'Gli articoli sono stati inseriti, i post no' }, 400)
  // le immagini create con l'IA: intanto il post ha la foto gratuita, poi il Graphic Designer la sostituisce
  await inCodaImmagini(post.map((p, i) => daIA[i] && postInseriti?.[i]?.id ? {
    tipo: 'post', rif: postInseriti[i].id, lavoro_id: lavoroId, tono: p.tono || null,
    prompt: String(p.foto_ia || p.foto_cerca || p.titolo_immagine || p.testo).slice(0, 800),
    formato: (pub(p) === 'secondo' ? formatiPro : formati)[p.canale]?.formato || (p.canale === 'tiktok' ? '9x16' : p.canale === 'instagram' ? '4x5' : '191x100'),
  } : null).filter(Boolean))

  if (newsletters.length) {
    const { error: e3 } = await db.from('mkt_campagne_email').insert(newsletters.map(nl => ({
      titolo: nl.titolo || `Newsletter ${new Date(nl.programmata_il).toLocaleDateString(LP(), { day: 'numeric', month: 'long' })}`,
      oggetto: nl.oggetto, anteprima: nl.anteprima || {}, contenuto: nl.contenuto, lista: nl.lista || null,
      destinatari: nl.destinatari || 'principale', programmata_il: nl.programmata_il, stato: 'da_approvare', fonte: 'claude', piano_id: pianoId,
      lavoro_id: lavoroId, revisione: revisioneIniziale,
    })))
    if (e3) return risposta({ ok: false, errori: [e3.message], nota: 'Articoli e post inseriti, la newsletter no' }, 400)
  }

  if (newsletterPro) {
    const { error: e5 } = await db.from('mkt_campagne_email').insert({
      titolo: newsletterPro.titolo || `Academy ${new Date(newsletterPro.programmata_il).toLocaleDateString(LP(), { day: 'numeric', month: 'long' })}`,
      oggetto: newsletterPro.oggetto, anteprima: newsletterPro.anteprima || {}, contenuto: newsletterPro.contenuto,
      destinatari: 'contatti_secondo', programmata_il: newsletterPro.programmata_il, stato: 'da_approvare', fonte: 'claude', piano_id: pianoProId,
      lavoro_id: lavoroId, revisione: revisioneIniziale,
    })
    if (e5) return risposta({ ok: false, errori: [e5.message], nota: 'Il resto è stato inserito, la newsletter per il pubblico Academy no' }, 400)
  }
  const rigaAnnuncio = (a: any, campagnaId: string) => ({
    campagna_id: campagnaId, lingua: a.lingua || LP(), formato: ['1x1', '4x5', '9x16', '16x9'].includes(a.formato) ? a.formato : '1x1',
    titolo: a.titolo ? String(a.titolo).slice(0, 60) : null, testo: String(a.testo).slice(0, 600), invito_azione: a.invito_azione || 'LEARN_MORE',
    immagine_url: a.immagine_url || null, stato: 'da_approvare',
  })
  const confAnn = await immaginiConf()
  for (const a of annunci) {
    const ia = serveIA(confAnn, 'annuncio') && String(a.foto || '').trim()
    const { data: ann, error } = await db.from('mkt_annunci').insert({ ...rigaAnnuncio(a, a.campagna_id), ...(ia ? { immagine_ia: 'da_fare' } : {}) }).select('id').maybeSingle()
    if (!error) await db.from('mkt_campagne_pubblicita').update({ stato: 'da_approvare' }).eq('id', a.campagna_id).in('stato', ['bozza', 'rifiutata', 'errore'])
    if (!error && ia && ann?.id) await inCodaImmagini([{ tipo: 'annuncio', rif: ann.id, lavoro_id: lavoroId, prompt: String(a.foto).slice(0, 800), formato: a.formato || '1x1' }])
  }
  for (const c of campagneNuove) {
    const { data: id, error } = await db.rpc('mkt_campagna_pubblicita_crea', { p_dati: { ...c, fonte: 'ia' } })
    if (error || !id) continue
    await db.from('mkt_annunci').insert((c.annunci || []).map((a: any) => rigaAnnuncio(a, id)))
    await db.from('mkt_campagne_pubblicita').update({ stato: 'da_approvare', nota: c.perche ? `Proposta dell'IA: ${String(c.perche).slice(0, 300)}` : null }).eq('id', id)
  }
  if (annunci.length || campagneNuove.length) {
    await db.from('mkt_richieste_ia').update({ stato: 'fatta', fatta_il: new Date().toISOString(), esito: 'annunci pronti da approvare' }).eq('tipo', 'annunci_pubblicita').in('stato', ['in_coda', 'in_corso'])
  }

  // Post per i gruppi: link all'articolo nella lingua del gruppo, uscita = uscita dell'articolo
  let nGruppi = 0
  if (postGruppi.length) {
    const gruppiPer: Record<string, string> = Object.fromEntries(Object.entries(gruppoId))
    const slugEsistenti = [...new Set(postGruppi.filter(g => g.articolo_slug).map(g => g.articolo_slug))]
    const { data: esistenti } = slugEsistenti.length ? await db.from('mkt_articoli_blog').select('gruppo_id, slug').in('slug', slugEsistenti) : { data: [] as any[] }
    const idGruppi = [...new Set([...Object.values(gruppiPer), ...(esistenti || []).map((x: any) => x.gruppo_id)].filter(Boolean))]
    const { data: versioni } = idGruppi.length
      ? await db.from('mkt_articoli_blog').select('id, gruppo_id, lingua, slug, programmato_il, pubblicato_il').in('gruppo_id', idGruppi).neq('stato', 'scartato')
      : { data: [] as any[] }
    const righeG = postGruppi.map(g => {
      const gr = (gruppiOk || []).find((x: any) => x.id === g.gruppo_id)!
      const gid = g.gruppo ? gruppiPer[g.gruppo] : (esistenti || []).find((x: any) => x.slug === g.articolo_slug)?.gruppo_id
      const vs = (versioni || []).filter((v: any) => v.gruppo_id === gid)
      const v = vs.find((x: any) => x.lingua === gr.lingua) || vs.find((x: any) => (x.lingua || LP()) === LP()) || vs[0]
      if (!v && g.quando) {
        // Post senza articolo (consiglio, domanda, risposta): link facoltativo a una pagina del sito
        const lp = !gr.lingua || gr.lingua === LP() || !LINGUE.includes(gr.lingua) ? '' : '/' + gr.lingua
        return {
          gruppo_id: gr.id, articolo_id: null, testo: g.testo, dal: g.quando, stato: 'da_approvare', fonte: 'claude', rischio: rischioDi(g.testo, g.rischio, vietate),
          lavoro_id: lavoroId, revisione: revisioneIniziale, richiesta_id: richiestaId,
          link: g.pagina ? `${SITO}${lp}${g.pagina}?utm_source=${gr.piattaforma}&utm_medium=gruppo&utm_campaign=gruppo-${gr.codice}` : null,
        }
      }
      if (!v) return null
      return {
        gruppo_id: gr.id, articolo_id: v.id, testo: g.testo, link: linkGruppo(v.lingua || LP(), v.slug, gr.codice, gr.piattaforma),
        dal: g.quando || v.pubblicato_il || v.programmato_il || new Date().toISOString(), stato: 'da_approvare', fonte: 'claude',
        rischio: rischioDi(g.testo, g.rischio, vietate),
        lavoro_id: lavoroId, revisione: revisioneIniziale, richiesta_id: richiestaId,
      }
    }).filter(Boolean)
    if (righeG.length) {
      const { error: e4 } = await db.from('mkt_post_gruppi').insert(righeG)
      if (e4) return risposta({ ok: false, errori: [e4.message], nota: 'Il resto è stato inserito, i post per i gruppi no' }, 400)
    }
    nGruppi = righeG.length
  }

  if (richiestaId) await db.from('mkt_richieste_ia').update({ stato: 'fatta', fatta_il: new Date().toISOString(), esito: `${righePost.length} post da approvare` }).eq('id', richiestaId)
  return risposta({ ok: true, gruppi_proposti: nProposti, post_gruppi: nGruppi, piano: pianoId, piano_pro: pianoProId, articoli: inseriti?.length || 0, post: righePost.length, newsletter: newsletters.length, newsletter_pro: !!newsletterPro, annunci: annunci.length, campagne_pubblicita: campagneNuove.length })
}

// ════════════════════════════════════════════════════════════════════════════════════════════════
// Il motore dei passi (2.0.0): la riunione del team, le richieste del pannello e la chat con il direttore.
// GET ?lavoro=1 dà il prossimo passo da fare (chi lo fa, le istruzioni, il contesto); POST { lavoro_id, passo, ... } ne porta il risultato.
// Lo usano allo stesso modo l'IA interna (mkt-ia) e il compito programmato con l'abbonamento Claude: un passo = un lavoro vero di uno specialista.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const RUOLI: Record<string, string> = {
  direttore: 'Direttore marketing', data: 'Data Analyst', concorrenti: 'Competitor Analyst', social: 'Social Manager',
  seo: 'SEO Specialist', email: 'Email Manager', annunci: 'Advertising Manager', brand: 'Brand Controller',
}
const MAX_TENTATIVI = 3
const SOCIAL_PASSI = ['facebook', 'instagram', 'linkedin', 'tiktok']
const ora = () => new Date().toISOString()

// ── Immagini create con l'IA (Impostazioni → Intelligenza artificiale → Immagini dei post)
async function immaginiConf(): Promise<any> {
  const { data } = await db.rpc('mkt_immagini_conf')
  return data || {}
}
function serveIA(c: any, tipo: 'post' | 'articolo' | 'annuncio', p?: any) {
  const modo = c.modo || 'gratuite'
  if (modo === 'gratuite' || (c.pausa_fino && new Date() < new Date(c.pausa_fino))) return false
  if (tipo === 'post' && !['foto', 'carosello'].includes(p?.stile)) return false
  if (modo === 'ia') return true
  const per: string[] = c.per || []
  if (tipo === 'articolo') return per.includes('copertine')
  if (tipo === 'annuncio') return per.includes('annunci')
  return (p?.stile === 'carosello' && per.includes('caroselli')) || (p?.promo === true && per.includes('promozioni'))
}
async function inCodaImmagini(righe: any[]) {
  if (!righe.length) return
  await db.from('mkt_immagini_ia').insert(righe)
  await db.rpc('mkt_immagini_sveglia').then(() => null, () => null)
}

async function impVal(chiave: string): Promise<string | null> {
  const { data } = await db.from('mkt_impostazioni').select('valore').eq('chiave', chiave).maybeSingle()
  return data?.valore ?? null
}
async function nomeDirettore() { const n = String((await impVal('direttore_nome')) || '').trim(); return n && !n.startsWith('{{') ? n : 'Direttore' }
async function dnaAziendale(): Promise<any> { try { return JSON.parse((await impVal('dna')) || '{}') } catch { return {} } }
async function esperienzaDi(spec: string): Promise<string[]> {
  const { data } = await db.from('mkt_esperienza').select('lezione').eq('attiva', true).in('specialista', [spec, 'tutti']).order('creata_il', { ascending: false }).limit(30)
  return (data || []).map((x: any) => x.lezione)
}
function specialistaDi(passo: string): string {
  if (passo === 'analisi') return 'data'
  if (passo === 'concorrenti') return 'concorrenti'
  if (passo === 'piano' || passo === 'chiusura' || passo === 'chat') return 'direttore'
  if (passo === 'controllo') return 'brand'
  if (passo.startsWith('rifai:')) return passo.slice(6)
  if (passo.startsWith('post:') || passo === 'gruppi' || passo === 'post_canale' || passo === 'aiuto_post' || passo === 'frasi') return 'social'
  if (passo === 'annunci_pubblicita') return 'annunci'
  if (passo === 'su_richiesta') return 'social'
  return passo   // seo, email, annunci
}
// Il contenuto chiesto in chat lo fa lo specialista giusto: articolo → SEO, newsletter → Email, post → Social
async function specialistaDel(l: any, passo: string): Promise<string> {
  if (passo !== 'su_richiesta' || !l?.richiesta_id) return specialistaDi(passo)
  const { data } = await db.from('mkt_richieste_ia').select('dati').eq('id', l.richiesta_id).maybeSingle()
  const cosa = data?.dati?.cosa || 'post'
  return cosa === 'articolo' ? 'seo' : cosa === 'newsletter' ? 'email' : 'social'
}
async function scrive(conv: string | null, autore: string, a: string[], testo: unknown) {
  const t = String(testo || '').trim()
  if (!conv || !t) return
  await db.rpc('mkt_team_scrive', { p_conv: conv, p_autore: autore, p_destinatari: a, p_testo: t.slice(0, 8000) })
}

// ── I passi della riunione della settimana
async function passiDellaRiunione(ctx: any): Promise<string[]> {
  const r = ctx.ia_ruoli || TEAM_BASE, amb = ctx.ia_ambito || {}
  const collegati = new Set<string>((ctx.canali || []).filter((c: any) => c?.collegato).map((c: any) => c.canale))
  const dna = await dnaAziendale()
  const concorrenti = Array.isArray(dna.concorrenti) ? dna.concorrenti.filter((c: any) => String(c?.nome || c || '').trim()) : []
  // Competitor Analyst: una volta al mese, solo con i concorrenti indicati nel DNA aziendale
  const inizioMese = new Date(); inizioMese.setDate(1); inizioMese.setHours(0, 0, 0, 0)
  const { data: giaMese } = await db.from('mkt_conversazioni').select('id').eq('tipo', 'concorrenti').gte('creata_il', inizioMese.toISOString()).limit(1)
  const annunci = (await aggiunte()).includes('pubblicita')
  return [
    ...(r.data !== false ? ['analisi'] : []),
    ...(r.concorrenti !== false && concorrenti.length && !giaMese?.length ? ['concorrenti'] : []),
    'piano',
    ...(r.seo !== false && amb.blog !== false ? ['seo'] : []),
    ...(r.email !== false && amb.newsletter !== false ? ['email'] : []),
    ...(r.social !== false ? SOCIAL_PASSI.filter(s => collegati.has(s) && amb[s] !== false).map(s => `post:${s}`) : []),
    ...(r.gruppi !== false ? ['gruppi'] : []),
    ...(r.annunci !== false && annunci ? ['annunci'] : []),
    ...(r.brand !== false ? ['controllo'] : []),
    'chiusura',
  ]
}
function espandi(passi: string[], ctx: any): string[] {
  const collegati = new Set<string>((ctx.canali || []).filter((c: any) => c?.collegato).map((c: any) => c.canale))
  return passi.flatMap(p => (p === 'post:*' ? SOCIAL_PASSI.filter(s => collegati.has(s) && ctx.ia_ambito?.[s] !== false).map(s => `post:${s}`) : [p]))
    .filter(p => p !== 'controllo' || ctx.ia_ruoli?.brand !== false)
}

// ── La conversazione del lavoro (riunione della settimana o lavoro di uno specialista)
async function conversazioneDi(l: any): Promise<string | null> {
  if (l.conversazione_id) return l.conversazione_id
  if (l.tipo !== 'settimana') return null
  const lun = (() => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Zurich' })); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 7); return d.toISOString().slice(0, 10) })()
  const giorno = new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long', timeZone: 'Europe/Zurich' })
  const intera = !Array.isArray(l.passi) || !l.passi.length || l.passi.includes('piano')
  const primo = Array.isArray(l.passi) && l.passi.length ? specialistaDi(l.passi[0]) : 'direttore'
  const titolo = intera ? `Riunione della settimana · ${giorno}` : `${RUOLI[primo] || 'Team'} · ${giorno}${l.manuale ? ' (chiesto a mano)' : ''}`
  const { data } = await db.from('mkt_conversazioni').insert({ tipo: 'riunione', titolo, settimana: lun }).select('id').single()
  await db.from('mkt_ia_lavori').update({ conversazione_id: data!.id }).eq('id', l.id)
  return data!.id
}
async function messaggiDi(conv: string | null, limite = 40) {
  if (!conv) return []
  const { data } = await db.from('mkt_messaggi').select('autore, destinatari, testo, creato_il, canale').eq('conversazione_id', conv).order('creato_il', { ascending: false }).limit(limite)
  return (data || []).reverse().map((m: any) => ({ da: m.autore === 'utente' ? 'cliente' : m.autore, a: m.destinatari, quando: m.creato_il, testo: m.testo }))
}
async function compitoPer(conv: string | null, spec: string): Promise<string> {
  if (!conv) return ''
  const { data } = await db.from('mkt_messaggi').select('testo').eq('conversazione_id', conv).eq('autore', 'direttore').contains('destinatari', [spec]).order('creato_il', { ascending: false }).limit(1)
  return data?.[0]?.testo || ''
}

// ── Contenuti di un lavoro, per il Brand Controller
const senzaHtml = (t: string) => String(t || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
async function contenutiDelLavoro(lavoroId: string, soloAttesa = true) {
  const filtro = (q: any) => (soloAttesa ? q.eq('revisione', 'attesa') : q)
  const [p, a, n, g] = await Promise.all([
    filtro(db.from('mkt_post_social').select('id, canale, lingua, testo, programmato_il, pubblico').eq('lavoro_id', lavoroId).eq('stato', 'da_approvare')),
    filtro(db.from('mkt_articoli_blog').select('id, gruppo_id, lingua, titolo, estratto, contenuto, pubblico').eq('lavoro_id', lavoroId).eq('lingua', LP()).eq('stato', 'da_approvare')),
    filtro(db.from('mkt_campagne_email').select('id, oggetto, contenuto, destinatari').eq('lavoro_id', lavoroId).eq('stato', 'da_approvare')),
    filtro(db.from('mkt_post_gruppi').select('id, testo, dal, gruppo:mkt_gruppi_community(nome, piattaforma)').eq('lavoro_id', lavoroId).eq('stato', 'da_approvare')),
  ])
  return [
    ...(p.data || []).map((x: any) => ({ tipo: 'post', id: x.id, dove: `${x.canale} · ${x.lingua} · ${x.programmato_il} · pubblico ${x.pubblico || 'principale'}`, testo: x.testo })),
    ...(a.data || []).map((x: any) => ({ tipo: 'articolo', id: x.id, dove: `articolo del blog · ${x.lingua}`, testo: `TITOLO: ${x.titolo}\nESTRATTO: ${x.estratto || ''}\n${senzaHtml(x.contenuto).slice(0, 5000)}` })),
    ...(n.data || []).map((x: any) => ({ tipo: 'newsletter', id: x.id, dove: `newsletter · ${x.destinatari}`, testo: `OGGETTO: ${x.oggetto?.[LP()] || ''}\n${senzaHtml(x.contenuto?.[LP()]).slice(0, 5000)}` })),
    ...(g.data || []).map((x: any) => ({ tipo: 'post_gruppo', id: x.id, dove: `gruppo ${x.gruppo?.nome || ''} (${x.gruppo?.piattaforma || ''}) · ${x.dal}`, testo: x.testo })),
  ]
}
const TABELLA: Record<string, string> = { post: 'mkt_post_social', articolo: 'mkt_articoli_blog', newsletter: 'mkt_campagne_email', post_gruppo: 'mkt_post_gruppi' }
const SPEC_DI_TIPO: Record<string, string> = { post: 'social', post_gruppo: 'social', articolo: 'seo', newsletter: 'email' }
async function segnaRevisione(tipo: string, id: string, valore: string) {
  if (tipo === 'articolo') {
    const { data } = await db.from('mkt_articoli_blog').select('gruppo_id').eq('id', id).maybeSingle()
    if (data?.gruppo_id) { await db.from('mkt_articoli_blog').update({ revisione: valore }).eq('gruppo_id', data.gruppo_id); return }
  }
  if (TABELLA[tipo]) await db.from(TABELLA[tipo]).update({ revisione: valore }).eq('id', id)
}

// ── Le istruzioni del passo (uguali per l'IA interna e per il compito con l'abbonamento)
async function istruzioneDi(l: any, passo: string, ctx: any, conv: string | null): Promise<{ sistema: string; web: boolean; testo: string; extra?: any }> {
  const spec = await specialistaDel(l, passo)
  const chi = spec === 'direttore' ? `${await nomeDirettore()}, il direttore marketing` : RUOLI[spec] || spec
  const lezioni = await esperienzaDi(spec)
  const esperienza = lezioni.length ? `\nLA TUA ESPERIENZA (lezioni imparate, seguile sempre):\n- ${lezioni.join('\n- ')}` : ''
  const compito = spec !== 'direttore' && spec !== 'data' && spec !== 'concorrenti' && spec !== 'brand' ? await compitoPer(conv, spec) : ''
  const daDirettore = compito ? `\nIL DIRETTORE TI HA SCRITTO:\n«${compito}»` : ''
  const messaggio = `Aggiungi "messaggio": 1–4 frasi in italiano al direttore, da collega, su cosa hai preparato e perché (finisce nella chat che il cliente legge).`
  const testa = `SEI ${chi.toUpperCase()} del team di marketing (vedi IL TEAM).${esperienza}${daDirettore}\n`
  const aMano = l.manuale ? '\nQUESTO LAVORO L\'HA CHIESTO A MANO IL CLIENTE: vale anche se il marketing è in Manuale.' : ''

  if (passo === 'analisi') return { sistema: 'team', web: false, testo: `${testa}PASSO «analisi»: leggi risultati, cosa_funziona, chi_paga, google e gli obiettivi (marketing_ia.obiettivi). Rispondi {"messaggio": "<al direttore: com'è andata la settimana, cosa funziona e cosa no, obiettivi raggiunti o no, con i numeri veri>", "lezioni": ["<al massimo 3 lezioni brevi e verificate dai numeri, per tutto il team>"]}. Niente numeri inventati: se mancano i dati, dillo.` }
  if (passo === 'concorrenti') return { sistema: 'team', web: true, extra: { concorrenti: (await dnaAziendale()).concorrenti || [] }, testo: `${testa}PASSO «concorrenti»: usa la ricerca web solo su pagine pubbliche dei concorrenti in concorrenti (sito, social, pubblicità visibili). Per ognuno: cosa pubblicano e quanto spesso, temi, offerte, pubblicità visibili, posizionamento; poi 2–4 opportunità per noi. Mai copiare testi. Rispondi {"messaggio": "<il rapporto per il direttore, ordinato per concorrente, poi le opportunità>"}.` }
  if (passo === 'piano') return { sistema: 'settimanale', web: false, extra: { riunione: await messaggiDi(conv) }, testo: `${testa}PASSO «piano» (sei il direttore): leggi nella riunione il rapporto del Data Analyst (e del Competitor Analyst, se c'è), le regole fisse e le istruzioni del cliente, il DNA aziendale. Prepara SOLO piano e piano_pro (per i pubblici in automatico) e "compiti": un compito chiaro per ogni specialista acceso in ia_ruoli { "seo": "...", "email": "...", "social": "...", "gruppi": "...", "annunci": "..." } (argomenti, canali, giorni, cosa spingere, limiti). In questo passo NIENTE articoli, newsletter, post, annunci: li preparano gli specialisti nei passi dopo. Aggiungi "messaggio": la strategia della settimana in 2–4 frasi per tutto il team.${aMano}` }
  if (passo === 'seo') return { sistema: 'settimanale', web: false, testo: `${testa}PASSO «seo»: prepara SOLO gli articoli del blog della settimana successiva (campo "articoli", tutte le lingue attive, con slug e parole cercate su Google), entro i limiti e secondo il compito del direttore. Niente altri campi. ${messaggio}${aMano}` }
  if (passo === 'email') return { sistema: 'settimanale', web: false, testo: `${testa}PASSO «email»: prepara SOLO la newsletter (campo "newsletter", per le liste con da_preparare = true) e, se c'è, "newsletter_pro", secondo il compito del direttore. Collega gli articoli della settimana (articoli_esistenti, anche «da_approvare»). Niente altri campi. ${messaggio}${aMano}` }
  if (passo.startsWith('post:')) { const s = passo.slice(5); return { sistema: 'settimanale', web: false, testo: `${testa}PASSO «post ${s}»: prepara SOLO i post per ${s} della settimana successiva (campo "post"), per i pubblici in automatico (o per il pubblico principale se il lavoro è chiesto a mano), seguendo il compito del direttore, calendario, ORARI MIGLIORI, COSA FUNZIONA e limiti. Gli articoli della settimana sono in articoli_esistenti (anche «da_approvare»): collegali con "articolo_slug". Niente altri campi. ${messaggio}${aMano}` } }
  if (passo === 'gruppi') return { sistema: 'settimanale', web: true, testo: `${testa}PASSO «gruppi»: prepara SOLO "post_gruppi" (per i gruppi approvati e nostri, collegati agli articoli della settimana con "articolo_slug") e "gruppi_proposti" (RICERCA GRUPPI con la ricerca web, solo gruppi reali e verificati; SOLO se gruppi_ricerca.da_fare è vero, altrimenti "gruppi_proposti": []). Niente altri campi. ${messaggio}${aMano}` }
  if (passo === 'annunci') return { sistema: 'settimanale', web: false, testo: `${testa}PASSO «annunci»: segui il paragrafo PUBBLICITÀ: prepara SOLO "annunci" per le campagne da completare e, se serve, al massimo una proposta in "campagne_pubblicita", dentro il tetto di spesa. Niente altri campi. Se non serve niente rispondi {"messaggio": "<perché>"}. ${messaggio}` }
  if (passo === 'controllo') {
    const contenuti = await contenutiDelLavoro(l.id)
    const { data: imm } = await db.from('mkt_immagini_ia').select('id, tipo, rif, url').eq('lavoro_id', l.id).eq('stato', 'fatta')
    const immagini = (imm || []).map((x: any) => ({ immagine_id: x.id, tipo: x.tipo, contenuto: x.rif, url: x.url }))
    const suImmagini = immagini.length ? ` Guarda anche le immagini in immagini (create con l'IA): bocciale per marchio sbagliato, scritte o lettere storte, mani o volti deformati, cose fuori tema o di cattivo gusto, con una riga in "immagini_revisione": [{ "immagine_id": "<id>", "esito": "ok" | "rifare", "motivo": "<solo se rifare>" }].` : ''
    return { sistema: 'team', web: false, extra: { contenuti, immagini, dna: await dnaAziendale() }, testo: `${testa}PASSO «controllo» (sei il Brand Controller): rileggi UNO PER UNO i contenuti in contenuti prima che arrivino al cliente.${suImmagini} Bocci solo per motivi concreti: tono sbagliato per le linee editoriali, parole vietate, promesse di risultato, prezzi o sconti che non sono nel DNA aziendale, errori di fatto, rischi per la reputazione, testo che non c'entra con il compito. Rispondi {"revisione": [{ "tipo": "<tipo>", "id": "<id>", "esito": "ok" | "rifare", "motivo": "<solo se rifare: una frase>", "lezione": "<solo se rifare: la regola generale da imparare, una frase>" }], "messaggio": "<al team: quanti ok, quanti da rifare e perché>"}. Ogni contenuto di contenuti deve avere la sua riga.${l.tipo === 'richiesta' ? ' Questo contenuto l\'ha chiesto il cliente in chat: il tuo "messaggio" va a lui. Se va bene diglielo in una frase; se lo bocci spiega perché in parole semplici e che lo specialista lo rifà. ' + (await settoreSensibile() ? 'Il settore è sensibile (salute, legale o finanza): un contenuto bocciato non si pubblica nemmeno se il cliente lo approva, quindi diglielo chiaramente.' : 'La decisione finale resta del cliente: se lo approva si pubblica lo stesso.') : ''}` }
  }
  if (passo.startsWith('rifai:')) {
    const { data: b } = await db.from('mkt_bocciati').select('id, tipo, contenuto_id, dove, prima, motivo').eq('lavoro_id', l.id).eq('specialista', spec).is('dopo', null)
    const da = []
    for (const x of b || []) {
      if (x.tipo === 'articolo') {
        const { data: g } = await db.from('mkt_articoli_blog').select('gruppo_id').eq('id', x.contenuto_id).maybeSingle()
        const { data: vs } = await db.from('mkt_articoli_blog').select('lingua, titolo, estratto, contenuto').eq('gruppo_id', g?.gruppo_id || x.contenuto_id)
        da.push({ ...x, versioni: vs || [] })
      } else if (x.tipo === 'newsletter') {
        const { data: n } = await db.from('mkt_campagne_email').select('oggetto, contenuto').eq('id', x.contenuto_id).maybeSingle()
        da.push({ ...x, oggetto: n?.oggetto, contenuto: n?.contenuto })
      } else da.push(x)
    }
    return { sistema: 'settimanale', web: false, extra: { da_rifare: da }, testo: `${testa}PASSO «rifai»: il Brand Controller ha bocciato i contenuti in da_rifare (con il motivo). Riscrivili tenendo conto del motivo, nello stesso formato e con le stesse regole di prima. Rispondi {"rifatti": [{ "id": "<id della bocciatura>", "testo": "<post o post per il gruppo>" } | { "id": "...", "versioni": [{ "lingua", "titolo", "estratto", "contenuto" }] } (articolo, tutte le lingue) | { "id": "...", "oggetto": { "<lingua>": "..." }, "contenuto": { "<lingua>": "..." } } (newsletter)], "messaggio": "<al Brand Controller: cosa hai cambiato>"}.` }
  }
  if (passo === 'chiusura') {
    const contenuti = await contenutiDelLavoro(l.id, false)
    const { data: bocciati } = await db.from('mkt_bocciati').select('tipo, dove, motivo, dopo').eq('lavoro_id', l.id)
    return { sistema: 'team', web: false, extra: { riunione: await messaggiDi(conv), contenuti_preparati: contenuti.map(c => ({ tipo: c.tipo, dove: c.dove })), bocciati: bocciati || [] },
      testo: `${testa}PASSO «chiusura» (sei il direttore): scrivi al cliente il riepilogo della riunione: cosa è pronto in Da approvare (quanti contenuti, dove), cosa ha bocciato e fatto rifare il Brand Controller, cosa provate questa settimana. Se una decisione spetta al cliente (spostare soldi, cambiare limiti, obiettivi o una regola fissa) proponila come azione: lui risponde Sì o No. Rispondi {"messaggio": "<al cliente, breve, da direttore>", "azioni": [ { "tipo": "...", "descrizione": "<una frase che il cliente capisce>", "dati": { ... } } ]} (vedi AZIONI).` }
  }
  if (passo === 'chat') {
    const { data: az } = await db.from('mkt_azioni').select('id, tipo, descrizione, stato, creata_il').order('creata_il', { ascending: false }).limit(15)
    return { sistema: 'team', web: false, extra: { conversazione: await messaggiDi(conv, 40), azioni_recenti: az || [], dna: await dnaAziendale() },
      testo: `${testa}PASSO «chat» (sei il direttore e parli con il cliente): rispondi agli ultimi messaggi del cliente in conversazione. Rispondi con i numeri veri del contesto, senza inventare. Se il cliente dà un ordine, proponi le azioni che servono (vedi AZIONI): un contenuto chiesto va allo specialista e poi in Da approvare; soldi, limiti, obiettivi, regole fisse e Automatico/Manuale aspettano il suo Sì. Se un ordine va contro le regole (tetto di spesa, parole vietate), dillo e non proporlo. Rispondi {"risposta": "<al cliente, breve e chiaro, in italiano>", "azioni": [...]}.` }
  }
  // Richieste dal pannello (una alla volta)
  const rq = l.richiesta_id ? (await db.from('mkt_richieste_ia').select('dati').eq('id', l.richiesta_id).maybeSingle()).data : null
  if (passo === 'frasi') return { sistema: 'richieste', web: false, testo: `${testa}RICHIESTA «frasi»: segui il PASSO 3C. Il JSON contiene "frasi". Se frasi_del_giorno.attive è falso o giorni_da_scrivere è vuoto, rispondi {"frasi": [], "riepilogo": "niente da scrivere"}.` }
  if (passo === 'annunci_pubblicita') return { sistema: 'richieste', web: false, testo: `${testa}RICHIESTA «annunci_pubblicita» per la campagna ${l.canale}: segui il PASSO 3B. Il JSON contiene "annunci". Se la campagna non c'è, rispondi {"errore": "campagna non trovata"}.` }
  if (passo === 'aiuto_post') return { sistema: 'richieste', web: false, testo: `${testa}RICHIESTA «aiuto_post»: segui il PASSO 3D. Dati della richiesta: ${JSON.stringify({ canale: l.canale, pubblico: l.pubblico, ...(rq?.dati || {}) })}. Il JSON contiene "post" con UN solo post.` }
  if (passo === 'su_richiesta') {
    const d = rq?.dati || {}
    const cosa = d.cosa === 'articolo' ? 'UN articolo del blog (campo "articoli", in tutte le lingue attive, con lo stesso "gruppo")' : d.cosa === 'newsletter' ? 'UNA newsletter (campo "newsletter")' : `UN post per ${l.canale} (campo "post"${d.quando ? `, programmato_il ${d.quando}` : ''})`
    return { sistema: 'richieste', web: false, testo: `${testa}RICHIESTA «su_richiesta»: il cliente ha chiesto al direttore: «${String(d.idea || d.testo || '').slice(0, 500)}». Prepara SOLO ${cosa}, per il pubblico ${l.pubblico === 'secondo' ? 'secondo' : 'principale'}, con le regole del compito settimanale (formati, linee editoriali, parole vietate). ${messaggio}` }
  }
  return { sistema: 'richieste', web: false, testo: `${testa}RICHIESTA «post_canale» per ${l.canale}, pubblico «${l.pubblico === 'secondo' ? 'secondo' : 'principale'}» (scrivi i post solo per questo pubblico): segui il PASSO 3A. Il JSON contiene "post". Se il profilo non è collegato o non ci sono orari, rispondi {"errore": "<motivo>"}.` }
}

// ── Prossimo passo
async function prossimoPasso(): Promise<any> {
  const modo = (await impVal('ia_modo')) === 'abbonamento' ? 'abbonamento' : 'api'
  if (modo === 'abbonamento') await db.from('mkt_impostazioni').upsert({ chiave: 'ia_compito_visto_il', valore: ora(), aggiornato_il: ora() })
  // Un passo fermo (funzione interrotta o compito fermato) torna in coda e conta come tentativo; al terzo si salta
  const limite = new Date(Date.now() - (modo === 'abbonamento' ? 90 : 20) * 6e4).toISOString()
  const { data: fermi } = await db.from('mkt_ia_lavori').select('*').eq('stato', 'in_corso').lt('aggiornato_il', limite)
  for (const f of fermi || []) await fallito(f, 'passo interrotto: il lavoro si è fermato a metà (tempo scaduto)')
  // Le richieste del pannello diventano lavori
  const { data: coda } = await db.from('mkt_richieste_ia').select('id, tipo, canale, pubblico, dati').eq('stato', 'in_coda').order('created_at').limit(20)
  const brandAcceso = (await ruoliIa()).brand !== false
  for (const q of coda || []) {
    const { data: preso } = await db.from('mkt_richieste_ia').update({ stato: 'in_corso' }).eq('id', q.id).eq('stato', 'in_coda').select('id')
    if (!preso?.length) continue
    // un contenuto chiesto in chat passa anche dal Brand Controller, che risponde in chat (se lo boccia dice perché)
    const dallaChat = q.tipo === 'su_richiesta' && q.dati?.conversazione_id
    await db.from('mkt_ia_lavori').insert({ tipo: 'richiesta', richiesta_id: q.id, richiesta_tipo: q.tipo, canale: q.canale, pubblico: q.pubblico === 'secondo' ? 'secondo' : 'principale',
      passi: dallaChat && brandAcceso ? [q.tipo, 'controllo'] : [q.tipo], ...(dallaChat ? { conversazione_id: q.dati.conversazione_id } : {}) })
  }
  // Prima la chat (c'è qualcuno che aspetta), poi le richieste, poi la riunione della settimana
  for (const tipo of ['chat', 'richiesta', 'settimana']) {
    const { data: lv } = await db.from('mkt_ia_lavori').select('*').eq('tipo', tipo).eq('stato', 'in_coda').order('creato_il').limit(5)
    for (const l of lv || []) {
      // una riunione alla volta: se un passo della settimana è già in corso, si aspetta
      if (tipo === 'settimana' && (await db.from('mkt_ia_lavori').select('id').eq('tipo', 'settimana').eq('stato', 'in_corso').limit(1)).data?.length) break
      const { data: preso } = await db.from('mkt_ia_lavori').update({ stato: 'in_corso', aggiornato_il: ora() }).eq('id', l.id).eq('stato', 'in_coda').select('*')
      if (!preso?.length) continue
      const pacco = await preparaPasso(preso[0])
      if (pacco) return { lavoro: pacco }
    }
  }
  return { lavoro: null }
}

async function preparaPasso(l: any): Promise<any> {
  const ctx = await contestoCompleto()
  let passi: string[] = Array.isArray(l.passi) ? l.passi : []
  if (l.tipo === 'settimana' && (!passi.length || passi.includes('post:*'))) {
    passi = passi.length ? espandi(passi, ctx) : await passiDellaRiunione(ctx)
    await db.from('mkt_ia_lavori').update({ passi }).eq('id', l.id)
    l.passi = passi
  }
  const conv = await conversazioneDi(l)
  l.conversazione_id = conv
  // Passi senza niente da fare (nessun contenuto da rileggere, niente da rifare): si va avanti senza chiamare l'IA
  for (;;) {
    const passo = passi[l.passo]
    if (!passo) { await chiudiLavoro(l, 'fatto', 'Lavoro completato'); return null }
    // Brand Controller spento, o niente da rileggere: si salta (anche negli «Esegui ora» di un solo specialista)
    if (passo === 'controllo' && (ctx.ia_ruoli?.brand === false || !(await contenutiDelLavoro(l.id)).length)) { await avanza(l, ''); continue }
    if (passo.startsWith('rifai:') && !(await db.from('mkt_bocciati').select('id').eq('lavoro_id', l.id).eq('specialista', passo.slice(6)).is('dopo', null).limit(1)).data?.length) { await avanza(l, ''); continue }
    // Prima della revisione il Graphic Designer finisce le immagini create con l'IA (il Brand Controller guarda anche quelle).
    // Se mancano, il lavoro torna in coda e lascia passare gli altri: riprende quando mkt-immagini ha finito (o dopo la decisione sul budget).
    if (passo === 'controllo' && !(await immaginiPronte(l))) { await db.from('mkt_ia_lavori').update({ stato: 'in_coda', aggiornato_il: ora() }).eq('id', l.id); return null }
    break
  }
  const passo = passi[l.passo]
  const istr = await istruzioneDi(l, passo, ctx, conv)
  const errori = l.ultimi_errori ? `\n\nIL TENTATIVO PRECEDENTE È STATO RIFIUTATO. Correggi questi errori e rimanda tutto il passo:\n- ${(l.ultimi_errori as string[]).join('\n- ')}` : ''
  return {
    lavoro_id: l.id, passo, numero: l.passo + 1, di: passi.length, specialista: await specialistaDel(l, passo), sistema: istr.sistema, ricerca_web: istr.web,
    istruzione: istr.testo + errori,
    contesto: { oggi: ora(), direttore: await nomeDirettore(), dna_aziendale: await dnaAziendale(), ...ctx, ...(istr.extra || {}) },
  }
}

// Le immagini IA del lavoro sono pronte? Alla prima volta che lo sono, il Graphic Designer scrive in chat cosa ha fatto
async function immaginiPronte(l: any) {
  const { data: imm } = await db.from('mkt_immagini_ia').select('stato, costo').eq('lavoro_id', l.id)
  if (!imm?.length) return true
  if (imm.some((x: any) => ['da_fare', 'in_corso', 'attesa_budget'].includes(x.stato))) {
    if (imm.some((x: any) => x.stato === 'da_fare')) await db.rpc('mkt_immagini_sveglia').then(() => null, () => null)
    return false
  }
  const conv = l.conversazione_id
  const { data: gia } = conv ? await db.from('mkt_messaggi').select('id').eq('conversazione_id', conv).eq('autore', 'grafica').limit(1) : { data: [1] }
  if (!gia?.length) {
    const fatte = imm.filter((x: any) => x.stato === 'fatta'), costo = fatte.reduce((t: number, x: any) => t + Number(x.costo || 0), 0)
    const altre = imm.length - fatte.length
    await scrive(conv, 'grafica', ['brand'], `Ho creato ${fatte.length} ${fatte.length === 1 ? 'immagine' : 'immagini'} con l'IA (${costo.toFixed(2).replace('.', ',')} €)${altre ? `; ${altre} con la foto gratuita` : ''}. Te le passo per il controllo.`)
  }
  return true
}

async function avanza(l: any, riepilogo: string, fallitoPasso = false) {
  const passi: string[] = l.passi || []
  const prossimo = l.passo + 1
  const campi: any = {
    passo: prossimo, tentativi: 0, ultimi_errori: null, aggiornato_il: ora(),
    esito: [l.esito, riepilogo].filter(Boolean).join(' · ').slice(0, 2000),
    stato: prossimo >= passi.length ? (fallitoPasso && !l.esito ? 'errore' : 'fatto') : 'in_coda',
  }
  await db.from('mkt_ia_lavori').update(campi).eq('id', l.id)
  Object.assign(l, campi)
  if (campi.stato !== 'in_coda') await fineLavoro(l)
}
async function chiudiLavoro(l: any, stato: string, esito: string) {
  await db.from('mkt_ia_lavori').update({ stato, esito: [l.esito, esito].filter(Boolean).join(' · ').slice(0, 2000), aggiornato_il: ora() }).eq('id', l.id)
  l.stato = stato
  await fineLavoro(l)
}
// A lavoro finito niente resta nascosto: quello che il Brand Controller non ha riletto diventa visibile, quello bocciato e non rifatto con l'avviso
async function fineLavoro(l: any) {
  if (l.tipo !== 'settimana' && !(l.tipo === 'richiesta' && (l.passi || []).includes('controllo'))) return
  const { data: b } = await db.from('mkt_bocciati').select('tipo, contenuto_id').eq('lavoro_id', l.id).is('dopo', null)
  for (const x of b || []) await segnaRevisione(x.tipo, x.contenuto_id, 'bocciato')
  for (const t of Object.values(TABELLA)) await db.from(t).update({ revisione: 'ok' }).eq('lavoro_id', l.id).eq('revisione', 'attesa')
}
async function fallito(l: any, msg: string) {
  if (l.tentativi + 1 < MAX_TENTATIVI) {
    await db.from('mkt_ia_lavori').update({ stato: 'in_coda', tentativi: l.tentativi + 1, ultimi_errori: [msg.slice(0, 300)], aggiornato_il: ora() }).eq('id', l.id)
    return
  }
  const passo = (l.passi || [])[l.passo] || ''
  if (l.tipo === 'richiesta') {
    await db.from('mkt_richieste_ia').update({ stato: 'errore', esito: msg.slice(0, 500), fatta_il: ora() }).eq('id', l.richiesta_id)
    const { data: rq } = await db.from('mkt_richieste_ia').select('dati').eq('id', l.richiesta_id).maybeSingle()
    if (rq?.dati?.conversazione_id) await scrive(rq.dati.conversazione_id, 'sistema', [], `Lo specialista non è riuscito a preparare quello che hai chiesto: ${msg.slice(0, 200)}`)
    return chiudiLavoro(l, 'errore', msg)
  }
  if (l.tipo === 'chat') { await scrive(l.conversazione_id, 'sistema', [], `Il direttore non riesce a rispondere adesso: ${msg.slice(0, 200)}. Riprova tra poco.`); return chiudiLavoro(l, 'errore', msg) }
  await scrive(l.conversazione_id, 'sistema', [], `Passo «${passo}» non riuscito: ${msg.slice(0, 200)}`)
  return avanza(l, `passo ${passo} non riuscito: ${msg}`, true)
}

// ── Risultato di un passo
async function esitoPasso(body: any): Promise<Response> {
  const { data: l } = await db.from('mkt_ia_lavori').select('*').eq('id', String(body.lavoro_id)).maybeSingle()
  if (!l) return risposta({ ok: false, errore: 'lavoro non trovato' }, 404)
  const passo = (l.passi || [])[l.passo]
  if (l.stato !== 'in_corso' || passo !== body.passo) return risposta({ ok: false, errore: `questo lavoro non aspetta il passo «${body.passo}» (adesso: ${passo || 'nessuno'}, ${l.stato})` }, 409)
  if (body.errore) { await fallito(l, String(body.errore)); return risposta({ ok: true, registrato: 'errore' }) }
  const conv = l.conversazione_id
  const spec = await specialistaDel(l, passo)
  const destinatariSpec = ['direttore']
  try {
    if (passo === 'analisi') {
      await scrive(conv, 'data', ['direttore'], body.messaggio)
      const lezioni = (Array.isArray(body.lezioni) ? body.lezioni : []).map((x: any) => String(x || '').trim()).filter((x: string) => x.length > 5).slice(0, 3)
      if (lezioni.length) {
        const { data: gia } = await db.from('mkt_esperienza').select('lezione').eq('specialista', 'tutti')
        const note = new Set((gia || []).map((x: any) => x.lezione.toLowerCase()))
        const nuove = lezioni.filter((x: string) => !note.has(x.toLowerCase()))
        if (nuove.length) await db.from('mkt_esperienza').insert(nuove.map((lezione: string) => ({ specialista: 'tutti', lezione: lezione.slice(0, 500), fonte: 'risultati' })))
      }
      await avanza(l, 'analisi fatta'); return risposta({ ok: true })
    }
    if (passo === 'concorrenti') {
      const mese = new Date().toLocaleDateString('it-IT', { month: 'long', year: 'numeric', timeZone: 'Europe/Zurich' })
      const { data: c } = await db.from('mkt_conversazioni').insert({ tipo: 'concorrenti', titolo: `Concorrenti · ${mese}` }).select('id').single()
      await scrive(c!.id, 'concorrenti', ['direttore'], body.messaggio)
      await scrive(conv, 'concorrenti', ['direttore'], body.messaggio)
      await avanza(l, 'concorrenti analizzati'); return risposta({ ok: true })
    }
    if (passo === 'piano') {
      const { piano, piano_pro } = body
      if (piano || piano_pro) {
        const r = await salva({ piano, piano_pro, manuale: l.manuale })
        const d = await r.json()
        if (!r.ok) return await rifiutato(l, d)
        await db.from('mkt_ia_lavori').update({ piano_id: d.piano || null, piano_pro_id: d.piano_pro || null }).eq('id', l.id)
      }
      await scrive(conv, 'direttore', ['team'], body.messaggio || piano?.strategia)
      const ruoli = await ruoliIa()
      for (const [s, t] of Object.entries(body.compiti || {})) if (RUOLI[s] && s !== 'direttore' && (ruoli as any)[s] !== false) await scrive(conv, 'direttore', [s], t)
      await avanza(l, 'piano della settimana'); return risposta({ ok: true })
    }
    if (passo === 'controllo') {
      const contenuti = await contenutiDelLavoro(l.id)
      const visti = new Set<string>()
      let n = 0
      for (const v of Array.isArray(body.revisione) ? body.revisione : []) {
        const c = contenuti.find(x => x.id === v?.id && x.tipo === v?.tipo)
        if (!c || visti.has(c.id)) continue
        visti.add(c.id)
        if (v.esito === 'rifare' && String(v.motivo || '').trim()) {
          await db.from('mkt_bocciati').insert({ lavoro_id: l.id, specialista: SPEC_DI_TIPO[c.tipo] || 'social', tipo: c.tipo, contenuto_id: c.id, dove: c.dove, prima: String(c.testo).slice(0, 8000),
            motivo: String(v.motivo).slice(0, 500), lezione: String(v.lezione || v.motivo).slice(0, 500) })
          n++
        } else await segnaRevisione(c.tipo, c.id, 'ok')
      }
      // quello che il Brand Controller non ha nominato passa: non resta nascosto
      for (const c of contenuti) if (!visti.has(c.id)) await segnaRevisione(c.tipo, c.id, 'ok')
      // immagini bocciate: il Graphic Designer le rifà una volta, con il motivo (il costo della prima resta nel budget)
      let nImm = 0
      for (const v of Array.isArray(body.immagini_revisione) ? body.immagini_revisione : []) {
        if (v?.esito !== 'rifare' || !String(v.motivo || '').trim()) continue
        const { data: x } = await db.from('mkt_immagini_ia').update({ stato: 'bocciata', errore: String(v.motivo).slice(0, 300) }).eq('id', v.immagine_id).eq('lavoro_id', l.id).eq('stato', 'fatta').select('*').maybeSingle()
        if (!x || /Avoid:/.test(x.prompt)) continue
        await db.from('mkt_immagini_ia').insert({ tipo: x.tipo, rif: x.rif, lavoro_id: null, tono: x.tono, formato: x.formato, prompt: `${x.prompt}. Avoid: ${String(v.motivo).slice(0, 200)}` })
        nImm++
      }
      if (nImm) await db.rpc('mkt_immagini_sveglia').then(() => null, () => null)
      await scrive(conv, 'brand', l.tipo === 'richiesta' ? ['cliente'] : ['team'], body.messaggio)
      // i passi per rifare, prima della chiusura del direttore
      if (n) {
        const { data: spec2 } = await db.from('mkt_bocciati').select('specialista').eq('lavoro_id', l.id).is('dopo', null)
        const nuovi = [...new Set((spec2 || []).map((x: any) => `rifai:${x.specialista}`))]
        const passi: string[] = [...l.passi]
        passi.splice(l.passo + 1, 0, ...nuovi.filter(p => !passi.includes(p)))
        await db.from('mkt_ia_lavori').update({ passi }).eq('id', l.id)
        l.passi = passi
      }
      await avanza(l, `revisione: ${n} da rifare`); return risposta({ ok: true, da_rifare: n })
    }
    if (passo.startsWith('rifai:')) {
      const vietate = await paroleVietate()
      const { data: b } = await db.from('mkt_bocciati').select('*').eq('lavoro_id', l.id).eq('specialista', spec).is('dopo', null)
      const errori: string[] = []
      for (const r of Array.isArray(body.rifatti) ? body.rifatti : []) {
        const x = (b || []).find((y: any) => y.id === r?.id)
        if (!x) continue
        if (x.tipo === 'post' || x.tipo === 'post_gruppo') {
          const t = String(r.testo || '').trim()
          const e = controlla(t, vietate, 20, 3000, `rifatto ${x.dove}`)
          if (e.length) { errori.push(...e); continue }
          await db.from(TABELLA[x.tipo]).update({ testo: t, revisione: 'rifatto', rischio: rischioDi(t, null, vietate) }).eq('id', x.contenuto_id)
          await db.from('mkt_bocciati').update({ dopo: t }).eq('id', x.id)
        } else if (x.tipo === 'articolo') {
          const { data: g } = await db.from('mkt_articoli_blog').select('gruppo_id').eq('id', x.contenuto_id).maybeSingle()
          let principale = ''
          for (const v of Array.isArray(r.versioni) ? r.versioni : []) {
            if (!LINGUE.includes(v?.lingua) || !v?.contenuto) continue
            const e = controlla(String(v.contenuto), vietate, 1500, 15000, `articolo rifatto (${v.lingua})`)
            if (HTML_VIETATO.test(String(v.contenuto))) e.push(`articolo rifatto (${v.lingua}): HTML non ammesso`)
            if (e.length) { errori.push(...e); continue }
            await db.from('mkt_articoli_blog').update({ titolo: String(v.titolo || '').slice(0, 110) || undefined, estratto: v.estratto ? String(v.estratto).slice(0, 170) : undefined, contenuto: v.contenuto, revisione: 'rifatto' })
              .eq('gruppo_id', g?.gruppo_id).eq('lingua', v.lingua)
            if (v.lingua === LP()) principale = `TITOLO: ${v.titolo || ''}\n${senzaHtml(v.contenuto).slice(0, 5000)}`
          }
          if (principale) { await db.from('mkt_articoli_blog').update({ revisione: 'rifatto' }).eq('gruppo_id', g?.gruppo_id); await db.from('mkt_bocciati').update({ dopo: principale }).eq('id', x.id) }
        } else if (x.tipo === 'newsletter') {
          if (!r.contenuto?.[LP()] || !r.oggetto?.[LP()]) { errori.push(`newsletter rifatta: servono oggetto.${LP()} e contenuto.${LP()}`); continue }
          if (HTML_VIETATO.test(JSON.stringify(r.contenuto))) { errori.push('newsletter rifatta: HTML non ammesso'); continue }
          await db.from('mkt_campagne_email').update({ oggetto: r.oggetto, contenuto: r.contenuto, revisione: 'rifatto' }).eq('id', x.contenuto_id)
          await db.from('mkt_bocciati').update({ dopo: `OGGETTO: ${r.oggetto[LP()]}\n${senzaHtml(r.contenuto[LP()]).slice(0, 5000)}` }).eq('id', x.id)
        }
      }
      if (errori.length) return await rifiutato(l, { errori })
      await scrive(conv, spec, ['brand'], body.messaggio)
      await avanza(l, `rifatti da ${RUOLI[spec] || spec}`); return risposta({ ok: true })
    }
    if (passo === 'chiusura') {
      await db.rpc('mkt_direttore_risponde', { p_conv: conv, p_testo: String(body.messaggio || 'La settimana è pronta in Da approvare.').slice(0, 8000), p_azioni: Array.isArray(body.azioni) ? body.azioni : [], p_destinatari: ['cliente'] })
      await avanza(l, 'riepilogo del direttore'); return risposta({ ok: true })
    }
    if (passo === 'chat') {
      const { error } = await db.rpc('mkt_direttore_risponde', { p_conv: conv, p_testo: String(body.risposta || body.messaggio || '').slice(0, 8000) || '…', p_azioni: Array.isArray(body.azioni) ? body.azioni : [], p_destinatari: ['cliente'] })
      if (error) return await rifiutato(l, { errori: [error.message] })
      await avanza(l, 'risposta del direttore'); return risposta({ ok: true })
    }
    // Passi che producono contenuti (specialisti e richieste): li salva salva(), come sempre «da approvare»
    const campi = ['articoli', 'post', 'newsletter', 'newsletter_pro', 'post_gruppi', 'gruppi_proposti', 'annunci', 'campagne_pubblicita', 'frasi']
    const corpo: any = Object.fromEntries(campi.filter(k => body[k] !== undefined).map(k => [k, body[k]]))
    if (l.tipo === 'richiesta') {
      corpo.richiesta_id = l.richiesta_id
      if ((l.passi || []).includes('controllo')) { corpo.lavoro_contenuti = l.id; corpo.revisione_iniziale = 'attesa' }
    } else {
      corpo.giro_ia = { piano_id: l.piano_id, piano_pro_id: l.piano_pro_id }
      corpo.lavoro_contenuti = l.id
      corpo.manuale = l.manuale
      corpo.revisione_iniziale = (l.passi || []).includes('controllo') ? 'attesa' : null
    }
    const vuoto = !Object.keys(corpo).some(k => campi.includes(k) && (Array.isArray(corpo[k]) ? corpo[k].length : corpo[k]))
    if (vuoto && l.tipo === 'settimana') { await scrive(conv, spec, destinatariSpec, body.messaggio); await avanza(l, body.messaggio ? '' : 'niente da preparare'); return risposta({ ok: true, vuoto: true }) }
    const r = await salva(corpo)
    const d = await r.json().catch(() => ({}))
    if (!r.ok) return await rifiutato(l, d)
    if (l.tipo === 'settimana') await scrive(conv, spec, destinatariSpec, body.messaggio)
    if (l.tipo === 'richiesta') {
      const { data: rq } = await db.from('mkt_richieste_ia').select('tipo, dati').eq('id', l.richiesta_id).maybeSingle()
      if (rq?.dati?.conversazione_id) {
        await scrive(rq.dati.conversazione_id, spec, ['direttore'], body.messaggio)
        await scrive(rq.dati.conversazione_id, 'direttore', ['cliente'], (l.passi || []).includes('controllo') ? 'Fatto: lo passo al Brand Controller per la rilettura, poi arriva in Da approvare.' : 'Fatto: è pronto in Da approvare.')
      }
      await db.from('mkt_richieste_ia').update({ stato: 'fatta', fatta_il: ora() }).eq('id', l.richiesta_id).in('stato', ['in_coda', 'in_corso'])
    }
    await avanza(l, `${RUOLI[spec] || spec}: ${[d.articoli && `${d.articoli} articoli`, d.post && `${d.post} post`, d.newsletter && 'newsletter', d.post_gruppi && `${d.post_gruppi} post per i gruppi`, d.frasi && `${d.frasi} frasi`].filter(Boolean).join(', ') || 'fatto'}`)
    return risposta({ ok: true, ...d })
  } catch (e) {
    await fallito(l, (e as Error).message)
    return risposta({ ok: false, errore: (e as Error).message }, 500)
  }
}
// Rifiuto (422): il passo torna in coda con gli errori, il prossimo tentativo li corregge; al terzo si salta
async function rifiutato(l: any, d: any): Promise<Response> {
  const errs: string[] = d?.errori || [d?.errore || 'rifiutato']
  await fallito(l, errs.join(' | ').slice(0, 1500))
  if (l.tentativi + 1 < MAX_TENTATIVI) await db.from('mkt_ia_lavori').update({ ultimi_errori: errs.slice(0, 15) }).eq('id', l.id)
  return risposta({ ok: false, errori: errs }, 422)
}


Deno.serve(async req => {
  const chiaveMk = Deno.env.get('CHIAVE_MARKETING')
  if (!chiaveMk || req.headers.get('x-chiave-marketing') !== chiaveMk) return risposta({ errore: 'Non autorizzato' }, 401)
  await caricaLingue()
  const url = new URL(req.url)
  // Il prossimo passo da fare (IA interna mkt-ia o compito con l'abbonamento): uno alla volta
  if (req.method === 'GET' && url.searchParams.get('lavoro')) return risposta(await prossimoPasso())
  if (req.method === 'GET') return risposta(await contestoCompleto())
  if (req.method !== 'POST') return risposta({ errore: 'Metodo non ammesso' }, 405)
  let body: any
  try { body = await req.json() } catch { return risposta({ errore: 'JSON non valido' }, 400) }
  // Il risultato di un passo: { lavoro_id, passo, ...JSON del passo } oppure { lavoro_id, passo, errore }
  if (body?.lavoro_id && body?.passo) return await esitoPasso(body)
  return await salva(body)
})
