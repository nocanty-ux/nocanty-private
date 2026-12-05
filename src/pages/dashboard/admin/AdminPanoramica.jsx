import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Trophy, UserPlus, Mail, Download, Briefcase, Star, Gift, Banknote, CalendarDays, RefreshCw } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'
import { useAvvisi } from '@/components/AvvisiAdmin'
import { useAggiunte } from '@/lib/aggiunte'

/**
 * Panoramica: il cruscotto di tutto. In alto la linea delle prossime 48 ore (cosa esce e cosa aspetta te),
 * poi i numeri principali, l'andamento, il percorso dal sito al cliente, social, liste, incassi,
 * ingranaggi e ultime novità. Si aggiorna da sola ogni minuto.
 */
const B = '/dashboard/admin'
const C = { rame: '#14100e', sky: '#2f6f9f', ok: '#3f7d5a', warn: '#b7791f', bad: '#b42318', muted: '#7a6a5e', line: '#e8ddd0' }
const CANALE = {
  facebook: ['#1877F2', 'f', 'Facebook'], instagram: ['#C13584', 'ig', 'Instagram'], linkedin: ['#0A66C2', 'in', 'LinkedIn'], tiktok: ['#111111', 'tt', 'TikTok'],
  blog: ['#14100e', 'b', 'Blog'], newsletter: ['#b7791f', 'n', 'Newsletter'], gruppi: ['#7c3aed', 'g', 'Gruppi'],
}
const fmt = n => Number(n || 0).toLocaleString('it-IT')
const ora = iso => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' })
const giorno = iso => new Date(iso).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', timeZone: 'Europe/Zurich' })

function useLarghezza() {
  const rif = useRef(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    if (!rif.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
    ro.observe(rif.current)
    return () => ro.disconnect()
  }, [])
  return [rif, w]
}

function Segmenti({ valore, scelte, onChange, etichetta }) {
  return (
    <div role="group" aria-label={etichetta} className="inline-flex rounded-xl border border-gray-200 bg-white p-1">
      {scelte.map(([v, l]) => (
        <button key={v} aria-pressed={valore === v} onClick={() => onChange(v)}
          className={`rounded-lg px-3 py-1.5 text-sm transition-transform active:scale-[.97] ${valore === v ? 'bg-bordeaux-50 font-semibold text-bordeaux-700' : 'text-gray-500 hover:text-gray-800'}`}>{l}</button>
      ))}
    </div>
  )
}

/** La linea delle prossime 48 ore */
function Linea48({ voci }) {
  const navigate = useNavigate()
  const [rif, w] = useLarghezza()
  const [aperto, setAperto] = useState(null)
  const adesso = Date.now()
  const x = iso => Math.min(1, Math.max(0, (new Date(iso).getTime() - adesso) / (48 * 36e5)))
  useEffect(() => {
    const chiudi = e => e.key === 'Escape' && setAperto(null)
    document.addEventListener('keydown', chiudi)
    return () => document.removeEventListener('keydown', chiudi)
  }, [])
  const v = aperto != null ? voci[aperto] : null
  const stato = s => ({ da_approvare: ['Aspetta la tua approvazione', C.bad], programmato: ['Approvato: esce da solo', C.ok], a_mano: ['Da pubblicare a mano', '#7c3aed'] }[s] || [s, C.muted])
  return (
    <section className="card relative p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-900">Le prossime 48 ore</h2>
        <div className="flex flex-wrap gap-3 text-xs text-gray-500">
          <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: '#fbe4e1' }} />entro 24 ore</span>
          <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: '#fbeed3' }} />entro 48 ore</span>
          <span>bordo tratteggiato = aspetta la tua approvazione</span>
        </div>
      </div>
      <div ref={rif} className="relative mt-4 h-28">
        <div className="absolute inset-x-0 top-6 bottom-6 flex overflow-hidden rounded-lg"><div className="w-1/2" style={{ background: '#fbe4e1' }} /><div className="w-1/2" style={{ background: '#fbeed3' }} /></div>
        {[0, 6, 12, 18, 24, 30, 36, 42, 48].map(h => (
          <div key={h}>
            <div className="absolute top-6 bottom-6 w-px bg-white/70" style={{ left: `${(h / 48) * 100}%` }} />
            {(w > 560 || h % 12 === 0) && <span className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap text-[11px] text-gray-500" style={{ left: `${Math.min(96, Math.max(4, (h / 48) * 100))}%` }}>
              {h === 0 ? 'adesso' : h === 24 ? 'tra 24 ore' : h === 48 ? 'tra 48 ore' : ora(new Date(adesso + h * 36e5))}</span>}
          </div>
        ))}
        <div className="absolute top-3 bottom-3 left-0 w-0.5 bg-gray-900" />
        {voci.map((e, i) => {
          const [col, sigla] = CANALE[e.tipo] || ['#7a6a5e', '•']
          const pend = e.stato === 'da_approvare'
          return (
            <button key={i} onClick={() => setAperto(aperto === i ? null : i)} aria-label={`${e.titolo}, ${ora(e.quando)}`}
              className="absolute grid h-8 w-8 -translate-x-1/2 place-items-center rounded-full border-2 border-white text-[11px] font-extrabold text-white shadow transition-transform hover:scale-110 active:scale-95"
              style={{ left: `${x(e.quando) * 100}%`, top: i % 2 ? 46 : 18, background: col, outline: pend ? `2px dashed ${new Date(e.quando) - adesso < 864e5 ? C.bad : C.warn}` : 'none', outlineOffset: 3 }}>{sigla}</button>
          )
        })}
        {!voci.length && <p className="absolute inset-x-0 top-10 text-center text-sm text-gray-500">Nelle prossime 48 ore non esce niente.</p>}
      </div>
      {v && (
        <div role="dialog" className="mt-3 rounded-xl border border-gray-200 bg-white p-4 shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900">{v.titolo} · {giorno(v.quando)} alle {ora(v.quando)}</p>
              <p className="mt-1 text-sm text-gray-600 line-clamp-2">{v.testo}</p>
              <p className="mt-1 text-xs font-medium" style={{ color: stato(v.stato)[1] }}>{stato(v.stato)[0]}</p>
            </div>
            <button onClick={() => navigate(v.link)} className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-bordeaux-700 hover:underline">Apri<ChevronRight className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      )}
    </section>
  )
}

function Scintilla({ serie, colore }) {
  const s = serie?.length ? serie : [0, 0]
  const mx = Math.max(...s), mn = Math.min(...s)
  const p = s.map((v, i) => `${((i / (s.length - 1)) * 200).toFixed(1)},${(35 - ((v - mn) / (mx - mn || 1)) * 30).toFixed(1)}`).join(' ')
  return <svg viewBox="0 0 200 38" preserveAspectRatio="none" className="mt-2 h-9 w-full"><polyline points={p} fill="none" stroke={colore} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>
}

function Numero({ titolo, valore, nuovi, prima, colore, serie, link, nota, spento, giorni }) {
  const navigate = useNavigate()
  const diff = (nuovi ?? 0) - (prima ?? 0)
  return (
    <button onClick={() => navigate(link)} disabled={spento}
      className={`card flex flex-col p-4 text-left transition-colors hover:border-bordeaux-300 ${spento ? 'opacity-50' : ''}`}>
      <span className="text-sm text-gray-500">{titolo}</span>
      <span className="text-4xl font-bold tabular-nums tracking-tight text-gray-900">{spento ? '—' : fmt(valore)}</span>
      <span className="text-xs font-semibold" style={{ color: spento ? C.muted : diff > 0 ? C.ok : diff < 0 ? C.bad : C.muted }}>
        {spento ? 'non riguarda questo pubblico' : nota || `${nuovi > 0 ? '+' : ''}${fmt(nuovi)} negli ultimi ${giorni} giorni${prima != null ? ` (prima ${fmt(prima)})` : ''}`}
      </span>
      <Scintilla serie={serie} colore={colore} />
    </button>
  )
}

function Andamento({ dati, giorni }) {
  const [rif, W] = useLarghezza()
  const H = 230, pl = 40, pr = 36, pt = 12, pb = 26
  const d = dati || []
  const mv = Math.max(1, ...d.map(x => x.visite)) * 1.15, mi = Math.max(1, ...d.map(x => x.iscritti)) * 1.2
  const X = i => pl + (d.length > 1 ? (i * (W - pl - pr)) / (d.length - 1) : (W - pl - pr) / 2)
  const Yv = v => H - pb - (v / mv) * (H - pt - pb), Yi = v => H - pb - (v / mi) * (H - pt - pb)
  const etichetta = x => giorni <= 7 ? new Date(x.da + 'T12:00').toLocaleDateString('it-IT', { weekday: 'short' }) : new Date(x.da + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
  return (
    <div ref={rif} className="relative h-[230px]">
      {W > 0 && d.length > 0 && (
        <svg width={W} height={H} className="absolute inset-0" role="img" aria-label="Visite e nuovi iscritti">
          {[0, 1, 2, 3].map(k => {
            const y = pt + (k * (H - pt - pb)) / 3
            return <g key={k}><line x1={pl} x2={W - pr} y1={y} y2={y} stroke={C.line} />
              <text x={pl - 6} y={y + 4} fontSize="11" textAnchor="end" fill={C.muted}>{fmt(Math.round(mv * (1 - k / 3)))}</text>
              <text x={W - pr + 6} y={y + 4} fontSize="11" fill={C.sky}>{Math.round(mi * (1 - k / 3))}</text></g>
          })}
          <path d={`M${X(0)},${H - pb} ${d.map((x, i) => `L${X(i)},${Yv(x.visite)}`).join(' ')} L${X(d.length - 1)},${H - pb} Z`} fill={C.rame} opacity=".1" />
          <polyline points={d.map((x, i) => `${X(i)},${Yv(x.visite)}`).join(' ')} fill="none" stroke={C.rame} strokeWidth="2.4" strokeLinejoin="round" />
          <polyline points={d.map((x, i) => `${X(i)},${Yi(x.iscritti)}`).join(' ')} fill="none" stroke={C.sky} strokeWidth="2.4" strokeLinejoin="round" />
          {d.map((x, i) => <g key={i}>
            <circle cx={X(i)} cy={Yi(x.iscritti)} r="3.2" fill={C.sky}><title>{`${etichetta(x)}: ${fmt(x.visite)} visite, ${x.iscritti} iscritti`}</title></circle>
            {(W > 560 || i % 2 === 0) && <text x={X(i)} y={H - 6} fontSize="11" textAnchor="middle" fill={C.muted}>{etichetta(x)}</text>}
          </g>)}
        </svg>
      )}
    </div>
  )
}

const ICONE = { iscritta: UserPlus, secondo: Briefcase, newsletter: Mail, guida: Download, pagamento: Banknote, traguardo: Trophy, recensione: Star, passaparola: Gift, eventi: CalendarDays }
const STATO_COL = { ok: C.ok, attenzione: C.warn, rotto: C.bad, spento: '#a8998c' }

export default function AdminPanoramica() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [pub, setPub] = useState('tutti')
  const [giorni, setGiorni] = useState(30)
  const { data: p = {}, dataUpdatedAt, isFetching, refetch } = useQuery({
    queryKey: ['panoramica', giorni, pub],
    queryFn: async () => { const { data, error } = await supabase.rpc('mkt_panoramica', { p_giorni: giorni, p_pubblico: pub }); if (error) throw error; return data || {} },
    refetchInterval: 60000, placeholderData: prev => prev,
  })
  const { data: ingranaggi = [] } = useQuery({
    queryKey: ['allarmi'],
    queryFn: async () => { const [a, b] = await Promise.all([supabase.rpc('mkt_stato_ingranaggi'), supabase.rpc('mkt_stato_siti')]); return [...(a.data || []), ...(b.data || [])] },
    refetchInterval: 60000,
  })
  const { data: avvisi = {} } = useAvvisi()
  const conSecondo = (useAggiunte() || []).includes('secondo_pubblico')
  const k = p.kpi || {}
  const prossime = p.prossime || []
  const daApprovare = prossime.filter(v => v.stato === 'da_approvare')
  const entro24 = daApprovare.filter(v => new Date(v.quando) - Date.now() < 864e5).length
  const rotti = ingranaggi.filter(v => v.stato === 'rotto').length
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Europe/Zurich' }))
  const nome = profile?.nome || 'Antonio Nocera'
  const frase = [
    rotti ? `${rotti} ${rotti === 1 ? 'ingranaggio rotto' : 'ingranaggi rotti'}: guarda gli Allarmi.` : 'Tutto funziona.',
    daApprovare.length ? `${entro24} ${entro24 === 1 ? 'cosa' : 'cose'} da approvare entro 24 ore e ${daApprovare.length - entro24} entro 48.` : 'Niente da approvare nelle prossime 48 ore.',
  ].join(' ')
  const percorso = p.percorso || []
  const maxP = Math.max(1, ...percorso.map(x => x.n))
  const mesi = p.incassi?.mesi || []
  const maxM = Math.max(1, ...mesi.map(m => Number(m.importo)))
  const totListe = Math.max(1, ...(p.liste || []).map(l => l.n))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">{h < 12 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera'}, {nome}</h1>
          <p className="mt-1 max-w-2xl text-gray-600"><span className={rotti ? 'font-semibold text-red-700' : ''}>{frase}</span>{k.newsletter && ` In ${giorni} giorni: ${fmt(k.newsletter.nuovi)} nuovi iscritti e ${fmt(k.richieste?.nuovi)} richieste.`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {conSecondo && <Segmenti etichetta="Pubblico" valore={pub} onChange={setPub} scelte={[['tutti', 'Tutti'], ['principale', 'Imprenditori'], ['secondo', 'Academy']]} />}
          <Segmenti etichetta="Periodo" valore={giorni} onChange={setGiorni} scelte={[[7, '7 giorni'], [30, '30 giorni'], [90, '90 giorni']]} />
          <button onClick={() => refetch()} title={dataUpdatedAt ? `Aggiornato alle ${new Date(dataUpdatedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : ''} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} /></button>
        </div>
      </div>

      <Linea48 voci={prossime} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero titolo="Iscritti alla newsletter" valore={k.newsletter?.ora} nuovi={k.newsletter?.nuovi} prima={k.newsletter?.nuovi_prima} colore={C.sky} serie={k.newsletter?.serie} link={`${B}/newsletter`} giorni={giorni} spento={pub === 'secondo'} />
        <Numero titolo="Progetti proposti" valore={k.richieste?.ora} nuovi={k.richieste?.nuovi} prima={k.richieste?.nuovi_prima} colore={C.rame} serie={k.richieste?.serie} link={`${B}/marketing`} giorni={giorni} spento={pub === 'secondo'}
          nota={k.richieste?.da_leggere ? `${k.richieste.da_leggere} da leggere` : undefined} />
        {conSecondo && <Numero titolo="Iscritti al pubblico Academy" valore={k.pubblico_2?.ora} nuovi={k.pubblico_2?.nuovi} prima={k.pubblico_2?.nuovi_prima} colore={C.ok} serie={k.pubblico_2?.serie} link={`${B}/marketing/secondo/contatti`} giorni={giorni} spento={pub === 'principale'}
          nota={k.pubblico_2 && !k.pubblico_2.ora ? `${fmt(k.pubblico_2.contatti)} contatti interessati` : undefined} />}
        <Numero titolo="Visite al sito" valore={k.visite?.ora} nuovi={k.visite?.ora} prima={k.visite?.prima} colore={C.warn} serie={k.visite?.serie} link={`${B}/marketing/statistiche`} giorni={giorni}
          nota={k.visite ? `${k.visite.prima ? `${k.visite.ora >= k.visite.prima ? '▲' : '▼'} ${Math.abs(Math.round(((k.visite.ora - k.visite.prima) / k.visite.prima) * 100))}% rispetto ai ${giorni} giorni prima` : `negli ultimi ${giorni} giorni`}` : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-gray-900">Visite e nuovi iscritti</h2>
            <div className="flex gap-3 text-xs text-gray-500"><span><i className="mr-1 inline-block h-0.5 w-3.5 align-middle" style={{ background: C.rame }} />visite al sito</span><span><i className="mr-1 inline-block h-0.5 w-3.5 align-middle" style={{ background: C.sky }} />nuovi iscritti</span></div>
          </div>
          <Andamento dati={p.andamento} giorni={giorni} />
        </section>
        <section className="card p-5">
          <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold text-gray-900">Dal sito al cliente</h2><Link to={`${B}/marketing`} className="text-xs font-medium text-bordeaux-700 hover:underline">Risultati</Link></div>
          {percorso.map((x, i) => (
            <div key={x.nome} className="my-2.5 grid grid-cols-[minmax(0,9rem)_1fr_3.5rem] items-center gap-2 text-sm">
              <span className="leading-tight">{x.nome}{i > 0 && <span className="block text-[11px] text-gray-500">{percorso[i - 1].n ? `${((x.n / percorso[i - 1].n) * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 })}% del passo prima` : '—'}</span>}</span>
              <div className="h-5 rounded-md bg-gray-100"><div className="h-5 rounded-md" style={{ width: `${Math.max(x.n ? 2 : 0, Math.sqrt(x.n / maxP) * 100)}%`, background: C.rame, opacity: 1 - i * 0.15 }} /></div>
              <span className="text-right font-semibold tabular-nums">{fmt(x.n)}</span>
            </div>
          ))}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="card p-5 lg:col-span-5">
          <div className="mb-1 flex items-center justify-between"><h2 className="text-sm font-semibold text-gray-900">Social questa settimana</h2><Link to={`${B}/marketing/in-attesa`} className="text-xs font-medium text-bordeaux-700 hover:underline">Contenuti</Link></div>
          {(p.social || []).map(s => {
            const tot = s.usciti + s.coda + s.approvare, scala = Math.max(7, tot)
            return (
              <div key={s.canale} className="my-2.5 grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-2 text-sm">
                <span>{CANALE[s.canale]?.[2] || s.canale}</span>
                <div className="flex h-3.5 overflow-hidden rounded bg-gray-100">
                  <span style={{ width: `${(s.usciti / scala) * 100}%`, background: C.ok }} /><span style={{ width: `${(s.coda / scala) * 100}%`, background: C.sky }} /><span style={{ width: `${(s.approvare / scala) * 100}%`, background: C.warn }} />
                </div>
                <span className="text-right text-xs text-gray-500">{!s.collegato ? 'spento' : `${s.usciti} su ${tot}`}</span>
              </div>
            )
          })}
          <p className="mt-2 flex flex-wrap gap-3 text-xs text-gray-500">{[['usciti', C.ok], ['in coda', C.sky], ['da approvare', C.warn]].map(([l, c]) => <span key={l}><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: c }} />{l}</span>)}</p>
        </section>
        <section className="card p-5 lg:col-span-3">
          <h2 className="mb-1 text-sm font-semibold text-gray-900">Liste della newsletter</h2>
          {(p.liste || []).map(l => (
            <div key={l.codice} className="my-3">
              <div className="flex justify-between text-sm"><span>{l.nome}</span><b className="tabular-nums">{fmt(l.n)}</b></div>
              <div className="mt-1 h-2 overflow-hidden rounded bg-gray-100"><div className="h-2 rounded" style={{ width: `${(l.n / totListe) * 100}%`, background: C.sky }} /></div>
              {l.prossima && <p className="mt-0.5 text-[11px] text-gray-500">Prossima: {new Date(l.prossima).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</p>}
            </div>
          ))}
        </section>
        <section className="card p-5 lg:col-span-4">
          <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-gray-900">Incassi</h2><Link to={`${B}/marketing/chi-paga`} className="text-xs font-medium text-bordeaux-700 hover:underline">Chi paga</Link></div>
          <p className="mt-2 text-3xl font-bold tabular-nums">{Number(p.incassi?.mese || 0).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })}</p>
          <p className="text-xs text-gray-500">questo mese · {p.incassi?.pagamenti || 0} pagamenti</p>
          <div className="mt-3 flex h-24 items-end gap-1.5">
            {mesi.map((m, i) => <span key={m.mese} title={`${Number(m.importo).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })}`} className="flex-1 rounded-t" style={{ height: `${Math.max(3, (Number(m.importo) / maxM) * 100)}%`, background: i === mesi.length - 1 ? C.rame : C.ok, opacity: Number(m.importo) ? 1 : 0.25 }} />)}
          </div>
          <div className="mt-1 flex gap-1.5 text-[11px] text-gray-500">{mesi.map(m => <span key={m.mese} className="flex-1 text-center">{new Date(m.mese + '-15').toLocaleDateString('it-IT', { month: 'short' })}</span>)}</div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-gray-900">Ingranaggi</h2><Link to={`${B}/allarmi`} className="text-xs font-medium text-bordeaux-700 hover:underline">Allarmi</Link></div>
          <div className="grid gap-2 sm:grid-cols-2">
            {[...ingranaggi].sort((a, b) => ['rotto', 'attenzione', 'ok', 'spento'].indexOf(a.stato) - ['rotto', 'attenzione', 'ok', 'spento'].indexOf(b.stato)).map((g, i) => (
              <button key={i} onClick={() => navigate(`${B}/allarmi`)} className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-left text-sm hover:bg-gray-100">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATO_COL[g.stato] }} />
                <span className="min-w-0 flex-1 truncate">{g.nome}</span>
              </button>
            ))}
          </div>
        </section>
        <section className="card p-5">
          <h2 className="mb-2 text-sm font-semibold text-gray-900">Ultime novità</h2>
          {!(avvisi.novita || []).length && <p className="py-6 text-center text-sm text-gray-500">Ancora niente: i primi iscritti, gli articoli pubblicati e i traguardi compariranno qui.</p>}
          <ul className="divide-y divide-gray-100">
            {(avvisi.novita || []).slice(0, 7).map((n, i) => {
              const I = ICONE[n.tipo] || Trophy
              return (
                <li key={i}>
                  <button onClick={() => n.link && navigate(n.link)} className="flex w-full items-center gap-3 py-2 text-left text-sm hover:bg-gray-50">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-bordeaux-50 text-bordeaux-700"><I className="h-3.5 w-3.5" /></span>
                    <span className="min-w-0 flex-1">{n.testo}</span>
                    <time className="shrink-0 text-xs text-gray-500">{new Date(n.quando).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}</time>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
