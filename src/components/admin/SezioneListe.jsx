import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useListeNewsletter } from '@/lib/listeNewsletter'

const codice = nome => nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)

/** Impostazioni marketing → Liste della newsletter: gli argomenti tra cui sceglie chi si iscrive. */
export default function SezioneListe() {
  const liste = useListeNewsletter()
  const qc = useQueryClient()
  const [righe, setRighe] = useState([])
  useEffect(() => { setRighe(liste.map(l => ({ ...l }))) }, [JSON.stringify(liste)])
  const cambia = (i, k, v) => setRighe(righe.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  const salva = useMutation({
    mutationFn: async () => {
      const valide = righe.filter(r => r.nome.trim())
      const { error } = await supabase.from('mkt_liste_newsletter').upsert(valide.map((r, i) => ({
        codice: r.codice || codice(r.nome), nome: r.nome.trim(), descrizione: (r.descrizione || '').trim() || null, ordine: i + 1, attiva: r.attiva !== false,
      })))
      if (error) throw error
    },
    onSuccess: () => { toast.success('Liste salvate'); qc.invalidateQueries({ queryKey: ['liste-newsletter'] }) },
    onError: e => toast.error(e.message),
  })
  return (
    <div className="card p-5 space-y-3">
      <div>
        <label className="block text-sm font-semibold text-gray-900">Liste della newsletter</label>
        <p className="text-xs text-gray-500">Gli argomenti tra cui sceglie chi si iscrive. Le newsletter escono a turno tra le liste, con il ritmo scelto all'installazione. Chi era iscritto prima delle liste le riceve tutte finché non sceglie.</p>
      </div>
      {righe.map((r, i) => (
        <div key={r.codice || i} className="flex flex-col gap-2 border-t border-gray-100 pt-3 sm:flex-row sm:items-start">
          <input className="input text-sm sm:w-48" placeholder="Nome della lista" value={r.nome} onChange={e => cambia(i, 'nome', e.target.value)} />
          <input className="input text-sm flex-1" placeholder="Di cosa parla (lo vede chi si iscrive)" value={r.descrizione || ''} onChange={e => cambia(i, 'descrizione', e.target.value)} />
          <label className="flex items-center gap-2 text-sm text-gray-600 sm:pt-2"><input type="checkbox" checked={r.attiva !== false} onChange={e => cambia(i, 'attiva', e.target.checked)} />Attiva</label>
        </div>
      ))}
      <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-3">
        <button type="button" className="btn-secondary inline-flex items-center gap-1 text-sm" onClick={() => setRighe([...righe, { nome: '', descrizione: '', attiva: true }])}><Plus className="w-4 h-4" />Aggiungi lista</button>
        <button type="button" className="btn-primary text-sm" disabled={salva.isPending} onClick={() => salva.mutate()}>Salva le liste</button>
      </div>
    </div>
  )
}
