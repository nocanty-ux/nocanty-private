import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAggiunte } from '@/lib/aggiunte'

// Interruttore di Marketing SteadyPost, nell'intestazione della sezione del menu.
// È lo stesso interruttore di «Marketing automatico IA» (impostazione marketing_ia → attivo):
//   acceso  = automatico: decide e prepara tutto l'IA;
//   spento  = manuale: decidi e prepari tu, il modulo pubblica quello che approvi.
// Con l'aggiunta «secondo pubblico» cambia insieme anche marketing_ia_pro.
// Il pallino: verde = automatico, grigio = manuale, giallo = qualcosa da controllare, rosso = guasto (i dettagli sono in Allarmi).

async function leggi(chiave) {
  const { data } = await supabase.from('mkt_impostazioni').select('valore').eq('chiave', chiave).maybeSingle()
  try { return JSON.parse(data?.valore || '{}') } catch { return {} }
}

export function useAutomatico() {
  return useQuery({
    queryKey: ['steadypost-automatico'],
    queryFn: async () => !!(await leggi('marketing_ia')).attivo,
    refetchInterval: 60000,
  })
}

// Riga sotto il nome della sezione: pallino e stato
export function StatoSteadyPost({ guasti = 0, avvisi = 0 }) {
  const { data: automatico = false } = useAutomatico()
  const stato = guasti > 0 ? { testo: 'Guasto', colore: 'bg-red-500' }
    : avvisi > 0 ? { testo: 'Da controllare', colore: 'bg-amber-400' }
    : automatico ? { testo: 'Automatico', colore: 'bg-emerald-500' }
    : { testo: 'Manuale', colore: 'bg-gray-400' }
  return (
    <span className="flex items-center gap-1.5 text-[11px] font-normal text-gray-500">
      <span className={`h-1.5 w-1.5 rounded-full ${stato.colore}`} />{stato.testo}
    </span>
  )
}

// L'interruttore: sta accanto al pulsante della sezione (non dentro), sulla riga dello stato
export default function InterruttoreSteadyPost({ puoCambiare = true }) {
  const qc = useQueryClient()
  const aggiunte = useAggiunte() || []
  const { data: automatico = false, isLoading } = useAutomatico()
  const cambia = useMutation({
    mutationFn: async nuovo => {
      const chiavi = ['marketing_ia', ...(aggiunte.includes('secondo_pubblico') ? ['marketing_ia_pro'] : [])]
      for (const chiave of chiavi) {
        const valore = { ...(await leggi(chiave)), attivo: nuovo }
        const { error } = await supabase.from('mkt_impostazioni')
          .upsert({ chiave, valore: JSON.stringify(valore), aggiornato_il: new Date().toISOString() })
        if (error) throw error
      }
      return nuovo
    },
    onSuccess: nuovo => {
      qc.setQueryData(['steadypost-automatico'], nuovo)
      qc.invalidateQueries({ queryKey: ['mkt-ia'] })
      toast.success(nuovo ? 'Automatico: da ora decide e prepara tutto l\'IA' : 'Manuale: da ora decidi e prepari tu')
    },
    onError: () => toast.error('Non sono riuscito a cambiare la modalità. Riprova.'),
  })

  function premi(e) {
    e.stopPropagation()
    if (!puoCambiare || cambia.isPending || isLoading) return
    cambia.mutate(!automatico)
  }

  return (
    <button type="button" role="switch" aria-checked={automatico}
      aria-label={automatico ? 'Passa al manuale' : 'Passa all\'automatico'}
      title={puoCambiare ? (automatico ? 'Automatico: tocca per passare al manuale' : 'Manuale: tocca per passare all\'automatico') : 'Solo chi gestisce il marketing può cambiarlo'}
      onClick={premi} data-interruttore
      className={`relative h-3.5 w-8 shrink-0 rounded-full transition-colors ${automatico ? 'bg-emerald-500' : 'bg-gray-300'} ${puoCambiare ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
      <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white shadow transition-all ${automatico ? 'left-5' : 'left-0.5'}`} />
    </button>
  )
}
