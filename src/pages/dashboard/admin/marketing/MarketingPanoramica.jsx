import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { FileText, Send, Eye, Plug, Check, ArrowRight, CalendarDays } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { CANALI, LINGUE_CONTENUTI, FONTI, fetchArticoliMkt, fetchPostSocial, fetchVisite, fetchCanali, formatQuando } from '@/lib/marketing'

const base = '/dashboard/admin/marketing'

/** Reparto marketing — panoramica: cosa approvare, cosa esce nei prossimi 7 giorni, da dove arrivano le visite. */
export default function MarketingPanoramica() {
  const qc = useQueryClient()
  const { data: articoli = [] } = useQuery({ queryKey: ['mkt-articoli'], queryFn: fetchArticoliMkt })
  const { data: post = [] } = useQuery({ queryKey: ['mkt-post'], queryFn: fetchPostSocial })
  const { data: visite = [] } = useQuery({ queryKey: ['mkt-visite', 7], queryFn: () => fetchVisite(7) })
  const { data: canali = [] } = useQuery({ queryKey: ['mkt-canali'], queryFn: fetchCanali })

  // Un articolo conta una volta sola, anche se ha 4 lingue: si approva il gruppo
  const gruppiDaApprovare = Object.values(articoli.filter(a => a.stato === 'da_approvare')
    .reduce((acc, a) => { const k = a.gruppo_id || a.id; (acc[k] ||= []).push(a); return acc }, {}))
  // Anche i post si approvano per gruppo: stesso articolo e stesso canale, tutte le lingue insieme
  const postDaApprovare = Object.values(post.filter(p => p.stato === 'da_approvare')
    .reduce((acc, p) => { const k = `${p.articolo_id}-${p.canale}-${p.programmato_il}`; (acc[k] ||= []).push(p); return acc }, {}))
    .map(g => ({ ...(g.find(p => p.lingua === 'it') || g[0]), ids: g.map(p => p.id), lingue: g.map(p => p.lingua) }))
  const fra7 = Date.now() + 7 * 864e5
  const inArrivo = [
    ...articoli.filter(a => a.stato === 'programmato' && a.lingua === 'it').map(a => ({ tipo: 'articolo', quando: a.programmato_il, titolo: a.titolo, id: a.id })),
    ...post.filter(p => p.stato === 'programmato' && p.lingua === 'it').map(p => ({ tipo: 'post', quando: p.programmato_il, titolo: p.testo, canale: p.canale, id: p.id })),
  ].filter(x => new Date(x.quando).getTime() < fra7).sort((a, b) => new Date(a.quando) - new Date(b.quando))
  const giorni = Object.entries(inArrivo.reduce((acc, x) => {
    const g = new Date(x.quando).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }); (acc[g] ||= []).push(x); return acc
  }, {}))

  const totVisite = visite.reduce((s, v) => s + v.visite, 0)
  const perFonte = Object.entries(visite.reduce((acc, v) => ({ ...acc, [v.fonte]: (acc[v.fonte] || 0) + v.visite }), {})).sort((a, b) => b[1] - a[1])
  const collegati = canali.filter(c => c.collegato).length

  const approva = useMutation({
    mutationFn: async ({ tabella, ids }) => {
      const { error } = await supabase.from(tabella).update({ stato: 'programmato' }).in('id', ids)
      if (error) throw error
    },
    onSuccess: () => { toast.success('Approvato: uscirà alla data prevista'); qc.invalidateQueries({ queryKey: ['mkt-articoli'] }); qc.invalidateQueries({ queryKey: ['mkt-post'] }) },
    onError: e => toast.error(e.message),
  })

  const kpi = [
    { icona: Check, label: 'Da approvare', valore: gruppiDaApprovare.length + postDaApprovare.length, nota: `${gruppiDaApprovare.length} articoli · ${postDaApprovare.length} post`, colore: '#b45309', sfondo: '#fef3c7' },
    { icona: CalendarDays, label: 'In uscita in 7 giorni', valore: inArrivo.length, nota: 'articoli e post programmati', colore: '#1d4ed8', sfondo: '#dbeafe' },
    { icona: Eye, label: 'Visite ultimi 7 giorni', valore: totVisite.toLocaleString('it-IT'), nota: 'contatore interno, senza cookie', colore: '#ac4f61', sfondo: '#fce7eb' },
    { icona: Plug, label: 'Social collegati', valore: `${collegati}/4`, nota: collegati < 4 ? 'alcuni canali da collegare' : 'tutti attivi', colore: '#15803d', sfondo: '#dcfce7' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Risultati" subtitle="Uscite dei prossimi giorni, visite e canali. I contenuti da approvare sono in Contenuti." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpi.map(k => (
          <div key={k.label} className="card p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: k.sfondo }}><k.icona className="w-5 h-5" style={{ color: k.colore }} /></div>
              <p className="text-sm text-gray-500">{k.label}</p>
            </div>
            <p className="mt-3 text-2xl font-bold text-gray-900">{k.valore}</p>
            <p className="text-xs text-gray-400 mt-0.5">{k.nota}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Prossimi 7 giorni + fonti */}
        <div className="lg:col-span-5 grid gap-6 lg:grid-cols-2">
          <div>
            <h2 className="text-base font-semibold text-gray-900 mb-3">Prossimi 7 giorni</h2>
            <div className="card divide-y divide-gray-100">
              {giorni.length === 0 && <p className="p-5 text-sm text-gray-500">Nessuna uscita programmata.</p>}
              {giorni.map(([g, items]) => (
                <div key={g} className="p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide capitalize" style={{ color: '#ac4f61' }}>{g}</p>
                  <ul className="mt-2 space-y-1.5">
                    {items.map(x => {
                      const c = x.canale && CANALI[x.canale]
                      const Icona = c ? c.icona : FileText
                      return (
                        <li key={x.tipo + x.id} className="flex items-center gap-2 text-sm text-gray-700">
                          <span className="text-xs text-gray-400 w-10 shrink-0">{new Date(x.quando).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</span>
                          <Icona className="w-4 h-4 shrink-0" style={{ color: c ? c.colore : '#ac4f61' }} />
                          <span className="truncate">{x.titolo}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-gray-900">Da dove arrivano</h2>
              <Link to={`${base}/statistiche`} className="text-sm font-medium" style={{ color: '#ac4f61' }}>Statistiche →</Link>
            </div>
            <div className="card p-5 space-y-3">
              {perFonte.map(([f, n]) => (
                <div key={f}>
                  <div className="flex justify-between text-sm"><span className="text-gray-700">{FONTI[f]?.label || f}</span><span className="font-medium text-gray-900">{n.toLocaleString('it-IT')}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(n / (perFonte[0]?.[1] || 1)) * 100}%`, backgroundColor: FONTI[f]?.colore || '#9ca3af' }} /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <Link to={`${base}/canali`} className="card p-4 flex items-center gap-3 hover:shadow-md transition-shadow">
        <Send className="w-5 h-5" style={{ color: '#ac4f61' }} />
        <span className="flex-1 text-sm text-gray-700">Canali social: {['facebook', 'instagram', 'tiktok', 'linkedin'].map(k => {
          const c = canali.find(x => x.canale === k); return `${CANALI[k].label} ${c?.collegato ? '✓' : '—'}`
        }).join(' · ')}</span>
        <ArrowRight className="w-4 h-4 text-gray-400" />
      </Link>
    </div>
  )
}
