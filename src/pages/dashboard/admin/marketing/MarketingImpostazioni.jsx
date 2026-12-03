import { useEffect, useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { RefreshCw } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { usaPubblico } from '@/components/admin/SchedeMarketing'
import SezioneLingue from '@/components/admin/SezioneLingue'
import SezioneListe from '@/components/admin/SezioneListe'

const CHIAVI = ['deploy_hook_url', 'parole_vietate', 'linee_editoriali', 'linee_editoriali_pro', 'email_mittente_notifiche', 'email_mittente_newsletter', 'email_risposte']

/** Impostazioni del reparto marketing: linee editoriali per Claude, parole vietate, ricostruzione del sito. */
export default function MarketingImpostazioni() {
  const pro = usaPubblico() === 'professionisti'
  const LINEE = pro ? 'linee_editoriali_pro' : 'linee_editoriali'
  const { data = [], refetch } = useQuery({
    queryKey: ['mkt-impostazioni'],
    queryFn: async () => { const { data, error } = await supabase.from('impostazioni_sito').select('chiave, valore').in('chiave', CHIAVI); if (error) throw error; return data },
  })
  const [v, setV] = useState({})
  useEffect(() => { setV(Object.fromEntries(data.map(r => [r.chiave, r.valore || '']))) }, [data])

  const salva = useMutation({
    mutationFn: async () => {
      const righe = CHIAVI.map(chiave => ({ chiave, valore: (v[chiave] || '').trim() || null, aggiornato_il: new Date().toISOString() }))
      const { error } = await supabase.from('impostazioni_sito').upsert(righe)
      if (error) throw error
    },
    onSuccess: () => { toast.success('Impostazioni salvate'); refetch() },
    onError: e => toast.error(e.message),
  })
  const rigenera = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('rigenera_sito'); if (error) throw error },
    onSuccess: () => toast.success('Ricostruzione avviata: il sito si aggiorna in 1–2 minuti'),
    onError: e => toast.error(e.message),
  })

  return (
    <div className="space-y-6">
      <PageHeader title={pro ? 'Regole per i contenuti · Academy' : 'Impostazioni marketing'} subtitle={pro ? "Le regole che l'IA segue quando scrive per l’Academy." : "Le regole che l'IA segue quando scrive articoli, post e newsletter"}
        action={!pro && <button onClick={() => rigenera.mutate()} disabled={rigenera.isPending} className="btn-secondary text-sm inline-flex items-center gap-2"><RefreshCw className="w-4 h-4" />Ricostruisci il sito ora</button>} />

      <div className="card p-5 space-y-2">
        <label className="block text-sm font-semibold text-gray-900">Linee editoriali</label>
        <p className="text-xs text-gray-500">{pro ? 'Tono professionale, cosa offriamo al’Academy, cosa non promettere. L\'IA le rilegge ogni venerdì prima di scrivere per l’Academy.' : 'Tono, temi da trattare o evitare, a chi parliamo. L\'IA le rilegge ogni venerdì prima di scrivere.'}</p>
        <textarea className="input min-h-[260px] text-sm" value={v[LINEE] || ''} onChange={e => setV({ ...v, [LINEE]: e.target.value })} />
      </div>

      <div className="card p-5 space-y-2">
        <label className="block text-sm font-semibold text-gray-900">Parole vietate {pro && <span className="text-xs font-normal text-gray-500">(in comune con i clienti)</span>}</label>
        <p className="text-xs text-gray-500">Separate da virgola. Un articolo o un post che le contiene viene rifiutato automaticamente.</p>
        <textarea className="input min-h-[80px] text-sm" value={v.parole_vietate || ''} onChange={e => setV({ ...v, parole_vietate: e.target.value })} />
      </div>

      {!pro && <SezioneLingue />}
      {!pro && <SezioneListe />}

      {!pro && <>
      <div className="card p-5 space-y-2">
        <label className="block text-sm font-semibold text-gray-900">Deploy hook di Vercel</label>
        <p className="text-xs text-gray-500">L'indirizzo che fa ricostruire il sito quando esce un articolo. Si crea su Vercel → Settings → Git → Deploy Hooks.</p>
        <input className="input text-sm" type="password" placeholder="https://api.vercel.com/v1/integrations/deploy/..." value={v.deploy_hook_url || ''} onChange={e => setV({ ...v, deploy_hook_url: e.target.value })} />
      </div>

      <div className="card p-5 space-y-3">
        <label className="block text-sm font-semibold text-gray-900">Email</label>
        <p className="text-xs text-gray-500">Mittenti delle email (devono essere del dominio nocanty.com) e la casella dove arrivano le risposte.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><p className="text-xs text-gray-600 mb-1">Notifiche</p><input className="input text-sm" value={v.email_mittente_notifiche || ''} onChange={e => setV({ ...v, email_mittente_notifiche: e.target.value })} /></div>
          <div><p className="text-xs text-gray-600 mb-1">Newsletter</p><input className="input text-sm" value={v.email_mittente_newsletter || ''} onChange={e => setV({ ...v, email_mittente_newsletter: e.target.value })} /></div>
          <div><p className="text-xs text-gray-600 mb-1">Risposte a</p><input className="input text-sm" value={v.email_risposte || ''} onChange={e => setV({ ...v, email_risposte: e.target.value })} /></div>
        </div>
      </div>
      </>}

      <button onClick={() => salva.mutate()} disabled={salva.isPending} className="btn-primary">Salva impostazioni</button>
    </div>
  )
}
