import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Star, Globe, Lock, X, Check } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'

const STATI = [['in_attesa', 'Da approvare'], ['pubblicata', 'Pubblicate'], ['privata', 'Tenute private'], ['rifiutata', 'Rifiutate']]
const BANDIERA = { it: '🇮🇹', en: '🇬🇧', fr: '🇫🇷', ru: '🇷🇺' }
const Stelle = ({ n }) => <span className="inline-flex">{[1, 2, 3, 4, 5].map(i => <Star key={i} className="h-4 w-4" style={{ color: '#e8a33d', fill: i <= n ? '#f5b94a' : 'transparent' }} />)}</span>

/** Marketing → Recensioni: arrivano dopo la consulenza; si pubblicano sul sito (diventano testimonianze) o si tengono private. */
export default function MarketingRecensioni() {
  const [stato, setStato] = useState('in_attesa')
  const { data: lista = [], isLoading } = useQuery({
    queryKey: ['recensioni', stato],
    queryFn: async () => {
      const { data, error } = await supabase.from('recensioni').select('*, persona:profiles(nome, cognome, email)').eq('stato', stato).order('created_at', { ascending: false })
      if (error) throw error
      return data || []
    },
  })
  const { data: conteggi = {} } = useQuery({
    queryKey: ['recensioni-conteggi'],
    queryFn: async () => { const { data } = await supabase.from('recensioni').select('stato, voto'); const c = {}; let s = 0; for (const r of data || []) { c[r.stato] = (c[r.stato] || 0) + 1; s += r.voto } c.media = data?.length ? (s / data.length).toFixed(1) : null; c.tot = data?.length || 0; return c },
  })
  return (
    <div className="space-y-5">
      <PageHeader title="Recensioni" subtitle="Arrivano il giorno dopo la consulenza con Antonio. Le approvi qui: se la cliente ha dato il consenso puoi pubblicarle sul sito, dove diventano testimonianze (Home e Risorse)." />
      {conteggi.tot > 0 && <p className="flex items-center gap-2 text-sm text-gray-600"><Stelle n={Math.round(conteggi.media)} /> media {conteggi.media} su {conteggi.tot} recensioni</p>}
      <div className="flex flex-wrap gap-2">
        {STATI.map(([s, l]) => (
          <button key={s} onClick={() => setStato(s)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${stato === s ? 'bg-bordeaux-700 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'}`}>
            {l}{conteggi[s] ? ` (${conteggi[s]})` : ''}
          </button>
        ))}
      </div>
      {isLoading ? <p className="text-sm text-gray-400">…</p> : !lista.length ? <div className="card p-10 text-center text-sm text-gray-400">Nessuna recensione qui.</div>
        : <div className="space-y-4">{lista.map(r => <Scheda key={r.id} r={r} />)}</div>}
    </div>
  )
}

function Scheda({ r }) { // eslint-disable-line react/prop-types
  const qc = useQueryClient()
  const primaFrase = (r.testo || '').split(/(?<=[.!?])\s/)[0].slice(0, 80)
  const [titolo, setTitolo] = useState(primaFrase)
  const [testo, setTesto] = useState(r.testo || '')
  const [firma, setFirma] = useState(r.firma || 'Testimonianza anonima')
  const [modifica, setModifica] = useState(false)
  const aggiorna = () => { qc.invalidateQueries({ queryKey: ['recensioni'] }); qc.invalidateQueries({ queryKey: ['recensioni-conteggi'] }); qc.invalidateQueries({ queryKey: ['admin-avvisi'] }) }
  const pubblica = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('pubblica_recensione', { p_id: r.id, p_titolo: titolo, p_testo: testo, p_firma: firma }); if (error) throw error },
    onSuccess: () => { toast.success('Pubblicata sul sito tra le testimonianze'); aggiorna() }, onError: e => toast.error(e.message),
  })
  const cambia = useMutation({
    mutationFn: async s => { const { error } = await supabase.from('recensioni').update({ stato: s }).eq('id', r.id); if (error) throw error },
    onSuccess: () => aggiorna(), onError: e => toast.error(e.message),
  })
  const nome = r.persona ? `${r.persona.nome || ''} ${r.persona.cognome || ''}`.trim() : ''
  return (
    <div className={`card p-5 ${r.voto <= 2 && r.stato === 'in_attesa' ? 'ring-2 ring-red-200' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3"><Stelle n={r.voto} /><span className="text-sm text-gray-500">{BANDIERA[r.lingua]} {new Date(r.created_at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
        <Link to={`/dashboard/admin/clienti/${r.profile_id}`} className="text-sm text-bordeaux-700 hover:underline">{nome || r.persona?.email}</Link>
      </div>
      {modifica ? (
        <div className="mt-3 space-y-2">
          <input value={titolo} onChange={e => setTitolo(e.target.value)} placeholder="Titolo della testimonianza" className="input w-full" />
          <textarea value={testo} onChange={e => setTesto(e.target.value)} rows={4} className="input w-full" />
          <input value={firma} onChange={e => setFirma(e.target.value)} placeholder="Firma" className="input w-full" />
        </div>
      ) : (
        <>
          {r.testo ? <p className="mt-3 whitespace-pre-line text-gray-800">{r.testo}</p> : <p className="mt-3 text-sm italic text-gray-400">Solo le stelle, senza testo.</p>}
          <p className="mt-2 text-sm text-gray-500">{r.pubblicabile ? <>Si può pubblicare, firmata «{r.firma || 'Anonima'}»</> : <span className="inline-flex items-center gap-1"><Lock className="h-3.5 w-3.5" />Non vuole che sia pubblicata</span>}</p>
        </>
      )}
      {r.voto <= 2 && r.stato === 'in_attesa' && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">Recensione bassa: meglio che Antonio le scriva di persona prima di decidere.{r.persona?.email && <> <a href={`mailto:${r.persona.email}`} className="font-medium underline">Scrivile</a></>}</p>}
      {r.stato === 'in_attesa' && (
        <div className="mt-4 flex flex-wrap gap-2">
          {r.pubblicabile && r.testo && (modifica
            ? <button onClick={() => pubblica.mutate()} disabled={pubblica.isPending} className="btn-primary inline-flex items-center gap-1.5"><Globe className="h-4 w-4" />Pubblica così</button>
            : <>
                <button onClick={() => pubblica.mutate()} disabled={pubblica.isPending} className="btn-primary inline-flex items-center gap-1.5"><Globe className="h-4 w-4" />Pubblica sul sito</button>
                <button onClick={() => setModifica(true)} className="rounded-full border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Sistema e pubblica</button>
              </>)}
          <button onClick={() => cambia.mutate('privata')} className="inline-flex items-center gap-1.5 rounded-full border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"><Check className="h-4 w-4" />Approva, tienila privata</button>
          <button onClick={() => cambia.mutate('rifiutata')} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm text-red-600 hover:bg-red-50"><X className="h-4 w-4" />Rifiuta</button>
        </div>
      )}
      {r.stato !== 'in_attesa' && <button onClick={() => cambia.mutate('in_attesa')} className="mt-3 text-xs text-gray-500 underline">Rimetti da approvare</button>}
    </div>
  )
}
