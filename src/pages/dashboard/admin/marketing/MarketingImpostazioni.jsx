import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { RefreshCw } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { usePubblico } from '@/components/admin/SchedeMarketing'
import SezioneLingue from '@/components/admin/SezioneLingue'
import SezioneListe from '@/components/admin/SezioneListe'
import { useAggiunte } from '@/lib/aggiunte'
import { useAuth } from '@/context/AuthContext'

const CHIAVI = ['deploy_hook_url', 'parole_vietate', 'linee_editoriali', 'linee_editoriali_pro', 'email_mittente_notifiche', 'email_mittente_newsletter', 'email_risposte', 'newsletter_ritmo', 'regole_due_pubblici']

/** Impostazioni del reparto marketing: linee editoriali per Claude, parole vietate, ricostruzione del sito. */
export default function MarketingImpostazioni() {
  const pro = usePubblico() === 'secondo'
  const LINEE = pro ? 'linee_editoriali_pro' : 'linee_editoriali'
  const conSecondo = (useAggiunte() || []).includes('secondo_pubblico')
  const qc = useQueryClient()
  // Il deploy hook del sito lo vedono e lo cambiano solo gli amministratori (lo staff Marketing non lo legge)
  const { isAdmin } = useAuth()
  const chiavi = isAdmin ? CHIAVI : CHIAVI.filter(k => k !== 'deploy_hook_url')
  const { data, refetch } = useQuery({
    queryKey: ['mkt-impostazioni', isAdmin],
    queryFn: async () => { const { data, error } = await supabase.from('mkt_impostazioni').select('chiave, valore').in('chiave', chiavi); if (error) throw error; return data },
  })
  const [v, setV] = useState({})
  // Solo quando i dati sono arrivati (un «data = []» predefinito sarebbe un array nuovo a ogni render e farebbe girare l'effetto all'infinito)
  useEffect(() => { if (data) setV(Object.fromEntries(data.map(r => [r.chiave, r.valore || '']))) }, [data])

  const salva = useMutation({
    mutationFn: async () => {
      const righe = chiavi.map(chiave => ({ chiave, valore: (v[chiave] || '').trim() || null, aggiornato_il: new Date().toISOString() }))
      const { error } = await supabase.from('mkt_impostazioni').upsert(righe)
      if (error) throw error
    },
    onSuccess: () => { toast.success('Impostazioni salvate'); refetch(); qc.invalidateQueries({ queryKey: ['mkt-distanza-pubblici'] }) },
    onError: e => toast.error(e.message),
  })
  const rigenera = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('mkt_rigenera_sito'); if (error) throw error },
    onSuccess: () => toast.success('Ricostruzione avviata: il sito si aggiorna in 1–2 minuti'),
    onError: e => toast.error(e.message),
  })

  return (
    <div className="space-y-6">
      <PageHeader title={pro ? 'Regole per i contenuti · Academy' : 'Impostazioni · Basi'} subtitle={pro ? "Le regole che l'IA segue quando scrive per il pubblico Academy." : "Le regole che l'IA segue quando scrive articoli, post e newsletter"}
        action={!pro && <button onClick={() => rigenera.mutate()} disabled={rigenera.isPending} className="btn-secondary text-sm inline-flex items-center gap-2"><RefreshCw className="w-4 h-4" />Ricostruisci il sito ora</button>} />

      <div className="card p-5 space-y-2">
        <label className="block text-sm font-semibold text-gray-900">Linee editoriali</label>
        <p className="text-xs text-gray-500">{pro ? 'Tono, cosa offriamo al pubblico Academy, cosa non promettere. L\'IA le rilegge ogni settimana prima di scrivere per il pubblico Academy.' : 'Tono, temi da trattare o evitare, a chi parliamo. L\'IA le rilegge ogni settimana prima di scrivere.'}</p>
        <textarea className="input min-h-[260px] text-sm" value={v[LINEE] || ''} onChange={e => setV({ ...v, [LINEE]: e.target.value })} />
      </div>

      <div className="card p-5 space-y-2">
        <label className="block text-sm font-semibold text-gray-900">Parole vietate {pro && <span className="text-xs font-normal text-gray-500">(in comune con il pubblico principale)</span>}</label>
        <p className="text-xs text-gray-500">Separate da virgola. Un articolo o un post che le contiene viene rifiutato automaticamente.</p>
        <textarea className="input min-h-[80px] text-sm" value={v.parole_vietate || ''} onChange={e => setV({ ...v, parole_vietate: e.target.value })} />
      </div>

      {!pro && <SezioneLingue />}
      {!pro && <SezioneListe />}

      {!pro && (() => {
        let r = {}
        try { r = JSON.parse(v.regole_due_pubblici || '{}') } catch { r = {} }
        const cambiaRegola = (k, val) => setV({ ...v, regole_due_pubblici: JSON.stringify({ distanza_ore: 2, quota_secondo: 'meta', ...r, [k]: val }) })
        return (
          <div className="card p-5 space-y-3">
            <label className="block text-sm font-semibold text-gray-900">Ritmo e regole</label>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-gray-600 mb-1">Ogni lista della newsletter esce</p>
                <select className="input text-sm" value={v.newsletter_ritmo || 'due_settimane'} onChange={e => setV({ ...v, newsletter_ritmo: e.target.value })}>
                  <option value="settimanale">ogni settimana</option>
                  <option value="due_settimane">ogni 2 settimane, a turno</option>
                  <option value="mensile">una volta al mese</option>
                </select>
              </div>
              {/* Solo con l'aggiunta «secondo pubblico» (SeAggiunta qui mostrerebbe il riquadro «aggiunta non installata» in mezzo alla pagina) */}
              {conSecondo && <>
                <div>
                  <p className="text-xs text-gray-600 mb-1">Ore minime tra un post Imprenditori e uno Academy</p>
                  <input type="number" min="0" max="24" className="input text-sm" value={r.distanza_ore ?? 2} onChange={e => cambiaRegola('distanza_ore', Math.max(0, Math.min(24, Number(e.target.value) || 0)))} />
                </div>
                <div>
                  <p className="text-xs text-gray-600 mb-1">Post del pubblico Academy, al massimo</p>
                  <select className="input text-sm" value={r.quota_secondo || 'meta'} onChange={e => cambiaRegola('quota_secondo', e.target.value)}>
                    <option value="uguale">quanti il pubblico Imprenditori</option>
                    <option value="meta">la metà</option>
                    <option value="terzo">un terzo</option>
                  </select>
                </div>
              </>}
            </div>
            <p className="text-xs text-gray-500">L'IA le rispetta quando prepara la settimana; la funzione che riceve i contenuti le ricontrolla.</p>
          </div>
        )
      })()}

      {!pro && <>
      {isAdmin && (
      <div className="card p-5 space-y-2">
        <label className="block text-sm font-semibold text-gray-900">Deploy hook di Vercel</label>
        <p className="text-xs text-gray-500">L'indirizzo che fa ricostruire il sito quando esce un articolo. Si crea su Vercel → Settings → Git → Deploy Hooks.</p>
        <input className="input text-sm" type="password" placeholder="https://api.vercel.com/v1/integrations/deploy/..." value={v.deploy_hook_url || ''} onChange={e => setV({ ...v, deploy_hook_url: e.target.value })} />
      </div>
      )}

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

      <button onClick={() => salva.mutate()} disabled={salva.isPending || !data} className="btn-primary">Salva impostazioni</button>
    </div>
  )
}
