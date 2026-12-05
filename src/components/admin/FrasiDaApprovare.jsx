import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, Pencil, X, ChevronLeft, ChevronRight, Quote } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { parti } from '@/lib/fuso'

// Frasi del giorno da approvare (scritte dall'IA per l'anno che viene): a blocchi di 25, nell'ordine in cui usciranno.
// «Approva tutte» approva il blocco; si può anche approvare, correggere o spegnere una frase alla volta.
// Il sito mostra solo le frasi approvate: una frase non approvata il suo giorno non esce.
const BLOCCO = 25

// Giorno dell'anno di oggi nel fuso del cliente
const oggiDoy = () => { const p = parti(); return Math.floor((Date.UTC(p.anno, p.mese - 1, p.giorno) - Date.UTC(p.anno, 0, 0)) / 864e5) }
// La prossima data in cui esce una frase del giorno «g» dell'anno
const prossimaData = g => {
  const p = parti(); const oggi = oggiDoy()
  const anno = g >= oggi ? p.anno : p.anno + 1
  const d = new Date(Date.UTC(anno, 0, 1)); d.setUTCDate(g)
  return d
}

async function fetchFrasi() {
  // come il numerino del menu: solo se le frasi del giorno sono accese
  const { data: acceso } = await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'frasi_del_giorno').maybeSingle()
  if (acceso?.valore !== 'si') return []
  const { data, error } = await supabase.from('mkt_frasi').select('id, giorno_anno, testo, traduzioni, categoria').eq('attiva', true).eq('approvata', false)
  if (error) throw error
  const oggi = oggiDoy()
  // in ordine di uscita: da oggi a fine anno, poi dall'inizio dell'anno dopo
  return (data || []).sort((a, b) => ((a.giorno_anno - oggi + 366) % 366) - ((b.giorno_anno - oggi + 366) % 366))
}

export function useFrasiDaApprovare() {
  return useQuery({ queryKey: ['mkt-frasi-da-approvare'], queryFn: fetchFrasi })
}

export default function FrasiDaApprovare() {
  const qc = useQueryClient()
  const { data: frasi = [], isLoading } = useFrasiDaApprovare()
  const [pagina, setPagina] = useState(0)
  const [inModifica, setInModifica] = useState(null)
  const [testo, setTesto] = useState('')
  const blocchi = Math.max(1, Math.ceil(frasi.length / BLOCCO))
  const pag = Math.min(pagina, blocchi - 1)
  const blocco = frasi.slice(pag * BLOCCO, pag * BLOCCO + BLOCCO)

  // «Scarta»: la frase si toglie e l'IA ne scrive un'altra per quel giorno
  const scarta = useMutation({
    mutationFn: async id => { const { error } = await supabase.rpc('mkt_frase_scarta', { p_id: id }); if (error) throw error },
    onSuccess: () => { ['mkt-frasi-da-approvare', 'admin-contatori', 'mkt-frasi', 'admin-frasi'].forEach(k => qc.invalidateQueries({ queryKey: [k] })); toast.success("Scartata: l'IA ne scrive un'altra per quel giorno") },
    onError: e => toast.error(e.message),
  })
  const aggiorna = useMutation({
    mutationFn: async ({ ids, campi }) => {
      const { error } = await supabase.from('mkt_frasi').update(campi).in('id', ids)
      if (error) throw error
      return ids.length
    },
    onSuccess: (n, v) => {
      ;['mkt-frasi-da-approvare', 'admin-contatori', 'mkt-frasi', 'admin-frasi'].forEach(k => qc.invalidateQueries({ queryKey: [k] }))
      setInModifica(null)
      if (v.campi.approvata) toast.success(n > 1 ? `${n} frasi approvate` : 'Frase approvata')
    },
    onError: e => toast.error(e.message),
  })
  const approva = ids => aggiorna.mutate({ ids, campi: { approvata: true, approvata_il: new Date().toISOString() } })

  if (isLoading) return null
  if (!frasi.length) return <div className="card p-6 text-center text-sm text-gray-500"><Quote className="mx-auto mb-2 h-6 w-6 text-gray-300" />Nessuna frase del giorno da approvare.</div>
  return (
    <div className="card p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-gray-900">Frasi del giorno da approvare</p>
          <p className="text-xs text-gray-500">{frasi.length} in tutto, in ordine di uscita. Il sito mostra solo quelle approvate.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setPagina(Math.max(0, pag - 1))} disabled={pag === 0} className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label="Blocco prima"><ChevronLeft className="h-4 w-4" /></button>
          <span className="text-sm text-gray-600">Blocco {pag + 1} di {blocchi}</span>
          <button type="button" onClick={() => setPagina(Math.min(blocchi - 1, pag + 1))} disabled={pag >= blocchi - 1} className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label="Blocco dopo"><ChevronRight className="h-4 w-4" /></button>
          <button type="button" onClick={() => approva(blocco.map(f => f.id))} disabled={aggiorna.isPending} className="btn-primary text-sm inline-flex items-center gap-1.5"><Check className="h-4 w-4" />Approva tutte ({blocco.length})</button>
        </div>
      </div>
      <div className="divide-y divide-gray-100">
        {blocco.map(f => (
          <div key={f.id} className="flex flex-wrap items-start gap-3 py-2.5">
            <span className="w-24 shrink-0 pt-0.5 text-xs text-gray-500">{prossimaData(f.giorno_anno).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</span>
            <div className="min-w-[200px] flex-1">
              {inModifica === f.id
                ? <textarea className="input min-h-[60px] text-sm" value={testo} onChange={e => setTesto(e.target.value)} />
                : <p className="text-sm text-gray-800">{f.testo}</p>}
              {Object.keys(f.traduzioni || {}).length > 0 && inModifica !== f.id && <p className="mt-0.5 text-xs text-gray-400">Tradotta in {Object.keys(f.traduzioni).join(', ').toUpperCase()}</p>}
            </div>
            <div className="flex shrink-0 gap-1">
              {inModifica === f.id ? <>
                <button type="button" onClick={() => aggiorna.mutate({ ids: [f.id], campi: { testo: testo.trim().slice(0, 280), approvata: true, approvata_il: new Date().toISOString() } })} disabled={!testo.trim()} className="btn-primary !py-1 text-xs">Salva e approva</button>
                <button type="button" onClick={() => setInModifica(null)} className="btn-secondary !py-1 text-xs">Annulla</button>
              </> : <>
                <button type="button" onClick={() => approva([f.id])} title="Approva" className="rounded-md p-1.5 text-emerald-600 hover:bg-emerald-50"><Check className="h-4 w-4" /></button>
                <button type="button" onClick={() => { setInModifica(f.id); setTesto(f.testo) }} title="Correggi" className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100"><Pencil className="h-4 w-4" /></button>
                <button type="button" onClick={() => scarta.mutate(f.id)} title="Scarta: l'IA ne scrive un'altra per quel giorno" className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100"><X className="h-4 w-4" /></button>
              </>}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-400">Una frase corretta qui resta tua: l'IA non la riscrive. Le traduzioni restano quelle dell'IA; le correggi in Contenuti → Frasi del giorno.</p>
    </div>
  )
}
