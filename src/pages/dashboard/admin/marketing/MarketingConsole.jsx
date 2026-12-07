import { useQuery } from '@tanstack/react-query'
import { useNavigate, Link } from 'react-router-dom'
import { useAutomatico } from '@/components/admin/InterruttoreSteadyPost'
import { formatQuando as quandoBreve } from '@/lib/marketing'
import { FileText, Mail, Users, Sparkles, Hourglass, Clock, Send, CheckCircle2, AlertTriangle, Bot, RefreshCw, Search } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { CANALI } from '@/lib/marketing'
import { lp } from '@/lib/lingue'

/**
 * Console marketing: una sola schermata, solo da guardare, che mostra cosa succede oggi
 * e nei prossimi giorni nel reparto marketing. Nessun pulsante: per agire si va nelle altre voci.
 */

// Stati → colore e significato
const STATI = {
  uscito: { label: 'Uscito', colore: '#15803d', sfondo: '#dcfce7' },
  coda: { label: 'Esce da solo', colore: '#1d4ed8', sfondo: '#dbeafe' },
  amano: { label: 'Da pubblicare a mano', colore: '#7c3aed', sfondo: '#ede9fe' },
  attesa: { label: 'Aspetta la tua approvazione', colore: '#b45309', sfondo: '#fef3c7' },
  errore: { label: 'Errore', colore: '#b91c1c', sfondo: '#fee2e2' },
}
const statoDi = s => ({ pubblicato: 'uscito', inviata: 'uscito', programmato: 'coda', programmata: 'coda', in_invio: 'coda', da_pubblicare: 'amano', da_approvare: 'attesa', errore: 'errore' }[s] || null)
const RIGHE = [
  { id: 'blog', label: 'Blog', icona: FileText, colore: '#834520' },
  { id: 'newsletter', label: 'Newsletter', icona: Mail, colore: '#b45309' },
  ...Object.entries(CANALI).map(([id, c]) => ({ id, label: c.label, icona: c.icona, colore: c.colore })),
  { id: 'gruppi', label: 'Gruppi', icona: Users, colore: '#7c3aed' },
]
const giornoLocale = d => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' })
const oraLocale = d => new Date(d).toLocaleTimeString('it-IT', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit' })

async function fetchTutto() {
  const da = new Date(Date.now() - 864e5).toISOString(), a = new Date(Date.now() + 8 * 864e5).toISOString()
  const [art, post, news, gru, imp, canali, auto, piani, appr] = await Promise.all([
    supabase.from('mkt_articoli_blog').select('id, titolo, lingua, gruppo_id, stato, programmato_il, pubblicato_il, pubblico').in('stato', ['da_approvare', 'programmato', 'pubblicato']).or(`programmato_il.gte.${da},pubblicato_il.gte.${da}`),
    supabase.from('mkt_post_social').select('id, canale, lingua, articolo_id, stato, programmato_il, pubblicato_il, testo, pubblico').in('stato', ['da_approvare', 'programmato', 'pubblicato', 'errore']).gte('programmato_il', da).lte('programmato_il', a),
    supabase.from('mkt_campagne_email').select('id, titolo, stato, programmata_il, destinatari').in('stato', ['da_approvare', 'programmata', 'in_invio', 'inviata']).gte('programmata_il', da).lte('programmata_il', a),
    supabase.from('mkt_post_gruppi').select('id, stato, dal, testo, gruppo:mkt_gruppi_community(nome, piattaforma, collegato, pubblico)').in('stato', ['da_approvare', 'da_pubblicare', 'pubblicato']).gte('dal', da).lte('dal', a),
    supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'marketing_ia').maybeSingle(),
    supabase.from('mkt_canali_social').select('canale, collegato').eq('pubblico', 'principale'),
    supabase.from('mkt_email_automatiche').select('titolo, attiva'),
    supabase.from('mkt_marketing_piani').select('settimana, created_at').order('created_at', { ascending: false }).limit(1),
    supabase.from('mkt_impostazioni').select('chiave, valore').in('chiave', ['approvazione_automatica', 'settore_sensibile']),
  ])
  const voci = []
  const gruppiArt = {}
  for (const x of art.data || []) (gruppiArt[x.gruppo_id || x.id] ||= []).push(x)
  for (const g of Object.values(gruppiArt)) {
    const it = g.find(x => x.lingua === lp()) || g[0]
    voci.push({ id: it.id, riga: 'blog', quando: it.pubblicato_il || it.programmato_il, stato: statoDi(it.stato), titolo: it.titolo, link: `/dashboard/admin/blog/${it.id}` })
  }
  const gruppiPost = {}
  for (const x of post.data || []) (gruppiPost[`${x.articolo_id}|${x.canale}|${x.programmato_il}`] ||= []).push(x)
  for (const g of Object.values(gruppiPost)) {
    const p = g.find(x => x.lingua === lp()) || g[0]
    voci.push({ id: p.id, riga: p.canale, quando: p.pubblicato_il || p.programmato_il, stato: statoDi(p.stato), titolo: (p.testo || '').slice(0, 70), lingue: g.length, link: `/dashboard/admin/marketing/${p.pubblico === 'secondo' ? 'secondo/' : ''}social?post=${p.id}` })
  }
  for (const x of news.data || []) voci.push({ id: x.id, riga: 'newsletter', quando: x.programmata_il, stato: statoDi(x.stato), titolo: x.titolo, link: x.destinatari === 'contatti_secondo' ? '/dashboard/admin/marketing/secondo/newsletter' : `/dashboard/admin/marketing/email/${x.id}` })
  for (const x of gru.data || []) voci.push({ id: x.id, link: `/dashboard/admin/marketing/${x.gruppo?.pubblico === 'secondo' ? 'secondo/' : ''}gruppi`, riga: 'gruppi', quando: x.dal, stato: x.stato === 'da_pubblicare' && x.gruppo?.collegato ? 'coda' : statoDi(x.stato), titolo: (x.gruppo?.nome || 'Gruppo') + (x.gruppo?.collegato ? ' · automatico' : '') })
  let ia = { attivo: false }
  try { ia = { attivo: false, ...JSON.parse(imp.data?.valore || '{}') } } catch { /* predefinito */ }
  return {
    voci: voci.filter(v => v.quando && v.stato).sort((a, b) => new Date(a.quando) - new Date(b.quando)),
    ia, canali: canali.data || [], automatiche: auto.data || [], ultimoPiano: piani.data?.[0] || null,
    // Approvazione automatica dei post a basso rischio (Marketing automatico IA): accesa se non è stata spenta
    // 2.0.6: nei settori sensibili niente esce da solo
    approvaDaSola: (appr.data?.find(r => r.chiave === 'approvazione_automatica')?.valore ?? 'si') === 'si' && appr.data?.find(r => r.chiave === 'settore_sensibile')?.valore !== 'si',
  }
}

const Pallino = ({ stato, grande }) => <span className="inline-block rounded-full shrink-0" style={{ width: grande ? 12 : 9, height: grande ? 12 : 9, backgroundColor: STATI[stato]?.colore }} />

function Freccia() {
  return <div className="hidden lg:flex items-center justify-center text-gray-300"><svg width="28" height="16" viewBox="0 0 28 16"><path d="M0 8h24M18 2l6 6-6 6" stroke="currentColor" strokeWidth="2" fill="none" /></svg></div>
}

// «Vai»: porta al primo contenuto dell'avviso non ancora aperto; tornando qui, al successivo
function vaiAlProssimo(chiave, voci, navigate) {
  let visti = []
  try { visti = JSON.parse(sessionStorage.getItem('console-visti-' + chiave) || '[]') } catch { /* vuoto */ }
  let v = voci.find(x => !visti.includes(x.id))
  if (!v) { visti = []; v = voci[0] }
  try { sessionStorage.setItem('console-visti-' + chiave, JSON.stringify([...visti, v.id])) } catch { /* niente */ }
  navigate(v.link)
}

// Il riepilogo in cima alla Console (1.5.0): quattro numeri e «Cosa aspetta te», con il link dritto a ogni cosa
function Riepilogo({ diOggi, giorniVuoti }) {
  const { data: automatico = false } = useAutomatico()
  const { data: c = {} } = useQuery({ queryKey: ['admin-contatori'], queryFn: async () => (await supabase.rpc('mkt_contatori')).data || {}, refetchInterval: 60000 })
  const { data: numeri = [] } = useQuery({ queryKey: ['mkt-ia-numeri'], queryFn: async () => (await supabase.rpc('mkt_numeri_settimane', { p_settimane: 8 })).data || [] })
  const { data: giro } = useQuery({ queryKey: ['mkt-console-giro'], queryFn: async () => (await supabase.from('mkt_ia_lavori').select('stato, aggiornato_il, esito').eq('tipo', 'settimana').order('creato_il', { ascending: false }).limit(1).maybeSingle()).data })
  const sett = numeri[0] || {}, prima = numeri[1] || {}
  const daApprovare = Number(c.contenuti || 0), frasi = Number(c.frasi || 0), rossi = Number(c.allarmi || 0), gialli = Number(c.allarmi_gialli || 0)
  // la settimana in corso è parziale: si mostra accanto al totale della settimana prima, senza percentuali che a inizio settimana ingannano
  const decisioni = Number(c.direttore_decisioni || 0), bocciati = Number(c.direttore_bocciati || 0), erroriIa = Number(c.direttore_errori || 0)
  const B = '/dashboard/admin'
  const Numero = ({ etichetta, valore, nota, colore, to }) => (
    <Link to={to} className="card p-4 hover:shadow-md transition-shadow">
      <p className="text-xs text-gray-500">{etichetta}</p>
      <p className={`mt-1 text-2xl font-semibold ${colore || 'text-gray-900'}`}>{valore}</p>
      {nota && <p className="text-xs text-gray-400">{nota}</p>}
    </Link>
  )
  const cose = [
    // anche in Manuale: lì arrivano le bozze chieste all'IA
    ...(daApprovare - frasi > 0 ? [{ testo: `${daApprovare - frasi} contenuti da approvare`, to: `${B}/marketing/in-attesa` }] : []),
    ...(decisioni > 0 ? [{ testo: `${decisioni} ${decisioni === 1 ? 'decisione del direttore aspetta' : 'decisioni del direttore aspettano'} il tuo Sì`, to: `${B}/marketing/ia` }] : []),
    ...(bocciati > 0 ? [{ testo: `${bocciati} ${bocciati === 1 ? 'post bocciato aspetta' : 'post bocciati aspettano'} la tua conferma`, to: `${B}/marketing/ia/bocciati` }] : []),
    ...(erroriIa > 0 ? [{ testo: `${erroriIa} ${erroriIa === 1 ? 'richiesta al team non è riuscita' : 'richieste al team non sono riuscite'}`, to: `${B}/marketing/ia/lavori` }] : []),
    ...(frasi > 0 ? [{ testo: `${frasi} frasi del giorno da approvare, a blocchi di 25`, to: `${B}/marketing/in-attesa` }] : []),
    ...(rossi > 0 ? [{ testo: `${rossi} ${rossi === 1 ? 'guasto' : 'guasti'} negli Allarmi`, to: `${B}/allarmi`, rosso: true }] : []),
    ...(gialli > 0 ? [{ testo: `${gialli} ${gialli === 1 ? 'cosa' : 'cose'} da controllare negli Allarmi`, to: `${B}/allarmi` }] : []),
    // In Manuale: i giorni dei prossimi 7 senza niente in uscita
    ...(!automatico && giorniVuoti > 0 ? [{ testo: `${giorniVuoti} ${giorniVuoti === 1 ? 'giorno' : 'giorni'} dei prossimi 7 senza contenuti: riempili nel Calendario`, to: `${B}/marketing/calendario` }] : []),
  ]
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Numero etichetta="Da approvare" valore={daApprovare} colore={daApprovare ? 'text-amber-600' : undefined} to={`${B}/marketing/in-attesa`} nota={frasi ? `di cui ${frasi} frasi del giorno` : null} />
        <Numero etichetta="Escono oggi" valore={diOggi} to={`${B}/marketing/calendario`} />
        <Numero etichetta="Visite questa settimana" valore={Number(sett.visite || 0).toLocaleString('it-IT')} to={`${B}/marketing/obiettivi`} nota={`finora · settimana prima ${Number(prima.visite || 0).toLocaleString('it-IT')} · iscrizioni ${Number(sett.iscrizioni || 0)}`} />
        <Numero etichetta="Allarmi" valore={rossi || (gialli ? `${gialli} da controllare` : 'tutto a posto')} colore={rossi ? 'text-red-600' : gialli ? 'text-amber-600' : 'text-emerald-600'} to={`${B}/allarmi`} />
      </div>
      <div className="card p-4">
        <p className="text-sm font-semibold text-gray-900">Cosa aspetta te</p>
        {!cose.length && <p className="mt-1 text-sm text-gray-500">Niente da fare adesso.</p>}
        {cose.map(x => <Link key={x.testo} to={x.to} className={`mt-1.5 flex items-center justify-between gap-2 text-sm hover:underline ${x.rosso ? 'text-red-700' : 'text-gray-700'}`}><span>{x.testo}</span><span className="text-gray-300">→</span></Link>)}
        {automatico && <p className="mt-3 border-t border-gray-100 pt-2 text-xs text-gray-500">Riunione del team: {giro ? `l'ultima ${quandoBreve(giro.aggiornato_il)}, ${giro.stato === 'fatto' ? 'finita' : giro.stato === 'errore' ? 'non riuscita' : 'in corso'}` : 'nessuna ancora'} · la prossima venerdì alle 9:00. <Link to={`${B}/marketing/ia`} className="underline">Apri la chat</Link></p>}
      </div>
    </div>
  )
}

export default function MarketingConsole() {
  const navigate = useNavigate()
  const { data, dataUpdatedAt } = useQuery({ queryKey: ['mkt-console'], queryFn: fetchTutto, refetchInterval: 60000 })
  const voci = data?.voci || []
  const oggi = giornoLocale(new Date())
  const diOggi = voci.filter(v => giornoLocale(v.quando) === oggi)
  const futuro = voci.filter(v => new Date(v.quando) > new Date())
  const conta = s => futuro.filter(v => v.stato === s).length
  const collegati = (data?.canali || []).filter(c => c.collegato).map(c => c.canale)
  const attive = (data?.automatiche || []).filter(e => e.attiva).length
  const giorni = Array.from({ length: 7 }, (_, i) => giornoLocale(Date.now() + i * 864e5))

  // Avvisi: solo quello che cambia cosa succede
  const avvisi = []
  const urgenti = futuro.filter(v => v.stato === 'attesa' && new Date(v.quando) - Date.now() < 864e5)
  if (urgenti.length) avvisi.push({ chiave: 'urgenti', voci: urgenti, tipo: 'attesa', testo: `${urgenti.length} ${urgenti.length === 1 ? 'contenuto esce' : 'contenuti escono'} entro 24 ore ma non ${urgenti.length === 1 ? 'è approvato' : 'sono approvati'}: se non li approvi, non escono${data?.approvaDaSola ? ' (tranne i post a basso rischio, che escono da soli)' : ''}.` })
  const sociaiFermi = futuro.filter(v => CANALI[v.riga] && v.stato === 'coda' && !collegati.includes(v.riga))
  if (sociaiFermi.length) avvisi.push({ chiave: 'fermi', voci: [{ id: 'canali', link: '/dashboard/admin/marketing/canali' }], etichetta: 'Collega i social', tipo: 'errore', testo: `${sociaiFermi.length === 1 ? '1 post programmato' : `${sociaiFermi.length} post programmati`} su social non collegati (${[...new Set(sociaiFermi.map(v => CANALI[v.riga].label))].join(', ')}): non ${sociaiFermi.length === 1 ? 'uscirà' : 'usciranno'} finché il canale non è collegato.` })
  const aMano = diOggi.filter(v => v.stato === 'amano')
  if (aMano.length) avvisi.push({ chiave: 'amano', voci: aMano, tipo: 'amano', testo: aMano.length === 1 ? "Oggi c'è 1 post da pubblicare a mano nei gruppi." : `Oggi ci sono ${aMano.length} post da pubblicare a mano nei gruppi.` })
  const errori = voci.filter(v => v.stato === 'errore')
  if (errori.length) avvisi.push({ chiave: 'errori', voci: errori, tipo: 'errore', testo: errori.length === 1 ? '1 pubblicazione non è riuscita.' : `${errori.length} pubblicazioni non sono riuscite.` })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Console</h1>
          <p className="text-sm text-gray-500">Il riepilogo del marketing: cosa aspetta te, cosa esce oggi e nei prossimi giorni.</p>
        </div>
        <p className="text-xs text-gray-400 inline-flex items-center gap-1"><RefreshCw className="w-3 h-3" />aggiornata alle {dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '—'}</p>
      </div>

      <Riepilogo diOggi={diOggi.length} giorniVuoti={giorni.filter(g => !voci.some(v => giornoLocale(v.quando) === g)).length} />

      {/* Lo stato in 4 riquadri */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4"><p className="text-xs text-gray-500">Chi decide cosa e quando</p><p className="mt-1 font-semibold text-gray-900 inline-flex items-center gap-1.5"><Sparkles className="w-4 h-4" style={{ color: data?.ia.attivo ? '#15803d' : '#9ca3af' }} />{data?.ia.attivo ? "L'IA (automatico)" : 'Tu (manuale)'}</p></div>
        <div className="card p-4"><p className="text-xs text-gray-500">Prossimo giro dell'IA</p><p className="mt-1 font-semibold text-gray-900">{data?.ia.attivo ? 'Ogni venerdì alle 9:00' : 'Spento (manuale)'}</p></div>
        <div className="card p-4"><p className="text-xs text-gray-500">Social collegati</p><p className="mt-1 font-semibold text-gray-900">{collegati.length} su {Object.keys(CANALI).length} {collegati.length ? <span className="text-xs font-normal text-gray-500">({collegati.map(c => CANALI[c]?.label).join(', ')})</span> : <span className="text-xs font-normal text-gray-500">— i post social non escono</span>}</p></div>
        <div className="card p-4"><p className="text-xs text-gray-500">Email automatiche accese</p><p className="mt-1 font-semibold text-gray-900">{attive} su {(data?.automatiche || []).length}</p></div>
      </div>

      {/* Avvisi */}
      {avvisi.length > 0 && (
        <div className="space-y-2">
          {avvisi.map((a, i) => (
            <div key={i} className="rounded-xl px-4 py-3 text-sm flex items-start gap-2" style={{ backgroundColor: STATI[a.tipo].sfondo, color: STATI[a.tipo].colore }}>
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /><span className="flex-1">{a.testo}</span>
              {a.voci?.some(v => v.link) && (
                <button onClick={() => vaiAlProssimo(a.chiave, [...a.voci].filter(v => v.link).sort((x, y) => new Date(x.quando || 0) - new Date(y.quando || 0)), navigate)}
                  className="shrink-0 rounded-lg bg-white/70 px-3 py-1 text-xs font-semibold hover:bg-white" style={{ color: STATI[a.tipo].colore }}>
                  {a.etichetta || (a.voci.length > 1 ? `Vai al prossimo (${a.voci.length})` : 'Vai al problema')} →
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Il flusso */}
      <div className="card p-5">
        <p className="text-sm font-semibold text-gray-900 mb-4">Il percorso di ogni contenuto</p>
        <div className="grid gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
          <div className="rounded-xl border border-gray-200 p-4"><Bot className="w-5 h-5 text-gray-500" /><p className="mt-2 text-sm font-semibold text-gray-900">1. L'IA scrive</p><p className="text-xs text-gray-500">Ogni venerdì alle 9:00: articoli, post, newsletter e post per i gruppi.</p><p className="mt-2 text-xs text-gray-400">{data?.ultimoPiano ? `Ultimo piano: settimana del ${new Date(data.ultimoPiano.settimana + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}` : 'Tu puoi aggiungere contenuti tuoi in qualsiasi momento.'}</p></div>
          <Freccia />
          <div className="rounded-xl p-4" style={{ backgroundColor: STATI.attesa.sfondo }}><Hourglass className="w-5 h-5" style={{ color: STATI.attesa.colore }} /><p className="mt-2 text-sm font-semibold text-gray-900">2. Aspetta te</p><p className="text-3xl font-bold" style={{ color: STATI.attesa.colore }}>{conta('attesa')}</p><p className="text-xs text-gray-600">da approvare in Da approvare</p></div>
          <Freccia />
          <div className="rounded-xl p-4" style={{ backgroundColor: STATI.coda.sfondo }}><Clock className="w-5 h-5" style={{ color: STATI.coda.colore }} /><p className="mt-2 text-sm font-semibold text-gray-900">3. In coda</p><p className="text-3xl font-bold" style={{ color: STATI.coda.colore }}>{conta('coda')}</p><p className="text-xs text-gray-600">approvati, escono da soli all'ora prevista</p><p className="mt-2 text-xs" style={{ color: STATI.amano.colore }}>+ {conta('amano')} per i gruppi, da pubblicare a mano</p></div>
          <Freccia />
          <div className="rounded-xl p-4" style={{ backgroundColor: STATI.uscito.sfondo }}><Send className="w-5 h-5" style={{ color: STATI.uscito.colore }} /><p className="mt-2 text-sm font-semibold text-gray-900">4. Esce</p><p className="text-3xl font-bold" style={{ color: STATI.uscito.colore }}>{diOggi.filter(v => v.stato === 'uscito').length}<span className="text-base font-medium text-gray-500"> / {diOggi.length}</span></p><p className="text-xs text-gray-600">usciti oggi, sul totale previsto per oggi</p></div>
        </div>
      </div>

      {/* Oggi */}
      <div className="card p-5">
        <p className="text-sm font-semibold text-gray-900">Oggi, {new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        {diOggi.length === 0 ? <p className="mt-3 text-sm text-gray-500">Oggi non è prevista nessuna uscita.</p> : (
          <div className="mt-4 space-y-2">
            {diOggi.map((v, i) => {
              const r = RIGHE.find(x => x.id === v.riga)
              const passato = new Date(v.quando) <= new Date()
              return (
                <div key={i} className="flex items-center gap-3 rounded-lg px-3 py-2" style={{ backgroundColor: passato ? '#f9fafb' : 'transparent' }}>
                  <span className="w-12 text-sm tabular-nums text-gray-500">{oraLocale(v.quando)}</span>
                  {r && <r.icona className="w-4 h-4 shrink-0" style={{ color: r.colore }} />}
                  <span className="w-24 text-sm text-gray-700">{r?.label}</span>
                  <span className="flex-1 truncate text-sm text-gray-900">{v.titolo}</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ backgroundColor: STATI[v.stato].sfondo, color: STATI[v.stato].colore }}><Pallino stato={v.stato} />{STATI[v.stato].label}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Prossimi 7 giorni */}
      <div className="card p-5 overflow-x-auto">
        <p className="text-sm font-semibold text-gray-900 mb-3">I prossimi 7 giorni</p>
        <table className="w-full text-sm">
          <thead><tr><th className="text-left py-1.5 pr-3 font-normal text-xs text-gray-400"></th>
            {giorni.map(g => <th key={g} className="py-1.5 px-1 font-medium text-xs text-gray-500 capitalize">{g === oggi ? 'Oggi' : new Date(g + 'T12:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' })}</th>)}</tr></thead>
          <tbody>
            {RIGHE.map(r => (
              <tr key={r.id} className="border-t border-gray-100">
                <td className="py-2 pr-3 whitespace-nowrap"><span className="inline-flex items-center gap-1.5 text-gray-700"><r.icona className="w-4 h-4" style={{ color: r.colore }} />{r.label}</span></td>
                {giorni.map(g => {
                  const qui = voci.filter(v => v.riga === r.id && giornoLocale(v.quando) === g)
                  return <td key={g} className="py-2 px-1 text-center"><span className="inline-flex flex-wrap justify-center gap-1">{qui.map((v, i) => <span key={i} title={`${oraLocale(v.quando)} · ${STATI[v.stato].label} · ${v.titolo}`}><Pallino stato={v.stato} grande /></span>)}</span></td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-500">{Object.values(STATI).map(s => <span key={s.label} className="inline-flex items-center gap-1.5"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.colore }} />{s.label}</span>)}</div>
      </div>

      {/* Cosa gira da solo */}
      <div className="card p-5">
        <p className="text-sm font-semibold text-gray-900 mb-3">Cosa gira da solo, senza che tu faccia niente</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { icona: Bot, quando: 'Ogni venerdì alle 9:00', cosa: data?.ia.attivo ? `L'IA prepara i contenuti della settimana (decide lei giorni e orari).` : `L'IA è spenta (manuale): i contenuti li crei e li programmi tu.` },
            { icona: Clock, quando: 'Ogni 10 minuti', cosa: 'Escono articoli, post social e newsletter approvati, quando arriva la loro ora. Il sito si aggiorna da solo.' },
            { icona: Mail, quando: 'Quando succede qualcosa', cosa: `Partono le email automatiche accese (${attive}): iscrizione, richieste, promemoria e altre.` },
            { icona: Search, quando: 'Ogni lunedì mattina', cosa: "Ti arriva l'email con il riepilogo di Google della settimana (visite e ricerche), se è accesa in Email automatiche." },
            { icona: Users, quando: 'Ogni 10 minuti / a mano', cosa: 'Gruppi e canali Telegram collegati: escono da soli post approvati, newsletter, articoli e una guida a settimana. Gli altri gruppi li pubblichi tu da Gruppi e community → Da pubblicare.' },
            data?.approvaDaSola
              ? { icona: CheckCircle2, quando: "All'orario di uscita", cosa: "I post social e per i gruppi a basso rischio che non hai approvato escono lo stesso (approvazione automatica, in Direttore IA → Regole e istruzioni). Articoli e newsletter escono solo dopo il tuo sì in Da approvare." }
              : { icona: CheckCircle2, quando: 'Mai da solo', cosa: "L'approvazione: ogni contenuto esce solo dopo il tuo sì in Da approvare." },
          ].map((x, i) => (
            <div key={i} className="flex gap-3 rounded-xl border border-gray-100 p-3">
              <x.icona className="w-5 h-5 shrink-0 text-gray-400" />
              <div><p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{x.quando}</p><p className="text-sm text-gray-800">{x.cosa}</p></div>
            </div>
          ))}
        </div>
      </div>

    </div>
  )
}
