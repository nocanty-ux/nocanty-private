import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'

const CHIAVI = ['passaparola_sconto_amica', 'passaparola_sconto_invitante', 'google_recensioni_url', 'eventi_in_email']

/** Impostazioni → Passaparola, recensioni, eventi */
export default function MarketingPassaparola() {
  const qc = useQueryClient()
  const { data } = useQuery({
    queryKey: ['imp-passaparola'],
    queryFn: async () => Object.fromEntries(((await supabase.from('impostazioni_sito').select('chiave, valore').in('chiave', CHIAVI)).data || []).map(r => [r.chiave, r.valore])),
  })
  const [v, setV] = useState({})
  useEffect(() => { if (data) setV({ passaparola_sconto_amica: '10', passaparola_sconto_invitante: '10', google_recensioni_url: '', eventi_in_email: 'si', ...data }) }, [data])
  const salva = async () => {
    const righe = CHIAVI.map(chiave => ({ chiave, valore: String(v[chiave] ?? ''), aggiornato_il: new Date().toISOString() }))
    const { error } = await supabase.from('impostazioni_sito').upsert(righe)
    if (error) return toast.error(error.message)
    toast.success('Salvato'); qc.invalidateQueries({ queryKey: ['imp-passaparola'] })
  }
  const campo = (k, props) => <input value={v[k] ?? ''} onChange={e => setV(x => ({ ...x, [k]: e.target.value }))} className="input" {...props} />
  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader title="Passaparola, recensioni, eventi" subtitle="Le regole del dopo-iscrizione. Le email collegate le trovi in Email automatiche, gruppo «Dopo l'iscrizione»." />
      <div className="card space-y-4 p-6">
        <h2 className="font-semibold text-gray-900">Passaparola</h2>
        <p className="text-sm text-gray-600">Ogni iscritta ha un link personale (Area riservata → Invita un'amica). Chi arriva dal link riceve subito lo sconto; quando fa il primo acquisto, lo riceve anche chi l'ha invitata. Gli sconti valgono 12 mesi. In futuro si potranno aggiungere premi come eventi e viaggi.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Sconto all'amica (%)</span>{campo('passaparola_sconto_amica', { type: 'number', min: 0, max: 50 })}</label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Sconto a chi invita (%)</span>{campo('passaparola_sconto_invitante', { type: 'number', min: 0, max: 50 })}</label>
        </div>
        <p className="text-xs text-gray-500">Metti 0 per spegnere uno dei due sconti.</p>
      </div>
      <div className="card space-y-3 p-6">
        <h2 className="font-semibold text-gray-900">Recensioni su Google</h2>
        <p className="text-sm text-gray-600">Quando Google Business sarà attivo, incolla qui il link «Chiedi recensioni». Chi lascia 4 o 5 stelle sul sito vedrà anche il pulsante per lasciarla su Google. Finché è vuoto, le recensioni restano solo sul sito.</p>
        {campo('google_recensioni_url', { type: 'url', placeholder: 'https://g.page/r/…/review', className: 'input w-full' })}
      </div>
      <div className="card space-y-3 p-6">
        <h2 className="font-semibold text-gray-900">Eventi nelle email</h2>
        <label className="flex items-start gap-3 text-sm text-gray-700">
          <input type="checkbox" checked={(v.eventi_in_email ?? 'si') !== 'no'} onChange={e => setV(x => ({ ...x, eventi_in_email: e.target.checked ? 'si' : 'no' }))} className="mt-0.5" />
          <span>Aggiungi in fondo alle newsletter e alle email il riquadro «Eventi». A chi non è iscritta dice che sono riservati algli iscritti e invita a iscriversi; algli iscritti propone di farsi avvisare.</span>
        </label>
      </div>
      <button onClick={salva} className="btn-primary">Salva</button>
    </div>
  )
}
