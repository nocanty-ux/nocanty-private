import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, AlertTriangle, XCircle, MinusCircle, RefreshCw, ChevronRight } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'

/** Allarmi: tutti gli ingranaggi del sistema, se funzionano e come sistemarli. Si aggiorna da solo ogni minuto. */
const STATI = {
  rotto: { label: 'Rotto', Icona: XCircle, colore: '#b91c1c', sfondo: '#fee2e2', ordine: 0 },
  attenzione: { label: 'Da guardare', Icona: AlertTriangle, colore: '#b45309', sfondo: '#fef3c7', ordine: 1 },
  ok: { label: 'Funziona', Icona: CheckCircle2, colore: '#15803d', sfondo: '#dcfce7', ordine: 2 },
  spento: { label: 'Spento', Icona: MinusCircle, colore: '#6b7280', sfondo: '#f3f4f6', ordine: 3 },
}
const GRUPPI = ['Motore', 'Siti', 'Intelligenza artificiale', 'Collegamenti', 'Email', 'Sito pubblico']

export default function AdminAllarmi() {
  const navigate = useNavigate()
  const { data: voci = [], dataUpdatedAt, refetch, isFetching } = useQuery({
    queryKey: ['allarmi'],
    queryFn: async () => {
      const [a, b] = await Promise.all([supabase.rpc('stato_ingranaggi'), supabase.rpc('stato_siti')])
      if (a.error) throw a.error
      return [...(a.data || []), ...(b.data || [])]
    },
    refetchInterval: 60000,
  })
  const conta = s => voci.filter(v => v.stato === s).length
  const gruppi = [...new Set([...GRUPPI, ...voci.map(v => v.gruppo)])].filter(g => voci.some(v => v.gruppo === g))
  return (
    <div className="space-y-6">
      <PageHeader title="Allarmi" subtitle="Tutti gli ingranaggi del sistema: cosa funziona, cosa è rotto e come sistemarlo." />
      <div className="flex flex-wrap items-center gap-3">
        {['rotto', 'attenzione', 'ok', 'spento'].map(s => {
          const { label, Icona, colore, sfondo } = STATI[s]
          return <span key={s} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium" style={{ backgroundColor: sfondo, color: colore }}><Icona className="h-4 w-4" />{conta(s)} {label.toLowerCase()}</span>
        })}
        <button onClick={() => refetch()} className="ml-auto inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800">
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />aggiornato alle {dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '—'}
        </button>
      </div>
      {conta('rotto') === 0 && voci.length > 0 && <div className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">Niente di rotto. {conta('attenzione') ? `${conta('attenzione')} cose da guardare quando hai tempo.` : 'Tutto funziona.'}</div>}
      {gruppi.map(g => (
        <div key={g} className="card overflow-hidden">
          <p className="border-b border-gray-100 bg-gray-50 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500">{g}</p>
          <div className="divide-y divide-gray-100">
            {voci.filter(v => v.gruppo === g).sort((a, b) => STATI[a.stato].ordine - STATI[b.stato].ordine).map((v, i) => {
              const { label, Icona, colore, sfondo } = STATI[v.stato] || STATI.attenzione
              const problema = v.stato === 'rotto' || v.stato === 'attenzione'
              return (
                <div key={i} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-stretch">
                  <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start">
                    <span className="inline-flex w-32 shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ backgroundColor: sfondo, color: colore }}><Icona className="h-3.5 w-3.5" />{label}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-900">{v.nome}</p>
                      <p className="text-sm text-gray-600">{v.dettaglio}</p>
                    </div>
                  </div>
                  {(problema || v.stato === 'spento') && v.rimedio && v.rimedio !== 'Niente da fare.' ? (
                    <div className="rounded-xl border-l-4 px-4 py-3 lg:w-[42%] lg:shrink-0" style={{ borderColor: colore, backgroundColor: sfondo }}>
                      <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: colore }}>Cosa fare</p>
                      <p className="mt-1 text-sm text-gray-800">{v.rimedio}</p>
                      {v.link && <button onClick={() => navigate(v.link)} className="mt-2 inline-flex items-center gap-0.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold shadow-sm hover:bg-gray-50" style={{ color: colore }}>Vai<ChevronRight className="h-3.5 w-3.5" /></button>}
                    </div>
                  ) : v.link && <button onClick={() => navigate(v.link)} className="inline-flex shrink-0 items-center gap-0.5 self-start text-xs font-medium text-bordeaux-700 hover:underline">Apri<ChevronRight className="h-3.5 w-3.5" /></button>}
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
