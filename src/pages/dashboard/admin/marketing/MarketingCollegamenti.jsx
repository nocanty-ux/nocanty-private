import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Send, Link2, Search, Zap, Hand, AlertTriangle, Unlink } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { LINGUE_GRUPPI, COLLEGAMENTI } from '@/lib/gruppi'
import { lp, useLingueAttive, etichettaLunga } from '@/lib/lingue'

/** Impostazioni marketing → Gruppi Telegram e altri: collegare gruppi e canali al bot, e lo stato delle altre piattaforme. */
export default function MarketingCollegamenti() {
  const qc = useQueryClient()
  const { data: gruppi = [] } = useQuery({
    queryKey: ['mkt-gruppi'],
    queryFn: async () => { const { data, error } = await supabase.from('mkt_gruppi_community').select('*').order('created_at', { ascending: false }); if (error) throw error; return data || [] },
  })
  const aggiorna = () => { ['mkt-gruppi', 'admin-contatori'].forEach(k => qc.invalidateQueries({ queryKey: [k] })) }
  return (
    <div className="space-y-6">
      <PageHeader title="Gruppi Telegram e altri" subtitle="Collega i gruppi e i canali dove i post possono uscire da soli. I risultati li vedi in Marketing → Gruppi e community → Collegati." />
      <Collegamenti gruppi={gruppi} aggiorna={aggiorna} />
    </div>
  )
}

/** Collegamenti: Telegram (automatico, con il bot) e le altre piattaforme (a mano). */
function Collegamenti({ gruppi, aggiorna }) { // eslint-disable-line react/prop-types
  const [trovati, setTrovati] = useState(null)
  const [lingue, setLingue] = useState({})
  const lingueAttive = useLingueAttive()
  const { data: bot, isLoading } = useQuery({
    queryKey: ['telegram-bot'],
    queryFn: async () => { const { data, error } = await supabase.functions.invoke('mkt-telegram', { body: { azione: 'stato' } }); if (error) throw error; return data },
  })
  const chiama = async body => { const { data, error } = await supabase.functions.invoke('mkt-telegram', { body }); if (error || data?.errore) throw new Error(data?.errore || error.message); return data }
  const cerca = useMutation({ mutationFn: () => chiama({ azione: 'cerca' }), onSuccess: d => setTrovati(d.chat || []), onError: e => toast.error(e.message) })
  const prova = useMutation({ mutationFn: id => chiama({ azione: 'prova', gruppo_id: id }), onSuccess: () => { toast.success('Messaggio di prova inviato'); aggiorna() }, onError: e => toast.error(e.message) })
  const collega = useMutation({
    mutationFn: async c => {
      const dati = { piattaforma: 'telegram', nome: c.titolo, link: c.username ? `https://t.me/${c.username}` : 'https://t.me/', lingua: lingue[c.id] || lp(), stato: 'nostro',
        privacy: c.username ? 'pubblico' : 'privato', collegato: true, telegram_chat_id: c.id, telegram_tipo: c.tipo, aggiornato_il: new Date().toISOString() }
      const esistente = gruppi.find(g => g.telegram_chat_id === c.id)
      const { error } = esistente ? await supabase.from('mkt_gruppi_community').update({ ...dati, nome: esistente.nome, collegato: true }).eq('id', esistente.id) : await supabase.from('mkt_gruppi_community').insert(dati)
      if (error) throw error
    },
    onSuccess: () => { toast.success('Collegato: da ora i post escono da soli'); aggiorna() }, onError: e => toast.error(e.message),
  })
  const imposta = useMutation({
    mutationFn: async ({ id, ...v }) => { const { error } = await supabase.from('mkt_gruppi_community').update({ ...v, aggiornato_il: new Date().toISOString() }).eq('id', id); if (error) throw error },
    onSuccess: aggiorna, onError: e => toast.error(e.message),
  })
  const miei = gruppi.filter(g => g.piattaforma === 'telegram' && g.telegram_chat_id)

  return (
    <div className="space-y-4">
      <div className="card p-5 space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 text-sky-600"><Send className="w-5 h-5" /></span>
          <div className="flex-1"><p className="font-semibold text-gray-900">Telegram · automatico</p><p className="text-sm text-gray-500">Gruppi e canali. Il bot pubblica da solo i post approvati, le newsletter, i nuovi articoli e una guida gratuita a settimana, nella lingua di ogni gruppo.</p></div>
          {bot?.configurato && <span className="badge badge-green">Bot @{bot.bot}</span>}
        </div>

        {isLoading ? <p className="text-sm text-gray-400">Controllo il bot…</p> : !bot?.configurato ? (
          <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 space-y-1.5">
            <p className="font-semibold">Prima volta: crea il bot (5 minuti, una volta sola)</p>
            <p>1. Su Telegram apri <b>@BotFather</b> e scrivi <code>/newbot</code>. Nome: <b>Nocanty</b>. Nome utente: per esempio <b>NocantyBot</b>.</p>
            <p>2. BotFather ti dà un codice lungo (token). Copialo.</p>
            <p>3. Su Supabase: Edge Functions → Secrets → aggiungi <b>TELEGRAM_BOT_TOKEN</b> con quel codice.</p>
            <p>4. Torna qui e ricarica la pagina.</p>
          </div>
        ) : (
          <>
            <div className="rounded-xl bg-gray-50 p-4 text-sm text-gray-700 space-y-1.5">
              <p className="font-semibold text-gray-900">Collegare un gruppo o un canale</p>
              <p>1. Nel gruppo o canale Telegram aggiungi <b>@{bot.bot}</b> come <b>amministratore</b>, con il permesso di pubblicare messaggi.</p>
              <p>2. Entro 24 ore premi <b>Cerca</b>: compare qui sotto. Scegli la lingua e premi <b>Collega</b>.</p>
            </div>
            <button onClick={() => cerca.mutate()} disabled={cerca.isPending} className="btn-primary text-sm inline-flex items-center gap-1.5"><Search className="w-4 h-4" />{cerca.isPending ? 'Cerco…' : 'Cerca gruppi e canali'}</button>
            {trovati && trovati.length === 0 && <p className="text-sm text-gray-500">Nessun gruppo trovato. Controlla che il bot sia amministratore, poi scrivi un messaggio nel gruppo e riprova.</p>}
            {trovati?.map(c => {
              const gia = miei.find(g => g.telegram_chat_id === c.id && g.collegato)
              return (
                <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 p-3">
                  <div className="flex-1 min-w-[200px]"><p className="font-medium text-gray-900">{c.titolo}</p><p className="text-xs text-gray-500">{c.tipo}{c.username ? ` · t.me/${c.username}` : ' · privato'}{c.admin === false ? ' · il bot non è amministratore' : ''}</p></div>
                  {gia ? <span className="badge badge-green">Già collegato</span> : <>
                    <select className="input !w-auto !py-1.5 text-sm" value={lingue[c.id] || lp()} onChange={e => setLingue({ ...lingue, [c.id]: e.target.value })}>{lingueAttive.map(k => <option key={k} value={k}>{etichettaLunga(k)}</option>)}</select>
                    <button onClick={() => collega.mutate(c)} className="btn-primary text-sm inline-flex items-center gap-1.5"><Link2 className="w-4 h-4" />Collega</button>
                  </>}
                </div>
              )
            })}
          </>
        )}

        {miei.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-gray-900">Gruppi e canali collegati</p>
            {miei.map(g => (
              <div key={g.id} className="rounded-xl border border-gray-200 p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="flex-1 font-medium text-gray-900">{g.nome} <span className="text-xs font-normal text-gray-500">· {g.telegram_tipo} · {LINGUE_GRUPPI[g.lingua] || g.lingua}</span></p>
                  {g.collegato ? <span className="badge badge-blue inline-flex items-center gap-1"><Zap className="w-3 h-3" />Automatico</span> : <span className="badge badge-gray">Scollegato</span>}
                  <button onClick={() => prova.mutate(g.id)} className="btn-secondary text-xs px-3 py-1.5">Messaggio di prova</button>
                  <button onClick={() => imposta.mutate({ id: g.id, collegato: !g.collegato })} className="text-xs text-gray-500 hover:text-red-600 inline-flex items-center gap-1"><Unlink className="w-3.5 h-3.5" />{g.collegato ? 'Scollega' : 'Ricollega'}</button>
                </div>
                <div className="flex flex-wrap gap-4 text-sm text-gray-700">
                  {[['auto_newsletter', 'Newsletter'], ['auto_articoli', 'Nuovi articoli'], ['auto_guide', 'Una guida gratuita a settimana']].map(([k, l]) => (
                    <label key={k} className="inline-flex items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={!!g[k]} onChange={e => imposta.mutate({ id: g.id, [k]: e.target.checked })} />{l}</label>
                  ))}
                  <span className="text-gray-400">· i post dell'IA o tuoi, dopo la tua approvazione</span>
                </div>
                {g.ultimo_errore && <p className="text-xs text-red-600 inline-flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />{g.ultimo_errore}</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card p-5">
        <p className="font-semibold text-gray-900 mb-3">Le altre piattaforme</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {COLLEGAMENTI.filter(c => !c.auto).map(c => (
            <div key={c.id} className="flex gap-3 rounded-xl border border-gray-100 p-3">
              <Hand className="w-5 h-5 shrink-0 text-gray-400" />
              <div><p className="text-sm font-medium text-gray-900">{c.nome} <span className="ml-1 badge badge-gray">a mano</span></p><p className="text-xs text-gray-500">{c.nota}</p></div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-gray-400">Quando una di queste piattaforme permetterà di pubblicare in automatico, aggiungeremo qui il pulsante «Collega».</p>
      </div>
    </div>
  )
}
