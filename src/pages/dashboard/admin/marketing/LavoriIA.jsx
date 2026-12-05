import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { formatQuando } from '@/lib/marketing'
import { nomePasso } from '@/components/admin/LavoroIA'

// Direttore IA → Lavori (2.0.0): tutto quello che il team ha fatto o sta facendo, con l'esito.
// Le riunioni della settimana, gli «Esegui ora», le richieste dal pannello (bozze dell'IA, «Crea i post», frasi, annunci, ordini in chat).
// Una richiesta finita in errore si vede qui (e conta nel numerino del menu per 3 giorni).
const TIPI = { post_canale: 'Crea i post di questa settimana', aiuto_post: "Bozza dell'IA (Calendario)", frasi: 'Frasi del giorno', annunci_pubblicita: 'Annunci di una campagna', su_richiesta: 'Chiesto in chat' }
const STATI = { in_coda: ['In coda', 'bg-gray-100 text-gray-700'], in_corso: ['In corso', 'bg-sky-50 text-sky-700'], fatta: ['Fatto', 'bg-emerald-50 text-emerald-700'], fatto: ['Fatto', 'bg-emerald-50 text-emerald-700'], errore: ['Non riuscito', 'bg-red-50 text-red-700'], saltato: ['Saltato', 'bg-gray-100 text-gray-500'] }
const Stato = ({ s }) => { const [l, c] = STATI[s] || [s, 'bg-gray-100 text-gray-600']; return <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${c}`}>{l}</span> }

export default function LavoriIA() {
  const { data: d = { richieste: [], lavori: [] } } = useQuery({
    queryKey: ['mkt-lavori-ia'], refetchInterval: 15000,
    queryFn: async () => {
      const [r, l] = await Promise.all([
        supabase.from('mkt_richieste_ia').select('id, tipo, canale, pubblico, stato, esito, dati, created_at, fatta_il').order('created_at', { ascending: false }).limit(60),
        supabase.from('mkt_ia_lavori').select('id, tipo, stato, passo, passi, esito, ultimi_errori, manuale, creato_il, aggiornato_il').neq('tipo', 'chat').order('creato_il', { ascending: false }).limit(30),
      ])
      return { richieste: r.data || [], lavori: l.data || [] }
    },
  })
  return (
    <div className="space-y-4">
      <PageHeader title="Lavori del team" subtitle="Riunioni, «Esegui ora» e tutto quello che hai chiesto all'IA dal pannello o in chat, con com'è andata." />
      <div className="card p-4">
        <p className="text-sm font-semibold text-gray-900">Richieste</p>
        {!d.richieste.length && <p className="mt-1 text-sm text-gray-500">Nessuna richiesta.</p>}
        <div className="mt-2 divide-y divide-gray-100">
          {d.richieste.map(r => (
            <div key={r.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <Stato s={r.stato} />
              <span className="font-medium text-gray-900">{TIPI[r.tipo] || r.tipo}</span>
              {r.canale && <span className="text-gray-500">· {r.canale}</span>}
              {r.dati?.idea && <span className="truncate text-gray-500">· «{String(r.dati.idea).slice(0, 80)}»</span>}
              <span className="ml-auto text-xs text-gray-400">{formatQuando(r.fatta_il || r.created_at)}</span>
              {r.esito && <p className={`w-full text-xs ${r.stato === 'errore' ? 'text-red-600' : 'text-gray-500'}`}>{r.esito}</p>}
            </div>
          ))}
        </div>
      </div>
      <div className="card p-4">
        <p className="text-sm font-semibold text-gray-900">Riunioni e lavori degli specialisti</p>
        {!d.lavori.length && <p className="mt-1 text-sm text-gray-500">Nessun lavoro ancora.</p>}
        <div className="mt-2 divide-y divide-gray-100">
          {d.lavori.map(l => (
            <div key={l.id} className="py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Stato s={l.stato} />
                <span className="font-medium text-gray-900">{l.tipo === 'settimana' ? (!l.passi?.length || l.passi.length > 4 ? 'Riunione della settimana' : `Esegui ora · ${nomePasso(l.passi[0])}`) : TIPI[l.passi?.[0]] || 'Richiesta'}{l.manuale ? ' (chiesto a mano)' : ''}</span>
                {['in_coda', 'in_corso'].includes(l.stato) && <span className="text-gray-500">· passo {l.passo + 1} di {Math.max(l.passi?.length || 0, 1)}{l.passi?.[l.passo] ? ` (${nomePasso(l.passi[l.passo])})` : ''}</span>}
                <span className="ml-auto text-xs text-gray-400">{formatQuando(l.aggiornato_il)}</span>
              </div>
              {l.esito && <p className="mt-0.5 text-xs text-gray-500">{l.esito}</p>}
              {l.ultimi_errori?.length > 0 && <p className="mt-0.5 text-xs text-red-600">Ultimo errore: {l.ultimi_errori[0]}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
