import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { X, Sparkles } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { perCampo, daCampo, etichettaFuso } from '@/lib/fuso'
import { useLingueAttive, lp } from '@/lib/lingue'
import { LINGUE_CONTENUTI } from '@/lib/marketing'
import LogoSocial from '@/components/admin/LogoSocial'

// Nuovo post social scritto a mano (Calendario → «Post social»): scegli i social (anche più di uno), la lingua,
// il testo, la foto e quando esce. Va in calendario già approvato: lo scrivi tu, e SteadyPost lo pubblica all'orario.
// In Automatico l'IA lo rispetta e lo conta nei limiti della settimana.
// «Scrivi la bozza con l'IA» (anche in Manuale): l'IA scrive il post sull'idea data, per ogni social scelto; la bozza arriva in Da approvare.
const SOCIAL = ['facebook', 'instagram', 'linkedin', 'tiktok']

export default function NuovoPost({ pubblico = 'principale', scegliPubblico = false, onChiudi }) {
  const qc = useQueryClient()
  const lingue = useLingueAttive()
  const [pub, setPub] = useState(pubblico)
  const [canali, setCanali] = useState([])
  const [lingua, setLingua] = useState(lp())
  const [testo, setTesto] = useState('')
  const [link, setLink] = useState('')
  const [foto, setFoto] = useState('')
  const [quando, setQuando] = useState(() => perCampo(new Date(Date.now() + 864e5).toISOString()).slice(0, 11) + '09:00')
  const [errore, setErrore] = useState('')
  const [idea, setIdea] = useState('')
  const { data: modoIa } = useQuery({ queryKey: ['mkt-ia-modo'], queryFn: async () => (await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'ia_modo').maybeSingle()).data?.valore || 'api' })
  const chiedi = useMutation({
    mutationFn: async () => {
      // una richiesta per social, tutte o nessuna: i controlli (orario, profilo, lingua, regole) li fa il database e li dice subito
      const { data, error } = await supabase.rpc('mkt_ia_aiuto_post', { p_canali: canali, p_quando: daCampo(quando), p_idea: idea.trim(), p_lingua: lingua, p_pubblico: pub })
      if (error) throw error
      return data
    },
    onSuccess: n => {
      toast.success(`L'IA scrive ${n > 1 ? `${n} bozze` : 'la bozza'}: ${n > 1 ? 'le trovi' : 'la trovi'} in Da approvare ${modoIa === 'abbonamento' ? 'al prossimo giro del compito (entro un\'ora)' : 'entro pochi minuti'}. Se qualcosa va storto lo vedi in Direttore IA → Lavori.`)
      qc.invalidateQueries({ queryKey: ['admin-contatori'] })
      onChiudi()
    },
    onError: e => setErrore(e.message),
  })
  const chiediIa = () => {
    if (!canali.length) return setErrore('Scegli almeno un social')
    if (idea.trim().length < 3) return setErrore('Scrivi in due parole di cosa deve parlare il post')
    if (!quando || new Date(daCampo(quando)) < new Date(Date.now() + (modoIa === 'abbonamento' ? 120 : 30) * 6e4)) return setErrore(modoIa === 'abbonamento' ? 'Con l\'abbonamento scegli un orario ad almeno 2 ore da adesso' : 'Scegli un orario ad almeno mezz\'ora da adesso')
    setErrore(''); chiedi.mutate()
  }
  // Social collegati (per il pubblico scelto, se ha profili propri, altrimenti quelli in comune)
  const { data: collegati = { righe: [], propri: false } } = useQuery({
    queryKey: ['mkt-social-collegati'],
    queryFn: async () => {
      const [c, p] = await Promise.all([
        supabase.from('mkt_canali_social').select('canale, pubblico, collegato, profilo, lingue').eq('collegato', true),
        supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'social_pubblico_2').maybeSingle(),
      ])
      return { righe: c.data || [], propri: p.data?.valore === 'propri' }
    },
  })
  // i social dove questo pubblico può uscire: con i profili propri del secondo pubblico, solo quelli collegati per lui
  const profilo = pub === 'secondo' && collegati.propri ? 'secondo' : 'principale'
  const disponibili = SOCIAL.filter(s => collegati.righe.some(c => c.canale === s && (c.pubblico || 'principale') === profilo))
  const crea = useMutation({
    mutationFn: async () => {
      const programmato_il = daCampo(quando)
      const righe = canali.map(canale => ({
        canale, lingua, testo: testo.trim(), link: link.trim() || null, immagine_url: foto.trim() || null,
        programmato_il, stato: 'programmato', fonte: 'manuale', pubblico: pub,
      }))
      const { error } = await supabase.from('mkt_post_social').insert(righe)
      if (error) throw error
      return righe.length
    },
    onSuccess: n => {
      toast.success(n > 1 ? `${n} post in calendario` : 'Post in calendario')
      qc.invalidateQueries({ queryKey: ['mkt-calendario'] }); qc.invalidateQueries({ queryKey: ['mkt-post'] })
      onChiudi()
    },
    onError: e => setErrore(e.message),
  })
  const invia = () => {
    if (!canali.length) return setErrore('Scegli almeno un social')
    if (testo.trim().length < 5) return setErrore('Scrivi il testo del post')
    if (canali.some(c => c === 'instagram' || c === 'tiktok') && !foto.trim()) return setErrore('Instagram e TikTok vogliono una foto: incolla l\'indirizzo dell\'immagine')
    if (foto.trim() && !/^https:\/\//.test(foto.trim())) return setErrore('L\'indirizzo della foto deve cominciare con https://')
    if (link.trim() && !/^https?:\/\//.test(link.trim())) return setErrore('Il link deve cominciare con https://')
    if (!quando || new Date(daCampo(quando)) < new Date()) return setErrore('Scegli un giorno e un\'ora nel futuro')
    setErrore(''); crea.mutate()
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onChiudi}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-base font-semibold text-gray-900">Nuovo post social</p>
          <button type="button" onClick={onChiudi} aria-label="Chiudi" className="text-gray-400 hover:text-gray-700"><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4">
          {scegliPubblico && (
            <div>
              <p className="mb-1 text-sm font-medium text-gray-900">Pubblico</p>
              <div className="inline-flex rounded-lg bg-gray-100 p-0.5">
                {[['principale', 'Imprenditori'], ['secondo', 'Academy']].map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setPub(k)} className={`rounded-md px-3 py-1 text-sm ${pub === k ? 'bg-white font-medium shadow-sm' : 'text-gray-500'}`}>{l}</button>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="mb-1 text-sm font-medium text-gray-900">Dove esce</p>
            {!disponibili.length && <p className="text-sm text-amber-700">Nessun social collegato: collegali in Impostazioni → Canali social.</p>}
            <div className="flex flex-wrap gap-2">
              {disponibili.map(s => (
                <button key={s} type="button" onClick={() => setCanali(c => c.includes(s) ? c.filter(x => x !== s) : [...c, s])}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm ${canali.includes(s) ? 'border-gray-900 bg-gray-50 font-medium' : 'border-gray-200 text-gray-600'}`}>
                  <LogoSocial dove={s} />{s === 'linkedin' ? 'LinkedIn' : s === 'tiktok' ? 'TikTok' : s[0].toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm"><span className="mb-1 block font-medium text-gray-900">Quando ({etichettaFuso})</span>
              <input type="datetime-local" className="input text-sm" value={quando} onChange={e => setQuando(e.target.value)} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium text-gray-900">Lingua</span>
              <select className="input text-sm" value={lingua} onChange={e => setLingua(e.target.value)}>{lingue.map(l => <option key={l} value={l}>{LINGUE_CONTENUTI[l] || l}</option>)}</select></label>
          </div>
          <div className="rounded-lg border border-violet-200 bg-violet-50/60 p-3">
            <p className="flex items-center gap-1.5 text-sm font-medium text-violet-900"><Sparkles className="h-4 w-4" />Fatti aiutare dall'IA</p>
            <p className="mb-2 text-xs text-violet-800/80">Scrivi l'idea: l'IA prepara il post per i social scelti, nel giorno e nella lingua indicati. La bozza arriva in Da approvare{modoIa === 'abbonamento' ? " al prossimo giro del compito (entro un'ora)" : ' entro pochi minuti'}.</p>
            <div className="flex gap-2">
              <input className="input flex-1 text-sm" value={idea} onChange={e => setIdea(e.target.value)} maxLength={500} placeholder="Es. i tre errori più comuni prima di una seduta" />
              <button type="button" onClick={chiediIa} disabled={chiedi.isPending} className="btn-secondary shrink-0 text-sm">Scrivi la bozza con l'IA</button>
            </div>
          </div>
          <p className="text-center text-xs text-gray-400">oppure scrivilo tu</p>
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-900">Testo</span>
            <textarea className="input min-h-[120px] text-sm" value={testo} onChange={e => setTesto(e.target.value)} maxLength={2200} /></label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-900">Foto (indirizzo https://, obbligatoria per Instagram e TikTok)</span>
            <input className="input text-sm" value={foto} onChange={e => setFoto(e.target.value)} placeholder="https://…" /></label>
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-900">Link (facoltativo)</span>
            <input className="input text-sm" value={link} onChange={e => setLink(e.target.value)} placeholder="https://…" /></label>
          {errore && <p className="text-sm text-red-600">{errore}</p>}
          <p className="text-xs text-gray-500">Il post va in calendario già approvato e SteadyPost lo pubblica all'orario. Puoi cambiare la foto o spostarlo da Contenuti → Post social. La bozza dell'IA invece passa da Da approvare.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onChiudi} className="btn-secondary text-sm">Annulla</button>
            <button type="button" onClick={invia} disabled={crea.isPending} className="btn-primary text-sm">Metti in calendario</button>
          </div>
        </div>
      </div>
    </div>
  )
}
