// Impostazioni → Intelligenza artificiale → Immagini dei post (2.0.2): il Graphic Designer del team.
// Tre modi: foto gratuite (0 €), create con l'IA (budget al mese), misto (IA solo per i post scelti).
// Il budget finito ferma le immagini IA e il direttore chiede in Chat: alzare il budget o foto gratuite fino al mese dopo.
import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Palette, CheckCircle2, XCircle, ShieldCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'

const MODI = [
  { id: 'gratuite', nome: 'Foto gratuite', nota: 'Foto pronte dal web e modelli grafici. 0 €' },
  { id: 'ia', nome: "Create con l'IA", nota: 'Ogni immagine fatta su misura, con un budget al mese' },
  { id: 'misto', nome: 'Misto', nota: "IA per i post importanti, foto gratuite per il resto" },
]
const PER = [
  { id: 'promozioni', nome: 'promozioni e offerte' },
  { id: 'caroselli', nome: 'caroselli' },
  { id: 'annunci', nome: 'annunci a pagamento' },
  { id: 'copertine', nome: 'copertine degli articoli' },
]
const SERVIZI = [
  { id: 'fal', nome: 'fal.ai: più modelli, una chiave', segreto: 'FAL_KEY' },
  { id: 'openai', nome: 'OpenAI · GPT Image', segreto: 'OPENAI_API_KEY' },
  { id: 'google', nome: 'Google · Nano Banana', segreto: 'GOOGLE_AI_KEY' },
]
const QUALITA = [{ id: 'economica', nome: 'Economica' }, { id: 'media', nome: 'Media' }, { id: 'migliore', nome: 'Migliore' }]
const euro = n => `${Number(n || 0).toFixed(2).replace('.', ',')} €`
const MESE = () => new Date().toLocaleDateString('it', { month: 'long' }).replace(/^./, c => c.toUpperCase())

export default function ImmaginiIA() {
  const qc = useQueryClient()
  const { data: st } = useQuery({ queryKey: ['mkt-immagini'], queryFn: async () => (await supabase.rpc('mkt_immagini_stato')).data || {}, refetchInterval: 60000 })
  const [budget, setBudget] = useState('')
  useEffect(() => { if (st?.budget_mese !== undefined) setBudget(String(st.budget_mese)) }, [st?.budget_mese])
  const [verifica, setVerifica] = useState(null)

  const salva = useMutation({
    mutationFn: async p => { const { error } = await supabase.rpc('mkt_immagini_imposta', { p }); if (error) throw error },
    onSuccess: () => { setVerifica(null); qc.invalidateQueries({ queryKey: ['mkt-immagini'] }) },
    onError: e => toast.error(e.message),
  })
  const prova = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('mkt-immagini', { body: { azione: 'verifica' } })
      if (error) { const d = await error.context?.json?.().catch(() => null); throw new Error(d?.errore || error.message) }
      return data
    },
    onSuccess: d => setVerifica(d),
    onError: e => toast.error(e.message),
  })
  if (!st) return <div className="card p-5 text-sm text-gray-500">Carico le immagini…</div>

  const modo = st.modo || 'gratuite'
  const costi = st.costi || {}
  const conIA = modo !== 'gratuite'
  const budgetN = Number(st.budget_mese || 0), speso = Number(st.speso_mese || 0)
  const perc = budgetN > 0 ? Math.min(100, Math.round((speso / budgetN) * 100)) : 0
  const pausa = st.pausa_fino && new Date() < new Date(st.pausa_fino)
  const servizio = SERVIZI.find(s => s.id === (st.servizio || 'fal')) || SERVIZI[0]

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Palette className="h-5 w-5 text-gray-500" />
        <h2 className="text-base font-semibold text-gray-900">Immagini dei post</h2>
        <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs ${conIA && !pausa ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
          {conIA ? (pausa ? 'Graphic Designer in pausa: foto gratuite' : 'Graphic Designer attivo') : 'Solo foto gratuite'}
        </span>
      </div>
      <p className="text-xs text-gray-500">Da dove prendono le immagini i post, gli articoli e gli annunci.</p>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {MODI.map(m => (
          <button key={m.id} type="button" onClick={() => salva.mutate({ modo: m.id })} disabled={salva.isPending}
            className={`rounded-lg border p-3 text-left text-sm ${modo === m.id ? 'border-bordeaux-500 ring-1 ring-bordeaux-500' : 'border-gray-200 hover:bg-gray-50'}`}>
            <span className="font-medium text-gray-900">{m.nome}</span>
            <span className="mt-0.5 block text-xs text-gray-500">{m.nota}</span>
          </button>
        ))}
      </div>

      {modo === 'misto' && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-700">
          <span className="text-gray-500">Con l'IA per:</span>
          {PER.map(x => {
            const sel = (st.per || []).includes(x.id)
            return (
              <label key={x.id} className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={sel} disabled={salva.isPending}
                  onChange={() => salva.mutate({ per: sel ? (st.per || []).filter(y => y !== x.id) : [...(st.per || []), x.id] })} />
                {x.nome}
              </label>
            )
          })}
        </div>
      )}

      {conIA && (
        <>
          <div className="mt-4 grid gap-4 border-t border-gray-100 pt-4 sm:grid-cols-2">
            <div className="space-y-2 text-sm">
              <label className="block text-xs text-gray-500">Servizio
                <select className="input mt-1 w-full" value={st.servizio || 'fal'} onChange={e => salva.mutate({ servizio: e.target.value })}>
                  {SERVIZI.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </select>
              </label>
              <label className="block text-xs text-gray-500">Qualità
                <select className="input mt-1 w-full" value={st.qualita || 'media'} onChange={e => salva.mutate({ qualita: e.target.value })}>
                  {QUALITA.map(q => <option key={q.id} value={q.id}>{q.nome}: circa {euro(costi[q.id])} a immagine</option>)}
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn-secondary text-sm" onClick={() => prova.mutate()} disabled={prova.isPending}>{prova.isPending ? 'Verifico…' : 'Verifica connessione'}</button>
                {verifica && (verifica.configurato
                  ? <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 className="h-4 w-4" />Chiave collegata ({verifica.modello})</span>
                  : <span className="inline-flex items-center gap-1 text-xs text-red-700"><XCircle className="h-4 w-4" />Manca il segreto {verifica.segreto} nelle funzioni di Supabase</span>)}
              </div>
              {!verifica && <p className="text-xs text-gray-500">Serve il segreto {servizio.segreto} nelle funzioni di Supabase.</p>}
            </div>
            <div className="text-sm">
              <label className="block text-xs text-gray-500">Budget al mese (€)
                <div className="mt-1 flex gap-2">
                  <input className="input w-full" inputMode="decimal" value={budget} onChange={e => setBudget(e.target.value.replace(',', '.'))} />
                  <button type="button" className="btn-secondary text-sm" disabled={salva.isPending || budget === String(st.budget_mese)}
                    onClick={() => salva.mutate({ budget_mese: Number(budget) || 0 })}>Salva</button>
                </div>
              </label>
              <div className="mt-3 rounded-lg bg-gray-50 p-3">
                <p className="text-xs text-gray-500">{MESE()}</p>
                <p className="text-lg font-semibold text-gray-900">{euro(speso)} <span className="text-sm font-normal text-gray-500">su {euro(budgetN)} · {st.fatte_mese || 0} immagini</span></p>
                <div className="mt-1.5 h-1.5 rounded-full bg-gray-200"><div className={`h-1.5 rounded-full ${perc >= 100 ? 'bg-red-500' : 'bg-bordeaux-500'}`} style={{ width: `${perc}%` }} /></div>
                {(st.da_fare > 0 || st.attesa_budget > 0) && <p className="mt-2 text-xs text-gray-600">{st.da_fare > 0 && `${st.da_fare} in preparazione`}{st.da_fare > 0 && st.attesa_budget > 0 && ' · '}{st.attesa_budget > 0 && <span className="text-amber-700">{st.attesa_budget} ferme: budget finito, decidi in Direttore IA → Chat</span>}</p>}
                {st.errori_7g > 0 && <p className="mt-1 text-xs text-red-700">{st.errori_7g} non riuscite negli ultimi 7 giorni: hanno tenuto la foto gratuita</p>}
              </div>
            </div>
          </div>
          <p className="mt-3 flex items-start gap-1.5 text-xs text-gray-500"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />Il Brand Controller guarda ogni immagine prima di Da approvare: marchio, scritte sbagliate, mani e volti strani. Quelle sbagliate si rifanno. Finito il budget, il direttore si ferma e ti chiede in chat se alzarlo o passare alle foto gratuite fino al mese dopo.</p>
        </>
      )}
    </div>
  )
}
