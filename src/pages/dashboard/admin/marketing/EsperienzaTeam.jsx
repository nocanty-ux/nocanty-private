import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Trash2, Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { formatQuando } from '@/lib/marketing'

// Direttore IA → Esperienza (2.0.0): le lezioni di ogni specialista, lette a ogni lavoro.
// Arrivano dalle bocciature confermate, dagli scarti con il motivo, dai risultati (Data Analyst) o le scrivi tu. Si correggono, si spengono, si cancellano.
const SPEC = [['tutti', 'Tutto il team'], ['direttore', 'Direttore'], ['data', 'Data Analyst'], ['social', 'Social Manager'], ['seo', 'SEO Specialist'], ['email', 'Email Manager'], ['annunci', 'Advertising Manager'], ['concorrenti', 'Competitor Analyst'], ['brand', 'Brand Controller']]
const FONTI = { bocciatura: 'bocciatura confermata', andava_bene: 'bocciatura sbagliata', scarto: 'contenuto scartato da te', risultati: 'dai numeri', tu: 'scritta da te' }

export default function EsperienzaTeam() {
  const qc = useQueryClient()
  const [nuova, setNuova] = useState({ specialista: 'tutti', lezione: '' })
  const { data: righe = [] } = useQuery({ queryKey: ['mkt-esperienza'], queryFn: async () => (await supabase.from('mkt_esperienza').select('*').order('creata_il', { ascending: false }).limit(500)).data || [] })
  const fatto = () => qc.invalidateQueries({ queryKey: ['mkt-esperienza'] })
  const cambia = useMutation({
    mutationFn: async ({ id, ...campi }) => { const { error } = await supabase.from('mkt_esperienza').update(campi).eq('id', id); if (error) throw error },
    onSuccess: fatto, onError: e => toast.error(e.message),
  })
  const togli = useMutation({
    mutationFn: async id => { const { error } = await supabase.from('mkt_esperienza').delete().eq('id', id); if (error) throw error },
    onSuccess: () => { toast.success('Lezione cancellata'); fatto() }, onError: e => toast.error(e.message),
  })
  const aggiungi = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('mkt_esperienza').insert({ specialista: nuova.specialista, lezione: nuova.lezione.trim().slice(0, 500), fonte: 'tu' }); if (error) throw error },
    onSuccess: () => { toast.success('Lezione aggiunta'); setNuova(x => ({ ...x, lezione: '' })); fatto() }, onError: e => toast.error(e.message),
  })

  return (
    <div className="space-y-4">
      <PageHeader title="Esperienza del team" subtitle="Le lezioni che ogni specialista legge a ogni lavoro: dalle bocciature confermate, dai contenuti che scarti con il motivo, dai numeri, o scritte da te." />
      <div className="card flex flex-wrap items-end gap-2 p-4">
        <label className="text-sm"><span className="mb-1 block font-medium text-gray-900">Per</span>
          <select className="input !w-auto text-sm" value={nuova.specialista} onChange={e => setNuova(x => ({ ...x, specialista: e.target.value }))}>{SPEC.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="min-w-[260px] flex-1 text-sm"><span className="mb-1 block font-medium text-gray-900">Lezione</span>
          <input className="input text-sm" value={nuova.lezione} onChange={e => setNuova(x => ({ ...x, lezione: e.target.value }))} placeholder="Es. citare i prezzi solo se sono nel DNA aziendale" maxLength={500} /></label>
        <button type="button" disabled={nuova.lezione.trim().length < 5 || aggiungi.isPending} onClick={() => aggiungi.mutate()} className="btn-primary text-sm inline-flex items-center gap-1"><Plus className="h-4 w-4" />Aggiungi</button>
      </div>
      {SPEC.map(([k, l]) => {
        const sue = righe.filter(r => r.specialista === k)
        if (!sue.length) return null
        return (
          <div key={k} className="card p-4">
            <p className="text-sm font-semibold text-gray-900">{l} <span className="font-normal text-gray-500">· {sue.filter(r => r.attiva).length} lezioni attive</span></p>
            <div className="mt-2 divide-y divide-gray-100">
              {sue.map(r => (
                <div key={r.id} className={`flex items-center gap-3 py-2 ${r.attiva ? '' : 'opacity-50'}`}>
                  <input className="input flex-1 !border-transparent text-sm hover:!border-gray-200" defaultValue={r.lezione} maxLength={500}
                    onBlur={e => { if (e.target.value.trim() && e.target.value !== r.lezione) cambia.mutate({ id: r.id, lezione: e.target.value.trim() }) }} />
                  <span className="hidden text-xs text-gray-400 md:block">{FONTI[r.fonte] || r.fonte} · {formatQuando(r.creata_il)}</span>
                  <button type="button" onClick={() => cambia.mutate({ id: r.id, attiva: !r.attiva })} className="btn-ghost !py-1 text-xs">{r.attiva ? 'Spegni' : 'Accendi'}</button>
                  <button type="button" onClick={() => togli.mutate(r.id)} aria-label="Cancella" className="btn-ghost p-1.5"><Trash2 className="h-4 w-4 text-gray-400" /></button>
                </div>
              ))}
            </div>
          </div>
        )
      })}
      {!righe.length && <div className="card p-6 text-center text-sm text-gray-500">Ancora nessuna lezione: arrivano con le prime riunioni.</div>}
    </div>
  )
}
