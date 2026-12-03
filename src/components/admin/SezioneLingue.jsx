import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { X, Plus, ArrowLeft } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { CATALOGO_LINGUE, etichettaLunga, useLingueAttive } from '@/lib/lingue'

/** Impostazioni marketing → Lingue: quali lingue usano sito, articoli, newsletter, email e social. */
export default function SezioneLingue() {
  const attive = useLingueAttive()
  const qc = useQueryClient()
  const [lista, setLista] = useState(attive)
  useEffect(() => { setLista(attive) }, [attive.join(',')])
  const salva = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('impostazioni_sito').upsert({ chiave: 'lingue_attive', valore: JSON.stringify(lista), aggiornato_il: new Date().toISOString() })
      if (error) throw error
    },
    onSuccess: () => { toast.success('Lingue salvate'); qc.invalidateQueries({ queryKey: ['lingue-attive'] }) },
    onError: e => toast.error(e.message),
  })
  const disponibili = Object.keys(CATALOGO_LINGUE).filter(l => !lista.includes(l))
  const cambiato = lista.join(',') !== attive.join(',')
  return (
    <div className="card p-5 space-y-3">
      <div>
        <label className="block text-sm font-semibold text-gray-900">Lingue</label>
        <p className="text-xs text-gray-500">Le lingue in cui escono articoli, newsletter, email e post. La prima è la principale: in quella l'IA scrive sempre, le altre sono traduzioni. Per ogni social scegli poi in Canali social quali lingue pubblicare.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {lista.map((l, i) => (
          <span key={l} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${i === 0 ? 'border-rame-300 bg-rame-50 font-medium' : 'border-gray-200'}`}>
            {etichettaLunga(l)}{i === 0 && <span className="text-[10px] uppercase tracking-wide text-rame-700">principale</span>}
            {i > 0 && <button type="button" title="Rendi principale" onClick={() => setLista([l, ...lista.filter(x => x !== l)])} className="text-gray-400 hover:text-rame-700"><ArrowLeft className="w-3.5 h-3.5" /></button>}
            {lista.length > 1 && <button type="button" title="Togli" onClick={() => setLista(lista.filter(x => x !== l))} className="text-gray-400 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>}
          </span>
        ))}
      </div>
      {disponibili.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500">Aggiungi:</span>
          {disponibili.map(l => (
            <button key={l} type="button" onClick={() => setLista([...lista, l])} className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 px-2.5 py-0.5 text-xs text-gray-600 hover:border-rame-400 hover:text-rame-700">
              <Plus className="w-3 h-3" />{etichettaLunga(l)}
            </button>
          ))}
        </div>
      )}
      <button onClick={() => salva.mutate()} disabled={!cambiato || salva.isPending} className="btn-primary">Salva lingue</button>
    </div>
  )
}
