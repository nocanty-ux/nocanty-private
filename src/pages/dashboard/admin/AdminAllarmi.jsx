import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, AlertTriangle, XCircle, MinusCircle, RefreshCw, ChevronRight, Cog, Globe, Sparkles, Link2, Mail, Monitor } from 'lucide-react'
import { supabase } from '@/lib/supabase'

/** Allarmi: tutti gli ingranaggi del sistema, se funzionano e come sistemarli. Si aggiorna da solo ogni minuto. */
const STATI = {
  rotto: { label: 'Rotto', Icona: XCircle, colore: '#b42318', sfondo: '#fbe4e1', ordine: 0 },
  attenzione: { label: 'Da guardare', Icona: AlertTriangle, colore: '#b7791f', sfondo: '#fbeed3', ordine: 1 },
  ok: { label: 'Funziona', Icona: CheckCircle2, colore: '#3f7d5a', sfondo: '#e1efe6', ordine: 2 },
  spento: { label: 'Spento', Icona: MinusCircle, colore: '#7a6a5e', sfondo: '#f1ebe4', ordine: 3 },
}
const GRUPPI = { Motore: Cog, Siti: Monitor, 'Intelligenza artificiale': Sparkles, Collegamenti: Link2, Email: Mail, 'Sito pubblico': Globe }

/** Anello con le quattro parti: funziona, da guardare, rotto, spento */
function Anello({ voci }) {
  const tot = voci.length || 1
  const r = 52, c = 2 * Math.PI * r
  let inizio = 0
  const pezzi = ['ok', 'attenzione', 'rotto', 'spento'].map(s => {
    const n = voci.filter(v => v.stato === s).length
    const lung = (n / tot) * c
    const p = { s, n, lung, inizio }
    inizio += lung
    return p
  })
  const ok = voci.filter(v => v.stato === 'ok').length
  return (
    <svg viewBox="0 0 140 140" className="h-36 w-36 shrink-0 -rotate-90">
      <circle cx="70" cy="70" r={r} fill="none" stroke="#efe6dc" strokeWidth="14" />
      {pezzi.filter(p => p.n).map(p => (
        <circle key={p.s} cx="70" cy="70" r={r} fill="none" stroke={STATI[p.s].colore} strokeWidth="14"
          strokeDasharray={`${Math.max(p.lung - 2, 0)} ${c}`} strokeDashoffset={-p.inizio} />
      ))}
      <g className="rotate-90" style={{ transformOrigin: '70px 70px' }}>
        <text x="70" y="76" textAnchor="middle" fontSize="26" fontWeight="750" fill="#111827">{ok}/{voci.length}</text>
      </g>
    </svg>
  )
}

export default function AdminAllarmi() {
  const navigate = useNavigate()
  const { data: voci = [], dataUpdatedAt, refetch, isFetching, isLoading } = useQuery({
    queryKey: ['allarmi'],
    queryFn: async () => {
      const [a, b] = await Promise.all([supabase.rpc('mkt_stato_ingranaggi'), supabase.rpc('mkt_stato_siti')])
      if (a.error) throw a.error
      return [...(a.data || []), ...(b.data || [])]
    },
    refetchInterval: 60000,
  })
  const conta = s => voci.filter(v => v.stato === s).length
  const gruppi = [...new Set([...Object.keys(GRUPPI), ...voci.map(v => v.gruppo)])].filter(g => voci.some(v => v.gruppo === g))
  // Le funzioni dei controlli rispondono solo a un amministratore: per gli altri la lista arriva vuota
  const frase = isLoading ? 'Controllo in corso…'
    : !voci.length ? 'Nessun controllo da mostrare: gli allarmi li vede un amministratore.'
    : conta('rotto') ? `${conta('rotto')} ${conta('rotto') === 1 ? 'ingranaggio è rotto' : 'ingranaggi sono rotti'}: trovi qui sotto cosa fare.`
    : conta('attenzione') ? `Niente di rotto. ${conta('attenzione')} ${conta('attenzione') === 1 ? 'cosa da guardare' : 'cose da guardare'} quando hai tempo.`
    : 'Niente di rotto: tutto funziona.'

  return (
    <div className="space-y-5">
      {/* Testata: anello dello stato e riepilogo */}
      <div className="card flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <Anello voci={voci} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-gray-900">Allarmi</h1>
          <p className="mt-1 text-gray-700">{frase}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {['rotto', 'attenzione', 'ok', 'spento'].map(s => {
              const { label, Icona, colore, sfondo } = STATI[s]
              return <span key={s} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium" style={{ backgroundColor: sfondo, color: colore }}><Icona className="h-4 w-4" />{conta(s)} {label.toLowerCase()}</span>
            })}
          </div>
        </div>
        <button onClick={() => refetch()} className="inline-flex items-center gap-1 self-start text-xs text-gray-500 hover:text-gray-800 sm:self-end">
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />aggiornato alle {dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '—'}
        </button>
      </div>

      {gruppi.map(g => {
        const IconaGruppo = GRUPPI[g] || Cog
        const delGruppo = voci.filter(v => v.gruppo === g).sort((a, b) => (STATI[a.stato] || STATI.attenzione).ordine - (STATI[b.stato] || STATI.attenzione).ordine)
        const peggiore = STATI[delGruppo[0]?.stato] ? delGruppo[0].stato : 'attenzione'
        return (
          <section key={g} className="card overflow-hidden">
            <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-3">
              <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ backgroundColor: STATI[peggiore].sfondo, color: STATI[peggiore].colore }}><IconaGruppo className="h-4 w-4" /></span>
              <h2 className="text-sm font-semibold text-gray-900">{g}</h2>
              <div className="ml-auto flex gap-1">
                {delGruppo.map((v, i) => <span key={i} title={v.nome} className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: (STATI[v.stato] || STATI.attenzione).colore }} />)}
              </div>
            </div>
            <div className="divide-y divide-gray-100">
              {delGruppo.map((v, i) => {
                const { label, Icona, colore, sfondo } = STATI[v.stato] || STATI.attenzione
                const daFare = v.stato !== 'ok' && v.rimedio && !v.rimedio.startsWith('Niente da fare')
                return (
                  <div key={i} className="flex flex-col gap-3 py-3 pl-4 pr-5 lg:flex-row lg:items-center" style={{ boxShadow: `inset 3px 0 0 ${colore}` }}>
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <Icona className="mt-0.5 h-5 w-5 shrink-0" style={{ color: colore }} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-gray-900">{v.nome} <span className="ml-1 rounded-full px-2 py-0.5 text-[11px] font-semibold align-middle" style={{ backgroundColor: sfondo, color: colore }}>{label}</span></p>
                        <p className="text-sm text-gray-600">{v.dettaglio}</p>
                        {!daFare && v.link && <button onClick={() => navigate(v.link)} className="mt-0.5 inline-flex items-center gap-0.5 text-xs font-medium text-bordeaux-700 hover:underline">Apri<ChevronRight className="h-3.5 w-3.5" /></button>}
                      </div>
                    </div>
                    {daFare && (
                      <div className="rounded-xl border-l-4 px-4 py-2 lg:w-[42%] lg:shrink-0" style={{ borderColor: colore, backgroundColor: sfondo }}>
                        <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: colore }}>Cosa fare</p>
                        <p className="text-sm text-gray-800">{v.rimedio}</p>
                        {v.link && <button onClick={() => navigate(v.link)} className="mt-0.5 inline-flex items-center gap-0.5 text-xs font-medium text-bordeaux-700 hover:underline">Apri<ChevronRight className="h-3.5 w-3.5" /></button>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
