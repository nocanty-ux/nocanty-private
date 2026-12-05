import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Bot, Play, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { formatQuando } from '@/lib/marketing'
import { useModoIA } from '@/components/admin/SezioneIA'

// L'IA dentro il sistema: a che punto è il giro della settimana (fatto a passi dalla funzione mkt-ia)
const NOMI = { 'post:*': 'Social Manager: i post', su_richiesta: 'contenuto chiesto in chat', chat: 'risposta del direttore', analisi: 'Data Analyst: i numeri', concorrenti: 'Competitor Analyst', piano: 'il direttore: strategia e compiti', seo: 'SEO Specialist: articoli', email: 'Email Manager: newsletter', gruppi: 'Social Manager: gruppi', annunci: 'Advertising Manager', controllo: 'Brand Controller: revisione', chiusura: 'il direttore: riepilogo per te' }
export const nomePasso = p => NOMI[p] || (p?.startsWith('post:') ? `Social Manager: ${p.slice(5)}` : p?.startsWith('rifai:') ? 'si rifà quello che è stato bocciato' : p)

export default function LavoroIA({ automatico }) {
  const qc = useQueryClient()
  const abbonamento = useModoIA() === 'abbonamento'
  const { data: l } = useQuery({
    queryKey: ['mkt-ia-lavoro'],
    queryFn: async () => (await supabase.from('mkt_ia_lavori').select('*').eq('tipo', 'settimana').order('creato_il', { ascending: false }).limit(1)).data?.[0] || null,
    refetchInterval: 30000,
  })
  const avvia = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.rpc('mkt_ia_avvia_ora'); if (error) throw error; return data },
    onSuccess: d => { qc.invalidateQueries({ queryKey: ['mkt-ia-lavoro'] }); toast.success(d !== 'avviato' ? 'Il team sta già lavorando' : abbonamento ? 'La prepara il compito programmato del tuo account Claude, al suo prossimo giro' : 'L\'IA comincia entro 10 minuti: trovi i contenuti in Da approvare') },
    onError: e => toast.error(e.message),
  })
  const inCorso = l && ['in_coda', 'in_corso'].includes(l.stato)
  const passi = Array.isArray(l?.passi) ? l.passi : []
  return (
    <div className="card p-5 flex flex-wrap items-center gap-4">
      <div className="w-11 h-11 rounded-full flex items-center justify-center bg-indigo-50"><Bot className="w-5 h-5 text-indigo-600" /></div>
      <div className="flex-1 min-w-[220px]">
        <p className="font-semibold text-gray-900">Lavoro del team</p>
        <p className="text-sm text-gray-500">
          {!l ? 'Nessun giro ancora: il primo parte il giorno previsto, oppure premi «Prepara adesso».'
            : inCorso && abbonamento ? (l.stato === 'in_coda' ? 'Settimana in attesa del compito programmato del tuo account Claude.' : 'Il compito programmato del tuo account Claude sta preparando la settimana.')
            : inCorso ? `La riunione della settimana è in corso: passo ${Math.min(l.passo + 1, passi.length || 1)} di ${passi.length || '…'}${passi[l.passo] ? ` (${nomePasso(passi[l.passo])})` : ''}.`
            : l.stato === 'errore' ? `Ultimo giro non riuscito (${formatQuando(l.aggiornato_il)}): ${l.esito || 'vedi Allarmi'}.`
            : `Ultimo giro ${formatQuando(l.aggiornato_il)}. ${l.esito || ''}`}
        </p>
      </div>
      {automatico && (
        <button type="button" onClick={() => avvia.mutate()} disabled={avvia.isPending || inCorso} className="btn-secondary text-sm inline-flex items-center gap-1.5">
          {inCorso ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}{inCorso ? 'Al lavoro…' : 'Prepara adesso'}
        </button>
      )}
    </div>
  )
}
