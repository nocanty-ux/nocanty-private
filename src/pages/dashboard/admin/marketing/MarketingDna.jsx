import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'

// Impostazioni → DNA aziendale (2.0.0): la memoria del direttore e del team. È la verità sull'azienda:
// prezzi, sconti e promesse escono solo se sono scritti qui (il Brand Controller lo controlla). I 5 concorrenti li studia il Competitor Analyst.
const BASE = { prodotti: '', prezzi: '', clienti_ideali: '', obiezioni: '', storia_valori: '', concorrenti: [], documenti: '' }
const CAMPI = [
  ['prodotti', 'Prodotti e servizi', 'Cosa vendete, in breve: un prodotto o servizio per riga, con cosa lo rende diverso.'],
  ['prezzi', 'Prezzi, offerte e promozioni', 'Prezzi e sconti che l\'IA può citare. Quello che non è scritto qui non si promette.'],
  ['clienti_ideali', 'Clienti ideali', 'Chi sono, cosa cercano, dove li trovate.'],
  ['obiezioni', 'Obiezioni frequenti', 'I dubbi che i clienti esprimono più spesso e come rispondete.'],
  ['storia_valori', 'Storia e valori', 'Da dove venite, cosa vi sta a cuore, cosa non fareste mai.'],
  ['documenti', 'Documenti utili', 'Incolla testi di listini, presentazioni o FAQ, oppure i link pubblici.'],
]

export default function MarketingDna() {
  const qc = useQueryClient()
  const { data } = useQuery({
    queryKey: ['mkt-dna'],
    queryFn: async () => { const { data: r } = await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'dna').maybeSingle(); try { return { ...BASE, ...JSON.parse(r?.valore || '{}') } } catch { return BASE } },
  })
  const [v, setV] = useState(BASE)
  useEffect(() => { if (data) setV(data) }, [data])
  const salva = useMutation({
    mutationFn: async () => {
      const pulito = { ...v, concorrenti: (v.concorrenti || []).filter(c => String(c.nome || '').trim()).slice(0, 5) }
      const { error } = await supabase.from('mkt_impostazioni').upsert({ chiave: 'dna', valore: JSON.stringify(pulito), aggiornato_il: new Date().toISOString() })
      if (error) throw error
    },
    onSuccess: () => { toast.success('DNA aziendale salvato: il team lo legge dal prossimo lavoro'); qc.invalidateQueries({ queryKey: ['mkt-dna'] }); qc.invalidateQueries({ queryKey: ['mkt-agente-imp'] }) },
    onError: e => toast.error(e.message),
  })
  const conc = v.concorrenti || []
  const setConc = i => (campo, val) => setV(x => ({ ...x, concorrenti: conc.map((c, j) => (j === i ? { ...c, [campo]: val } : c)) }))

  return (
    <div className="space-y-5">
      <PageHeader title="DNA aziendale" subtitle="La memoria del direttore e del team: chi siete, cosa vendete, a chi. Prezzi, sconti e promesse escono solo se sono scritti qui." />
      <div className="grid gap-4 lg:grid-cols-2">
        {CAMPI.map(([k, l, nota]) => (
          <label key={k} className="card block p-4 text-sm">
            <span className="block font-semibold text-gray-900">{l}</span>
            <span className="mb-2 block text-xs text-gray-500">{nota}</span>
            <textarea className="input min-h-[110px] text-sm" value={v[k] || ''} onChange={e => setV(x => ({ ...x, [k]: e.target.value }))} maxLength={k === 'documenti' ? 20000 : 4000} />
          </label>
        ))}
      </div>
      <div className="card space-y-3 p-4">
        <div>
          <p className="text-sm font-semibold text-gray-900">Concorrenti (al massimo 5)</p>
          <p className="text-xs text-gray-500">Il Competitor Analyst li studia una volta al mese, solo su pagine pubbliche (sito, social, pubblicità visibili), e non copia mai i loro testi.</p>
        </div>
        {conc.map((c, i) => (
          <div key={i} className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
            <input className="input text-sm" value={c.nome || ''} onChange={e => setConc(i)('nome', e.target.value)} placeholder="Nome" />
            <input className="input text-sm" value={c.sito || ''} onChange={e => setConc(i)('sito', e.target.value)} placeholder="Sito (https://…)" />
            <input className="input text-sm" value={c.social || ''} onChange={e => setConc(i)('social', e.target.value)} placeholder="Profilo social principale" />
            <button type="button" onClick={() => setV(x => ({ ...x, concorrenti: conc.filter((_, j) => j !== i) }))} aria-label="Togli" className="btn-ghost p-2"><X className="h-4 w-4" /></button>
          </div>
        ))}
        {conc.length < 5 && <button type="button" onClick={() => setV(x => ({ ...x, concorrenti: [...conc, { nome: '', sito: '', social: '' }] }))} className="btn-secondary text-sm inline-flex items-center gap-1"><Plus className="h-4 w-4" />Aggiungi un concorrente</button>}
      </div>
      <button type="button" onClick={() => salva.mutate()} disabled={salva.isPending} className="btn-primary">Salva il DNA aziendale</button>
    </div>
  )
}
