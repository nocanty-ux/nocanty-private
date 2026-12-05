import { useQuery } from '@tanstack/react-query'
import { Bot, PenLine, CheckCircle2, RefreshCw, FileText, Mail, Zap, Send, Users, Download, UserPlus, BarChart3, ArrowDown, Circle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { CANALI } from '@/lib/marketing'
import { lp } from '@/lib/lingue'

/**
 * Console marketing → scheda «Flusso e salute»: lo schema della macchina con lo stato di ogni pezzo adesso
 * (funziona / da migliorare / si è fermato / non attivo) e la salute settimana per settimana. Solo da guardare.
 */
export const STATO = {
  ok: { label: 'Funziona', colore: '#15803d', sfondo: '#f0fdf4', bordo: '#bbf7d0' },
  attenzione: { label: 'Da migliorare', colore: '#b45309', sfondo: '#fffbeb', bordo: '#fde68a' },
  fermo: { label: 'Si è fermato', colore: '#b91c1c', sfondo: '#fef2f2', bordo: '#fecaca' },
  spento: { label: 'Non attivo', colore: '#6b7280', sfondo: '#f9fafb', bordo: '#e5e7eb' },
}
const ORA = () => Date.now()
const min = n => n * 60e3
const lunediLocale = (d = new Date()) => { const r = new Date(d.toLocaleString('en-US', { timeZone: 'Europe/Zurich' })); r.setHours(0, 0, 0, 0); r.setDate(r.getDate() - ((r.getDay() + 6) % 7)); return r }
const nel = (iso, da, a) => iso && new Date(iso) >= da && new Date(iso) < a

export async function fetchTutto() {
  const da = new Date(lunediLocale().getTime() - 7 * 7 * 864e5).toISOString()
  const q = (t, c) => supabase.from('mkt_' + t).select(c).gte('created_at', da)
  const [art, post, camp, pg, gru, canali, cont, rich, auto, numeri, imp] = await Promise.all([
    q('articoli_blog', 'id, gruppo_id, lingua, stato, fonte, created_at, programmato_il, pubblicato_il'),
    q('post_social', 'id, canale, stato, fonte, created_at, programmato_il, pubblicato_il, errore'),
    q('campagne_email', 'id, stato, fonte, created_at, programmata_il, inviata_il, errore'),
    q('post_gruppi', 'id, stato, fonte, created_at, dal, pubblicato_il, errore, gruppo:mkt_gruppi_community(collegato, piattaforma)'),
    supabase.from('mkt_gruppi_community').select('id, piattaforma, stato, collegato, ultimo_errore'),
    supabase.from('mkt_canali_social').select('canale, collegato, ultimo_errore').eq('pubblico', 'principale'),
    q('contatti', 'id, created_at, newsletter'),
    supabase.from('mkt_richieste_guide').select('id, created_at, email_inviata').gte('created_at', da),
    supabase.from('mkt_email_automatiche').select('evento, attiva'),
    supabase.rpc('mkt_numeri_settimane', { p_settimane: 8 }),
    supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'marketing_ia').maybeSingle(),
  ])
  let google = null
  try { const { data } = await supabase.functions.invoke('mkt-google-dati', { body: { giorni: 28 } }); google = data || null } catch { google = null }
  let ia = false
  try { ia = !!JSON.parse(imp.data?.valore || '{}').attivo } catch { /* predefinito */ }
  return { art: art.data || [], post: post.data || [], camp: camp.data || [], pg: pg.data || [], gru: gru.data || [], canali: canali.data || [],
    cont: cont.data || [], rich: rich.data || [], auto: auto.data || [], numeri: numeri.data || [], ia, google }
}

export function statoAdesso(d) {
  const ora = ORA()
  // Il compito settimanale dell'IA gira una volta a settimana (giorno scelto all'installazione): si guardano gli ultimi 8 giorni
  const creatiIa = [...d.art.filter(a => a.fonte === 'claude'), ...d.post.filter(p => p.fonte === 'claude'), ...d.camp.filter(c => c.fonte === 'claude'), ...d.pg.filter(p => p.fonte === 'claude')]
    .filter(x => new Date(x.created_at).getTime() >= ora - 8 * 864e5)
  const tuttiCreati = [...d.art, ...d.post, ...d.camp, ...d.pg].map(x => new Date(x.created_at).getTime())
  const avviato = tuttiCreati.length && Math.min(...tuttiCreati) < ora - 8 * 864e5
  const daApprovare = [...d.art.filter(a => a.stato === 'da_approvare').map(a => a.programmato_il), ...d.post.filter(p => p.stato === 'da_approvare').map(p => p.programmato_il),
    ...d.camp.filter(c => c.stato === 'da_approvare').map(c => c.programmata_il), ...d.pg.filter(p => p.stato === 'da_approvare').map(p => p.dal)]
  const inRitardo = daApprovare.filter(t => t && new Date(t).getTime() < ora).length
  const collegati = d.canali.filter(c => c.collegato).map(c => c.canale)
  const bloccati = d.art.filter(a => a.stato === 'programmato' && new Date(a.programmato_il).getTime() < ora - min(20)).length
    + d.post.filter(p => p.stato === 'programmato' && collegati.includes(p.canale) && new Date(p.programmato_il).getTime() < ora - min(30)).length
    + d.camp.filter(c => c.stato === 'programmata' && new Date(c.programmata_il).getTime() < ora - min(20)).length
    + d.rich.filter(r => !r.email_inviata && new Date(r.created_at).getTime() < ora - min(30)).length
  const sett = x => new Date(x).getTime() >= ora - 7 * 864e5
  const tg = d.gru.filter(g => g.collegato)
  const s = {}
  s.lunedi = !d.ia ? ['spento', "Manuale: l'IA non prepara niente"] : creatiIa.length ? ['ok', `${creatiIa.length} contenuti creati negli ultimi 8 giorni`] : avviato ? ['fermo', 'Negli ultimi 8 giorni non ha creato niente'] : ['ok', 'Parte venerdì alle 9:00']
  s.tu = ['ok', d.ia ? "Automatico: decide l'IA" : 'Manuale: fai tutto tu']
  s.approva = inRitardo ? ['attenzione', `${inRitardo} con l'orario già passato`] : daApprovare.length ? ['ok', `${daApprovare.length} da approvare, in tempo`] : ['ok', 'Niente in attesa']
  s.giro = bloccati ? ['fermo', `${bloccati} contenuti dovevano già uscire`] : ['ok', 'Ogni 10 minuti, nessun ritardo']
  const usciti = d.art.filter(a => a.stato === 'pubblicato' && a.lingua === lp() && sett(a.pubblicato_il)).length
  s.blog = ['ok', `${usciti} articoli negli ultimi 7 giorni`]
  for (const k of Object.keys(CANALI)) {
    const c = d.canali.find(x => x.canale === k)
    const err = d.post.filter(p => p.canale === k && p.stato === 'errore' && sett(p.created_at)).length
    s[k] = !c?.collegato ? ['spento', 'Non collegato'] : err || c.ultimo_errore ? ['fermo', err ? `${err} post non usciti` : 'Errore di collegamento'] : ['ok', `${d.post.filter(p => p.canale === k && p.stato === 'pubblicato' && sett(p.pubblicato_il)).length} post in 7 giorni`]
  }
  const errNews = d.camp.filter(c => c.errore && c.stato === 'programmata').length
  s.newsletter = errNews ? ['fermo', 'Invio non riuscito'] : ['ok', `${(n => n === 1 ? '1 inviata' : `${n} inviate`)(d.camp.filter(c => c.stato === 'inviata' && sett(c.inviata_il)).length)} in 7 giorni`]
  const attive = d.auto.filter(e => e.attiva).length
  s.email = d.rich.some(r => !r.email_inviata && new Date(r.created_at).getTime() < ora - min(30)) ? ['fermo', 'Guide richieste non inviate'] : ['ok', `${attive} accese su ${d.auto.length}`]
  // Gruppi per piattaforma: Telegram (collegati = automatici, gli altri a mano), Facebook, WhatsApp e altri (sempre a mano)
  const attivi = g => !g.collegato && ['approvato', 'nostro'].includes(g.stato)
  const ritardoGruppi = fn => d.pg.filter(p => p.stato === 'da_pubblicare' && !p.gruppo?.collegato && fn(p.gruppo?.piattaforma) && new Date(p.dal).getTime() < ora - 2 * 864e5).length
  const manuale = (fn, vuoto) => {
    const n = d.gru.filter(g => attivi(g) && fn(g.piattaforma)).length, r = ritardoGruppi(fn)
    return !n ? ['spento', vuoto] : r ? ['attenzione', `${r} post in ritardo`] : ['ok', n === 1 ? '1 gruppo, a mano' : `${n} gruppi, a mano`]
  }
  const tgMano = d.gru.filter(g => attivi(g) && g.piattaforma === 'telegram').length
  s.telegram = tg.some(g => g.ultimo_errore) ? ['fermo', 'Un gruppo dà errore'] : tg.length ? ['ok', `${tg.length} automatic${tg.length === 1 ? 'o' : 'i'}${tgMano ? ` + ${tgMano} a mano` : ''}`]
    : tgMano ? manuale(p => p === 'telegram', '') : ['spento', 'Non collegato']
  s.gruppiFb = manuale(p => p === 'facebook', 'Nessun gruppo')
  s.whatsapp = manuale(p => !['facebook', 'telegram'].includes(p || ''), 'Nessun gruppo')
  const contSett = d.cont.filter(c => sett(c.created_at)).length
  s.guide = contSett ? ['ok', `${contSett} email lasciate in 7 giorni`] : ['attenzione', 'Nessuna email in 7 giorni']
  const gsc = d.google?.searchConsole
  s.google = !gsc ? ['attenzione', 'Dati di Google non disponibili'] : gsc.errore ? ['fermo', 'Search Console non risponde']
    : !gsc.totale?.impressioni ? ['attenzione', 'Google non mostra ancora il sito']
    : ['ok', `${Number(gsc.totale.clic || 0).toLocaleString('it-IT')} clic, ${Number(gsc.totale.impressioni).toLocaleString('it-IT')} apparizioni in 28 gg`]
  const n0 = d.numeri[0] || {}
  s.iscrizioni = (n0.iscrizioni || 0) ? ['ok', `${n0.iscrizioni} questa settimana`] : ['attenzione', 'Nessuna questa settimana']
  s.misura = (n0.visite || 0) ? ['ok', `${n0.visite} visite questa settimana`] : ['attenzione', 'Nessuna visita contata']
  return s
}

export function settimane(d) {
  const lun = lunediLocale(), righe = []
  const tutti = [...d.art, ...d.post, ...d.camp, ...d.pg].map(x => new Date(x.created_at).getTime())
  const inizio = tutti.length ? Math.min(...tutti) : Infinity  // prima di questa data la macchina non c'era ancora
  for (let i = 0; i < 520; i++) {
    const da = new Date(lun.getTime() - i * 7 * 864e5), a = new Date(da.getTime() + 7 * 864e5)
    if (i > 0 && a.getTime() <= inizio) break  // le settimane prima dell'avvio non si mostrano
    const creati = d.art.filter(x => x.lingua === lp() && nel(x.created_at, da, a)).length + d.post.filter(x => nel(x.created_at, da, a)).length
      + d.camp.filter(x => nel(x.created_at, da, a)).length + d.pg.filter(x => nel(x.created_at, da, a)).length
    const usciti = d.art.filter(x => x.lingua === lp() && x.stato === 'pubblicato' && nel(x.pubblicato_il, da, a)).length + d.post.filter(x => x.stato === 'pubblicato' && nel(x.pubblicato_il, da, a)).length
      + d.camp.filter(x => x.stato === 'inviata' && nel(x.inviata_il, da, a)).length + d.pg.filter(x => x.stato === 'pubblicato' && nel(x.pubblicato_il, da, a)).length
    const errori = d.post.filter(x => x.stato === 'errore' && nel(x.programmato_il, da, a)).length + d.pg.filter(x => x.errore && nel(x.dal, da, a)).length + d.camp.filter(x => x.errore && nel(x.programmata_il, da, a)).length
    const scaduti = [...d.art.filter(x => x.lingua === lp() && x.stato === 'da_approvare').map(x => x.programmato_il), ...d.post.filter(x => x.stato === 'da_approvare').map(x => x.programmato_il),
      ...d.camp.filter(x => x.stato === 'da_approvare').map(x => x.programmata_il)].filter(t => nel(t, da, a) && new Date(t) < new Date()).length
    const n = d.numeri.find(x => x.settimana === da.toLocaleDateString('sv-SE')) || {}
    const passata = i > 0
    const note = []
    let stato = 'ok'
    if (a.getTime() <= inizio) { righe.push({ da, creati, usciti, errori, contatti: n.contatti_guide ?? 0, iscrizioni: n.iscrizioni ?? 0, visite: n.visite ?? 0, stato: 'spento', note: 'la macchina non era ancora attiva' }); continue }
    if (errori) { stato = 'fermo'; note.push(`${errori} pubblicazioni non riuscite`) }
    if (passata && !creati) { stato = 'fermo'; note.push('nessun contenuto creato') }
    if (scaduti) { if (stato === 'ok') stato = 'attenzione'; note.push(scaduti === 1 ? '1 non approvato in tempo' : `${scaduti} non approvati in tempo`) }
    if (passata && creati && !usciti) { if (stato === 'ok') stato = 'attenzione'; note.push('niente è uscito') }
    if (!note.length) note.push(i === 0 ? 'settimana in corso' : 'tutto regolare')
    righe.push({ da, creati, usciti, errori, contatti: n.contatti_guide ?? d.cont.filter(x => nel(x.created_at, da, a)).length, iscrizioni: n.iscrizioni ?? 0, visite: n.visite ?? 0, stato, note: note.join(' · ') })
  }
  return righe
}

function Nodo({ icona: Icona, nome, s, piccolo }) {
  const [k, testo] = s || ['spento', '…']
  const st = STATO[k]
  return (
    <div className={`rounded-xl border p-3 ${piccolo ? '' : 'min-w-[220px]'}`} style={{ backgroundColor: st.sfondo, borderColor: st.bordo }}>
      <div className="flex items-center gap-2">
        <Icona className="w-4 h-4 shrink-0" style={{ color: st.colore }} />
        <span className="font-semibold text-sm text-gray-900">{nome}</span>
        <Circle className="ml-auto w-2.5 h-2.5 shrink-0" style={{ color: st.colore, fill: st.colore }} />
      </div>
      <p className="mt-1 text-xs" style={{ color: st.colore }}>{testo}</p>
    </div>
  )
}
const Freccia = () => <div className="flex justify-center py-1 text-gray-300"><ArrowDown className="w-5 h-5" /></div>

export default function MarketingFlusso({ incorporato = false }) { // eslint-disable-line react/prop-types
  const { data, dataUpdatedAt } = useQuery({ queryKey: ['mkt-flusso'], queryFn: fetchTutto, refetchInterval: 120000 })
  const s = data ? statoAdesso(data) : {}
  const righe = data ? settimane(data) : []
  const fermi = Object.values(s).filter(x => x[0] === 'fermo').length, att = Object.values(s).filter(x => x[0] === 'attenzione').length
  return (
    <div className="space-y-6">
      {!incorporato && <PageHeader title="Flusso del marketing" subtitle="Come gira la macchina: ogni pezzo con il suo stato di adesso, e sotto la salute settimana per settimana. Solo da guardare." />}

      <div className="card p-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold text-gray-900">{!data ? 'Controllo…' : fermi ? `${fermi} pezzi fermi` : att ? 'Gira, con qualcosa da migliorare' : 'Gira tutto'}</span>
        {data && att > 0 && fermi > 0 && <span className="text-gray-500">· {att} da migliorare</span>}
        {!incorporato && <span className="ml-auto inline-flex items-center gap-1 text-xs text-gray-400"><RefreshCw className="w-3 h-3" />aggiornato alle {dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '—'}</span>}
        <div className="w-full flex flex-wrap gap-4 text-xs text-gray-500">{Object.values(STATO).map(x => <span key={x.label} className="inline-flex items-center gap-1.5"><Circle className="w-2.5 h-2.5" style={{ color: x.colore, fill: x.colore }} />{x.label}</span>)}</div>
      </div>

      <div className="card p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">1 · Chi crea</p>
        <div className="grid gap-3 sm:grid-cols-2"><Nodo icona={Bot} nome="Compito settimanale (IA)" s={s.lunedi} /><Nodo icona={PenLine} nome="Giorni e orari" s={s.tu} /></div>
        <Freccia />
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">2 · Chi approva</p>
        <Nodo icona={CheckCircle2} nome="Tu, uno a uno (Da approvare)" s={s.approva} />
        <Freccia />
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">3 · Chi pubblica</p>
        <Nodo icona={RefreshCw} nome="Giro automatico (ogni 10 minuti)" s={s.giro} />
        <Freccia />
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">4 · Dove esce</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Nodo piccolo icona={FileText} nome="Blog e sito" s={s.blog} />
          {Object.entries(CANALI).map(([k, c]) => <Nodo piccolo key={k} icona={c.icona} nome={c.label} s={s[k]} />)}
          <Nodo piccolo icona={Mail} nome="Newsletter" s={s.newsletter} />
          <Nodo piccolo icona={Zap} nome="Email automatiche" s={s.email} />
          <Nodo piccolo icona={Send} nome="Telegram (automatico)" s={s.telegram} />
          <Nodo piccolo icona={Users} nome="Gruppi Facebook" s={s.gruppiFb} /><Nodo piccolo icona={Users} nome="WhatsApp e altri" s={s.whatsapp} />
        </div>
        <Freccia />
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">5 · Cosa porta</p>
        <div className="grid gap-3 sm:grid-cols-2"><Nodo icona={Download} nome="Guide gratuite (email lasciate)" s={s.guide} /><Nodo icona={UserPlus} nome="Iscrizioni" s={s.iscrizioni} /></div>
        <Freccia />
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">6 · Come si misura</p>
        <Nodo icona={BarChart3} nome="Visite, iscrizioni e Google" s={s.misura} />
        <p className="mt-3 text-center text-xs text-gray-400">↻ ogni settimana l'IA rilegge questi numeri e corregge il piano</p>
      </div>

      <div className="card p-5 overflow-x-auto">
        <p className="text-sm font-semibold text-gray-900 mb-3">Settimana per settimana</p>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-gray-400 border-b border-gray-100">
            <th className="py-2 pr-3 font-medium">Settimana</th><th className="py-2 px-2 font-medium">Stato</th><th className="py-2 px-2 font-medium text-right">Creati</th><th className="py-2 px-2 font-medium text-right">Usciti</th>
            <th className="py-2 px-2 font-medium text-right">Errori</th><th className="py-2 px-2 font-medium text-right">Email guide</th><th className="py-2 px-2 font-medium text-right">Iscrizioni</th><th className="py-2 px-2 font-medium text-right">Visite</th><th className="py-2 pl-3 font-medium">Note</th>
          </tr></thead>
          <tbody>
            {righe.map(r => (
              <tr key={r.da.toISOString()} className="border-b border-gray-50">
                <td className="py-2 pr-3 whitespace-nowrap text-gray-700">dal {r.da.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}</td>
                <td className="py-2 px-2"><span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium" style={{ backgroundColor: STATO[r.stato].sfondo, color: STATO[r.stato].colore }}><Circle className="w-2 h-2" style={{ fill: STATO[r.stato].colore }} />{STATO[r.stato].label}</span></td>
                <td className="py-2 px-2 text-right tabular-nums">{r.creati}</td><td className="py-2 px-2 text-right tabular-nums">{r.usciti}</td>
                <td className="py-2 px-2 text-right tabular-nums" style={{ color: r.errori ? '#b91c1c' : undefined }}>{r.errori}</td>
                <td className="py-2 px-2 text-right tabular-nums">{r.contatti}</td><td className="py-2 px-2 text-right tabular-nums">{r.iscrizioni}</td><td className="py-2 px-2 text-right tabular-nums">{r.visite}</td>
                <td className="py-2 pl-3 text-xs text-gray-500">{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
