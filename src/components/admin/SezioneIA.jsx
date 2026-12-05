import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Cpu, UserRound } from 'lucide-react'
import { supabase } from '@/lib/supabase'

/** Leggi come lavora l'IA: «api» (interna, con la chiave API) oppure «abbonamento» (compito programmato nell'account Claude del cliente). */
export function useModoIA() {
  const { data } = useQuery({
    queryKey: ['mkt-ia-modo'],
    queryFn: async () => (await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'ia_modo').maybeSingle()).data?.valore || 'api',
  })
  return data || 'api'
}

const MODI = [
  { id: 'api', icona: Cpu, titolo: 'IA interna (chiave API)', testo: 'Lavora dentro il sistema, anche a computer spento. «Prepara adesso» parte subito. Si paga a consumo.' },
  { id: 'abbonamento', icona: UserRound, titolo: 'Abbonamento Claude', testo: 'Un compito programmato nel tuo account Claude prepara la settimana e le richieste. Nessun costo API; «Prepara adesso» parte al prossimo giro del compito.' },
]

/** Impostazioni → Intelligenza artificiale: con quale IA lavora SteadyPost (domanda F3a). */
export default function SezioneIA() {
  const modo = useModoIA()
  const qc = useQueryClient()
  const salva = useMutation({
    mutationFn: async m => {
      const { error } = await supabase.from('mkt_impostazioni').upsert({ chiave: 'ia_modo', valore: m, aggiornato_il: new Date().toISOString() })
      if (error) throw error
    },
    onSuccess: () => { toast.success('Salvato'); qc.invalidateQueries({ queryKey: ['mkt-ia-modo'] }) },
    onError: e => toast.error(e.message),
  })
  return (
    <div className="card p-5 space-y-3">
      <div>
        <label className="block text-sm font-semibold text-gray-900">Connessione</label>
        <p className="text-xs text-gray-500">Con quale IA SteadyPost prepara la settimana, le frasi del giorno e le richieste del pannello.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {MODI.map(m => {
          const scelto = modo === m.id
          const Icona = m.icona
          return (
            <button key={m.id} type="button" onClick={() => !scelto && salva.mutate(m.id)} disabled={salva.isPending}
              className={`rounded-xl border p-4 text-left transition ${scelto ? 'border-brand-600 ring-1 ring-brand-600' : 'border-gray-200 hover:border-gray-300'}`}>
              {scelto && <span className="mb-2 inline-block rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700">Scelta attuale</span>}
              <p className="flex items-center gap-2 font-medium text-gray-900"><Icona className="h-4 w-4" />{m.titolo}</p>
              <p className="mt-1 text-sm text-gray-500">{m.testo}</p>
            </button>
          )
        })}
      </div>
      {modo === 'abbonamento' && (
        <p className="text-xs text-gray-500">Il compito programmato lo imposta chi installa SteadyPost, nel tuo account Claude (istruzioni nel kit: <code>installatore/compito-abbonamento.md</code>). Se si ferma, lo vedi negli Allarmi alla riga «Giro della settimana dell'IA».</p>
      )}
    </div>
  )
}
