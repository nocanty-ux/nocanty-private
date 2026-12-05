import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { useAggiunte } from '@/lib/aggiunte'

const CHIAVI = ['passaparola_sconto_invitato', 'passaparola_sconto_invitante', 'google_recensioni_url']

/** Impostazioni → Passaparola e recensioni (aggiunte facoltative: ogni riquadro compare se la sua aggiunta è installata) */
export default function MarketingPassaparola() {
  const qc = useQueryClient()
  const aggiunte = useAggiunte() || []
  const { data } = useQuery({
    queryKey: ['imp-passaparola'],
    queryFn: async () => Object.fromEntries(((await supabase.from('mkt_impostazioni').select('chiave, valore').in('chiave', CHIAVI)).data || []).map(r => [r.chiave, r.valore])),
  })
  const [v, setV] = useState({})
  useEffect(() => { if (data) setV({ passaparola_sconto_invitato: '10', passaparola_sconto_invitante: '10', google_recensioni_url: '', ...data }) }, [data])
  const salva = async () => {
    if (!data) return toast.error('Aspetta che le impostazioni siano caricate') // altrimenti si salverebbero campi vuoti
    const righe = CHIAVI.map(chiave => ({ chiave, valore: String(v[chiave] ?? ''), aggiornato_il: new Date().toISOString() }))
    const { error } = await supabase.from('mkt_impostazioni').upsert(righe)
    if (error) return toast.error(error.message)
    toast.success('Salvato'); qc.invalidateQueries({ queryKey: ['imp-passaparola'] })
  }
  const campo = (k, props) => <input value={v[k] ?? ''} onChange={e => setV(x => ({ ...x, [k]: e.target.value }))} className="input" {...props} />
  return (
    <div className="space-y-5">
      <PageHeader title="Passaparola e recensioni" subtitle="Le regole del dopo-iscrizione. Le email collegate le trovi in Email automatiche, gruppo «Passaparola e recensioni»." />
      {aggiunte.includes('passaparola') && <div className="card space-y-4 p-6">
        <h2 className="font-semibold text-gray-900">Passaparola</h2>
        <p className="text-sm text-gray-600">Ogni persona iscritta al prodotto ha un codice invito personale. Chi si iscrive con il codice riceve subito lo sconto; quando paga la prima volta, lo riceve anche chi l'ha invitata. Gli sconti valgono 12 mesi. Il prodotto li legge e li applica con le funzioni descritte nel manuale.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Sconto a chi viene invitato (%)</span>{campo('passaparola_sconto_invitato', { type: 'number', min: 0, max: 50 })}</label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Sconto a chi invita (%)</span>{campo('passaparola_sconto_invitante', { type: 'number', min: 0, max: 50 })}</label>
        </div>
        <p className="text-xs text-gray-500">Metti 0 per spegnere uno dei due sconti.</p>
      </div>}
      {aggiunte.includes('recensioni') && <div className="card space-y-3 p-6">
        <h2 className="font-semibold text-gray-900">Recensioni su Google</h2>
        <p className="text-sm text-gray-600">Incolla qui il link «Chiedi recensioni» di Google Business. Chi lascia 4 o 5 stelle vedrà anche il pulsante per lasciarla su Google. Finché è vuoto, le recensioni restano solo sul sito.</p>
        {campo('google_recensioni_url', { type: 'url', placeholder: 'https://g.page/r/…/review', className: 'input w-full' })}
      </div>}
      <button onClick={salva} className="btn-primary">Salva</button>
    </div>
  )
}
