import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ShieldCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'

// Approvazione automatica: se nessuno approva in tempo, i post a basso rischio escono lo stesso all'orario.
// Articoli e newsletter restano sempre da approvare a mano.
/** Approvazione automatica accesa? (predefinito: sì, come nel database). La usano anche le etichette «basso rischio». */
export function useApprovazioneAutomatica() {
  return useQuery({
    queryKey: ['mkt-approvazione-automatica'],
    // 2.0.6: nei settori sensibili è spenta qualunque cosa dica l'impostazione (il database non approva da solo)
    queryFn: async () => {
      const { data } = await supabase.from('mkt_impostazioni').select('chiave, valore').in('chiave', ['approvazione_automatica', 'settore_sensibile'])
      const v = Object.fromEntries((data || []).map(r => [r.chiave, r.valore]))
      return (v.approvazione_automatica ?? 'si') === 'si' && v.settore_sensibile !== 'si'
    },
  })
}

/** Settore sensibile (salute, legale, finanza, domanda A3b del questionario): l'approvazione automatica resta spenta */
export function useSettoreSensibile() {
  return useQuery({
    queryKey: ['mkt-settore-sensibile'],
    queryFn: async () => ((await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'settore_sensibile').maybeSingle()).data?.valore ?? 'no') === 'si',
  })
}

// compatto: una riga dentro le «Regole fisse» del Direttore IA
export default function ApprovazioneAutomatica({ compatto = false }) {
  const qc = useQueryClient()
  const { data: attiva = true } = useApprovazioneAutomatica()
  const { data: sensibile = false } = useSettoreSensibile()
  const cambia = useMutation({
    mutationFn: async v => { const { error } = await supabase.from('mkt_impostazioni').upsert({ chiave: 'approvazione_automatica', valore: v ? 'si' : 'no', aggiornato_il: new Date().toISOString() }); if (error) throw error; return v },
    onSuccess: v => { qc.setQueryData(['mkt-approvazione-automatica'], v); toast.success(v ? 'I post a basso rischio escono anche se non li approvi' : 'Da ora esce solo quello che approvi') },
    onError: e => toast.error(e.message),
  })
  const interruttore = (
    <button type="button" role="switch" aria-checked={attiva} onClick={() => cambia.mutate(!attiva)} disabled={cambia.isPending || sensibile}
      title={sensibile ? 'Settore sensibile: ogni post si approva a mano' : undefined}
      className={`relative h-3.5 w-8 shrink-0 rounded-full transition-colors ${attiva ? 'bg-emerald-500' : 'bg-gray-300'}`}>
      <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white shadow transition-all ${attiva ? 'left-5' : 'left-0.5'}`} />
    </button>
  )
  if (compatto) return (
    <div className="flex items-start gap-3 rounded-lg bg-emerald-50/60 p-3">
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
      <div className="flex-1">
        <p className="text-sm font-medium text-gray-900">I post a basso rischio escono da soli se nessuno li approva in tempo</p>
        <p className="text-xs text-gray-500">{sensibile ? 'Settore sensibile (salute, legale, finanza): ogni post si approva a mano, nessuno esce da solo.' : 'Post social e per i gruppi senza prezzi, sconti o promesse. Articoli, newsletter e frasi del giorno si approvano sempre.'}</p>
      </div>
      {interruttore}
    </div>
  )
  return (
    <div className="card p-5 flex flex-wrap items-center gap-4">
      <div className="w-11 h-11 rounded-full flex items-center justify-center bg-emerald-50"><ShieldCheck className="w-5 h-5 text-emerald-600" /></div>
      <div className="flex-1 min-w-[220px]">
        <p className="font-semibold text-gray-900">Approvazione automatica dei post a basso rischio</p>
        {sensibile && <p className="text-sm font-medium text-amber-700">Settore sensibile (salute, legale, finanza): resta spenta, ogni post si approva a mano.</p>}
        <p className="text-sm text-gray-500">Se non li approvi in tempo, i post social e per i gruppi a basso rischio (consigli, domande, rimandi agli articoli: niente prezzi, sconti, promesse) escono lo stesso all'orario. Articoli e newsletter si approvano sempre a mano.</p>
      </div>
      {interruttore}
    </div>
  )
}
