import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { KeyRound, Send, Copy } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { formatQuando } from '@/lib/marketing'

// Impostazioni → Collegamento CRM (2.0.0): il CRM del cliente riceve i risultati del marketing senza toccare il suo software.
// 1. API: il CRM chiede contatti, risultati e campagne con una chiave (si vede una volta sola).
// 2. Invii automatici: SteadyPost manda al CRM ogni contatto nuovo o cambiato, firmato con un segreto (si vede una volta sola).
const API = 'https://bpnpqopqmlrjewwunonw.supabase.co/functions/v1/mkt-crm'

function Copia({ testo }) {
  return <button type="button" onClick={() => { navigator.clipboard?.writeText(testo); toast.success('Copiato') }} className="btn-ghost p-1.5" aria-label="Copia"><Copy className="h-4 w-4" /></button>
}

export default function MarketingCrm() {
  const qc = useQueryClient()
  const { data: s = {} } = useQuery({ queryKey: ['mkt-crm'], queryFn: async () => (await supabase.rpc('mkt_crm_stato')).data || {}, refetchInterval: 30000 })
  const { data: invii = [] } = useQuery({ queryKey: ['mkt-crm-invii'], queryFn: async () => (await supabase.from('mkt_crm_invii').select('*').order('creato_il', { ascending: false }).limit(20)).data || [], refetchInterval: 30000 })
  const [mostra, setMostra] = useState(null)
  const [url, setUrl] = useState('')
  useEffect(() => { if (s.webhook_url) setUrl(s.webhook_url) }, [s.webhook_url])
  const ricarica = () => { qc.invalidateQueries({ queryKey: ['mkt-crm'] }); qc.invalidateQueries({ queryKey: ['mkt-crm-invii'] }) }
  const chiave = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.rpc('mkt_crm_nuova_chiave'); if (error) throw error; return data },
    onSuccess: k => { setMostra({ titolo: 'La chiave dell\'API', valore: k }); ricarica() }, onError: e => toast.error(e.message),
  })
  const imposta = useMutation({
    mutationFn: async attivo => { const { data, error } = await supabase.rpc('mkt_crm_imposta', { p_url: url, p_attivo: attivo }); if (error) throw error; return data },
    onSuccess: seg => { if (seg) setMostra({ titolo: 'Il segreto per verificare la firma degli invii', valore: seg }); toast.success('Salvato'); ricarica() }, onError: e => toast.error(e.message),
  })
  const segreto = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.rpc('mkt_crm_nuovo_segreto'); if (error) throw error; return data },
    onSuccess: v => { setMostra({ titolo: 'Il nuovo segreto per la firma', valore: v }); ricarica() }, onError: e => toast.error(e.message),
  })
  const prova = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('mkt_crm_prova'); if (error) throw error },
    onSuccess: () => { toast.success('Invio di prova in coda: lo vedi qui sotto tra pochi secondi'); setTimeout(ricarica, 4000) }, onError: e => toast.error(e.message),
  })

  return (
    <div className="space-y-5">
      <PageHeader title="Collegamento CRM" subtitle="Il tuo CRM riceve i risultati del marketing: tutti i contatti con provenienza e consenso, e i numeri. Il tuo software non cambia." />
      {mostra && (
        <div className="card border-amber-300 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-900">{mostra.titolo}: copiala adesso, non si vedrà più</p>
          <div className="mt-2 flex items-center gap-2"><code className="flex-1 break-all rounded bg-white px-2 py-1.5 text-xs">{mostra.valore}</code><Copia testo={mostra.valore} /></div>
          <button type="button" onClick={() => setMostra(null)} className="btn-secondary mt-3 text-xs">L'ho copiata</button>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card space-y-3 p-5">
          <p className="flex items-center gap-2 font-semibold text-gray-900"><KeyRound className="h-4 w-4" />1. Il CRM chiede i dati (API)</p>
          <p className="text-sm text-gray-600">Il CRM chiama questo indirizzo con l'intestazione <code className="text-xs">Authorization: Bearer &lt;chiave&gt;</code>.</p>
          <div className="flex items-center gap-2"><code className="flex-1 break-all rounded bg-gray-50 px-2 py-1.5 text-xs">{API}</code><Copia testo={API} /></div>
          <ul className="space-y-1 text-xs text-gray-600">
            <li><code>?cosa=contatti&amp;dal=2026-01-01</code>: contatti con provenienza, consenso, liste e guide (a pagine di 500 con <code>dopo</code>)</li>
            <li><code>?cosa=risultati&amp;settimane=12</code>: visite, iscrizioni, richieste, vendite settimana per settimana</li>
            <li><code>?cosa=campagne</code>: campagne a pagamento con spesa e risultati</li>
          </ul>
          <p className="text-sm text-gray-700">{s.chiave ? `Chiave attiva, creata ${formatQuando(s.chiave_creata_il)}.` : 'Nessuna chiave ancora.'}</p>
          <button type="button" onClick={() => { if (!s.chiave || confirm('La chiave di adesso smetterà di funzionare. Continuare?')) chiave.mutate() }} disabled={chiave.isPending} className="btn-secondary text-sm">{s.chiave ? 'Crea una chiave nuova' : 'Crea la chiave'}</button>
        </div>
        <div className="card space-y-3 p-5">
          <p className="flex items-center gap-2 font-semibold text-gray-900"><Send className="h-4 w-4" />2. SteadyPost manda ogni contatto nuovo</p>
          <p className="text-sm text-gray-600">A ogni iscrizione, guida richiesta o contatto cambiato, SteadyPost manda subito i dati all'indirizzo del CRM (va bene anche Zapier, Make o HubSpot). Ogni invio è firmato: <code className="text-xs">X-SteadyPost-Firma: sha256=…</code>.</p>
          <input className="input text-sm" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://il-tuo-crm.it/webhook" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => imposta.mutate(true)} disabled={imposta.isPending} className="btn-primary text-sm">{s.attivo ? 'Salva' : 'Attiva gli invii'}</button>
            {s.attivo && <button type="button" onClick={() => imposta.mutate(false)} disabled={imposta.isPending} className="btn-secondary text-sm">Spegni</button>}
            {s.attivo && <button type="button" onClick={() => prova.mutate()} disabled={prova.isPending} className="btn-ghost text-sm">Manda una prova</button>}
            {s.webhook_url && <button type="button" onClick={() => { if (confirm('Il CRM dovrà usare il segreto nuovo. Continuare?')) segreto.mutate() }} className="btn-ghost text-sm">Nuovo segreto</button>}
          </div>
          <p className="text-xs text-gray-500">{s.attivo ? `Attivo · ultimi 7 giorni: ${s.inviati_7g || 0} inviati, ${s.errori_7g || 0} non riusciti · in coda ${s.in_coda || 0}` : 'Spento.'}</p>
        </div>
      </div>
      <div className="card p-4">
        <p className="text-sm font-semibold text-gray-900">Ultimi invii</p>
        {!invii.length && <p className="mt-1 text-sm text-gray-500">Nessun invio.</p>}
        <div className="mt-2 divide-y divide-gray-100">
          {invii.map(x => (
            <div key={x.id} className="flex flex-wrap items-center gap-2 py-1.5 text-sm">
              <span className={`rounded px-1.5 py-0.5 text-[11px] ${x.stato === 'inviato' ? 'bg-emerald-50 text-emerald-700' : x.stato === 'errore' ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'}`}>{x.stato === 'inviato' ? 'Inviato' : x.stato === 'errore' ? 'Non riuscito' : 'In coda'}</span>
              <span className="text-gray-800">{x.tipo === 'prova' ? 'Prova' : x.tipo === 'guida' ? 'Guida richiesta' : 'Contatto'}</span>
              <span className="text-xs text-gray-400">{formatQuando(x.inviato_il || x.creato_il)}{x.tentativi > 1 ? ` · ${x.tentativi} tentativi` : ''}</span>
              {x.stato !== 'inviato' && x.risposta && <span className="text-xs text-red-600">{x.risposta}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
