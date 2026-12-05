import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { PageHeader, EmptyState } from '@/components/shared'
import { formatQuando } from '@/lib/marketing'

// Direttore IA → Post bocciati (2.0.0): quello che il Brand Controller ha bocciato e fatto rifare.
// «Bocciatura giusta» → la lezione entra nell'esperienza dello specialista; «Andava bene» → impara il Brand Controller;
// «Correggi la lezione» → la riscrivi tu, poi confermi.
const NOMI = { social: 'Social Manager', seo: 'SEO Specialist', email: 'Email Manager', annunci: 'Advertising Manager' }
const TIPI = { post: 'Post social', articolo: 'Articolo', newsletter: 'Newsletter', post_gruppo: 'Post per un gruppo', annuncio: 'Annuncio' }
const FILTRI = [['da_confermare', 'Da confermare'], ['giusta', 'Confermati'], ['andava_bene', 'Andavano bene']]

export default function PostBocciati() {
  const qc = useQueryClient()
  const [filtro, setFiltro] = useState('da_confermare')
  const [lezioni, setLezioni] = useState({})
  const { data: righe = [] } = useQuery({
    queryKey: ['mkt-bocciati'],
    queryFn: async () => (await supabase.from('mkt_bocciati').select('*').order('creato_il', { ascending: false }).limit(200)).data || [],
  })
  const decidi = useMutation({
    mutationFn: async ({ id, esito }) => {
      const { error } = await supabase.rpc('mkt_bocciato_decidi', { p_id: id, p_esito: esito, p_lezione: lezioni[id] ?? null })
      if (error) throw error
      return esito
    },
    onSuccess: e => { toast.success(e === 'giusta' ? 'Lezione imparata dallo specialista' : 'Lezione imparata dal Brand Controller'); qc.invalidateQueries({ queryKey: ['mkt-bocciati'] }); qc.invalidateQueries({ queryKey: ['mkt-esperienza'] }); qc.invalidateQueries({ queryKey: ['admin-contatori'] }) },
    onError: e => toast.error(e.message),
  })
  const conta = k => righe.filter(r => r.stato === k).length
  const visibili = righe.filter(r => r.stato === filtro)

  return (
    <div className="space-y-4">
      <PageHeader title="Post bocciati" subtitle="Quello che il Brand Controller ha bocciato e fatto rifare. Se confermi la bocciatura diventa esperienza: lo specialista non ripete l'errore. Se dici che andava bene, impara il Brand Controller." />
      <div className="flex flex-wrap gap-2">
        {FILTRI.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setFiltro(k)} className={`rounded-full border px-3 py-1.5 text-sm ${filtro === k ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700'}`}>{l} {conta(k)}</button>
        ))}
      </div>
      {!visibili.length && <div className="card"><EmptyState title={filtro === 'da_confermare' ? 'Niente da confermare' : 'Niente qui'} description="Le bocciature arrivano con la riunione della settimana, quando il Brand Controller rilegge i contenuti." /></div>}
      {visibili.map(b => (
        <div key={b.id} className="card space-y-3 p-4">
          <div className="flex flex-wrap justify-between gap-2 text-xs uppercase tracking-wide text-gray-500">
            <span>{TIPI[b.tipo] || b.tipo} · {NOMI[b.specialista] || b.specialista}{b.dove ? ` · ${b.dove}` : ''}</span>
            <span>bocciato dal Brand Controller · {formatQuando(b.creato_il)}</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-red-200 bg-red-50 p-3"><p className="mb-1 text-xs font-semibold text-red-800">Bocciato</p><p className="whitespace-pre-line text-sm text-gray-800">{String(b.prima).slice(0, 1500)}</p></div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3"><p className="mb-1 text-xs font-semibold text-emerald-800">Rifatto (in Da approvare)</p><p className="whitespace-pre-line text-sm text-gray-800">{b.dopo ? String(b.dopo).slice(0, 1500) : 'Non è stato rifatto: il contenuto è in Da approvare con l\'avviso.'}</p></div>
          </div>
          <p className="rounded-md border-l-4 border-slate-500 bg-slate-50 px-3 py-2 text-sm"><strong>Motivo:</strong> {b.motivo}</p>
          {b.stato === 'da_confermare' ? (
            <>
              <label className="block text-sm"><span className="font-semibold text-indigo-900">Diventa esperienza di {NOMI[b.specialista] || b.specialista}:</span>
                <input className="input mt-1 text-sm" value={lezioni[b.id] ?? b.lezione} onChange={e => setLezioni(x => ({ ...x, [b.id]: e.target.value }))} maxLength={500} />
                <span className="text-xs text-gray-500">Puoi correggere la lezione prima di confermare.</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => decidi.mutate({ id: b.id, esito: 'giusta' })} disabled={decidi.isPending} className="btn-primary text-sm">Bocciatura giusta</button>
                <button type="button" onClick={() => decidi.mutate({ id: b.id, esito: 'andava_bene' })} disabled={decidi.isPending} className="btn-secondary text-sm">Andava bene</button>
              </div>
            </>
          ) : <p className="text-sm text-gray-600">{b.stato === 'giusta' ? `Confermata: lezione di ${NOMI[b.specialista] || b.specialista}` : 'Andava bene: lezione del Brand Controller'} — «{b.lezione}»</p>}
        </div>
      ))}
    </div>
  )
}
