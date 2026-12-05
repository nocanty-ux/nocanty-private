import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Smartphone, MessageCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'

// Il proprio canale per parlare con il direttore (2.0.0): solo pannello, Telegram o WhatsApp.
// Il pannello c'è sempre; sul canale scelto arrivano le risposte del direttore, il riepilogo della riunione e le decisioni con Sì / No.
async function leggi(id) {
  const [s, w] = await Promise.all([
    supabase.from('mkt_staff').select('canale, whatsapp, telegram_chat_id, whatsapp_codice, whatsapp_verificato_il').eq('utente_id', id).maybeSingle(),
    supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'whatsapp_attivo').maybeSingle(),
  ])
  return { ...(s.data || {}), whatsappAttivo: w.data?.valore === 'si' }
}

// Chiama una funzione e, se risponde con un errore, ne mostra il motivo (non un messaggio generico)
async function invoca(funzione, body) {
  const { data, error } = await supabase.functions.invoke(funzione, { body })
  if (error) {
    const dettaglio = await error.context?.json?.().catch(() => null)
    throw new Error(dettaglio?.errore || error.message)
  }
  if (data?.errore) throw new Error(data.errore)
  return data
}

export default function MioCanale({ compatto = false }) {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const { data: io } = useQuery({ queryKey: ['mkt-mio-canale', profile?.id], queryFn: () => leggi(profile.id), enabled: !!profile?.id })
  const [numero, setNumero] = useState('')
  const [linkTg, setLinkTg] = useState('')
  const salva = useMutation({
    mutationFn: async canale => {
      const { error } = await supabase.rpc('mkt_mio_canale', { p_canale: canale, p_whatsapp: canale === 'whatsapp' ? (numero || io?.whatsapp || '') : null })
      if (error) throw error
      return canale
    },
    onSuccess: c => { toast.success(c === 'pannello' ? 'Il direttore ti risponde solo nel pannello' : `Da ora il direttore ti scrive anche su ${c === 'telegram' ? 'Telegram' : 'WhatsApp'}`); qc.invalidateQueries({ queryKey: ['mkt-mio-canale'] }) },
    onError: e => toast.error(e.message),
  })
  const collegaTelegram = useMutation({
    mutationFn: async () => {
      const data = await invoca('mkt-telegram', { azione: 'mio_telegram', fase: 'inizia' })
      // il link si apre con un clic (i browser bloccano le finestre aperte dopo un'attesa)
      setLinkTg(data.link)
      // il collegamento lo registra il bot quando premi Avvia: si controlla per un minuto
      for (let i = 0; i < 20; i++) {
        await new Promise(r => setTimeout(r, 3000))
        const { data: v } = await supabase.functions.invoke('mkt-telegram', { body: { azione: 'mio_telegram', fase: 'verifica' } })
        if (v?.collegato) return true
      }
      throw new Error('Non ho visto il collegamento: in Telegram premi «Avvia», poi riprova')
    },
    onSuccess: () => { setLinkTg(''); toast.success('Telegram collegato'); salva.mutate('telegram') },
    onError: e => { setLinkTg(''); toast.error(e.message) },
  })
  const provaWa = useMutation({
    mutationFn: () => invoca('mkt-whatsapp', { azione: 'prova' }),
    onSuccess: () => toast.success('Messaggio di prova mandato'), onError: e => toast.error(e.message),
  })
  if (!io) return null
  const SCELTE = [['pannello', 'Solo pannello'], ['telegram', 'Telegram'], ...(io.whatsappAttivo ? [['whatsapp', 'WhatsApp']] : [])]
  return (
    <div className={compatto ? '' : 'card p-5'}>
      <p className="flex items-center gap-2 text-sm font-semibold text-gray-900"><Smartphone className="h-4 w-4" />Parla con il direttore anche dal telefono</p>
      <p className="mb-3 text-xs text-gray-500">Il pannello c'è sempre. Sul canale scelto ti arrivano le risposte, il riepilogo della riunione e le decisioni con Sì / No, e puoi scrivergli ordini.</p>
      <div className="inline-flex rounded-lg bg-gray-100 p-0.5">
        {SCELTE.map(([k, l]) => (
          <button key={k} type="button" disabled={salva.isPending || collegaTelegram.isPending}
            onClick={() => (k === 'telegram' && !io.telegram_chat_id ? collegaTelegram.mutate() : k === 'whatsapp' && !io.whatsapp && !numero ? toast.error('Scrivi prima il tuo numero WhatsApp') : salva.mutate(k))}
            className={`rounded-md px-3 py-1 text-sm ${io.canale === k ? 'bg-white font-medium shadow-sm' : 'text-gray-500'}`}>{l}</button>
        ))}
      </div>
      {collegaTelegram.isPending && (
        <p className="mt-2 text-xs text-gray-500">
          {linkTg ? <><a href={linkTg} target="_blank" rel="noopener noreferrer" className="font-medium text-bordeaux-700 underline">Apri il bot su Telegram</a> e premi «Avvia»: aspetto il collegamento…</> : 'Preparo il collegamento…'}
        </p>
      )}
      {io.whatsappAttivo && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input className="input !w-56 text-sm" value={numero || io.whatsapp || ''} onChange={e => setNumero(e.target.value)} placeholder="Numero WhatsApp, es. 41791234567" />
          {io.canale === 'whatsapp' && <button type="button" onClick={() => salva.mutate('whatsapp')} className="btn-secondary text-xs">Salva il numero</button>}
          {io.whatsapp && io.whatsapp_verificato_il && <button type="button" onClick={() => provaWa.mutate()} disabled={provaWa.isPending} className="btn-ghost text-xs inline-flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" />Manda una prova</button>}
        </div>
      )}
      {io.whatsappAttivo && io.whatsapp && !io.whatsapp_verificato_il && io.whatsapp_codice && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Per attivare il numero manda <b className="font-mono">{io.whatsapp_codice}</b> dal tuo WhatsApp al numero WhatsApp aziendale. Finché non arriva, il direttore non ti scrive lì.
        </p>
      )}
      {io.whatsapp_verificato_il && io.canale === 'whatsapp' && <p className="mt-2 text-xs text-green-700">WhatsApp verificato ✓</p>}
    </div>
  )
}

// Per chi ha il permesso Impostazioni: i canali del direttore (bot Telegram e WhatsApp Business)
export function CanaliDirettore() {
  const qc = useQueryClient()
  const { data: tg } = useQuery({ queryKey: ['mkt-tg-stato'], queryFn: async () => (await supabase.functions.invoke('mkt-telegram', { body: { azione: 'stato' } })).data || {} })
  const { data: wa } = useQuery({ queryKey: ['mkt-wa-stato'], queryFn: async () => (await supabase.functions.invoke('mkt-whatsapp', { body: { azione: 'stato' } })).data || {} })
  const { data: attivo } = useQuery({ queryKey: ['mkt-wa-attivo'], queryFn: async () => (await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'whatsapp_attivo').maybeSingle()).data?.valore === 'si' })
  const cambia = useMutation({
    mutationFn: async si => { const { error } = await supabase.from('mkt_impostazioni').upsert({ chiave: 'whatsapp_attivo', valore: si ? 'si' : 'no', aggiornato_il: new Date().toISOString() }); if (error) throw error },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['mkt-wa-attivo'] }); qc.invalidateQueries({ queryKey: ['mkt-mio-canale'] }) }, onError: e => toast.error(e.message),
  })
  return (
    <div className="card space-y-3 p-5">
      <p className="text-sm font-semibold text-gray-900">Canali del direttore</p>
      <p className="text-sm text-gray-700"><strong>Telegram:</strong> {tg?.configurato ? `bot @${tg.bot} pronto: ognuno lo collega dal menu personale o qui sopra.` : 'bot non configurato (segreto TELEGRAM_BOT_TOKEN in Supabase).'}</p>
      <div className="text-sm text-gray-700">
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={!!attivo} onChange={e => cambia.mutate(e.target.checked)} /><strong>WhatsApp</strong> (WhatsApp Business di Meta)</label>
        {attivo && (wa?.configurato
          ? <p className="mt-1 text-xs text-gray-500">Collegato. Messaggio modello per scrivere dopo 24 ore: «{wa.modello}».</p>
          : <div className="mt-2 space-y-1 text-xs text-gray-600">
              <p>Da fare una volta in Meta (app WhatsApp Business): imposta i segreti WHATSAPP_TOKEN, WHATSAPP_PHONE_ID e WHATSAPP_APP_SECRET in Supabase, poi nel webhook di Meta inserisci:</p>
              {wa?.webhook && <p>Indirizzo: <code className="break-all">{wa.webhook}</code></p>}
              {wa?.token_verifica && <p>Token di verifica: <code>{wa.token_verifica}</code></p>}
              <p>Crea e fai approvare a Meta il messaggio modello «{wa?.modello || 'steadypost_avviso'}» con un parametro: serve per scrivere a chi non ha scritto nelle ultime 24 ore.</p>
            </div>)}
      </div>
    </div>
  )
}
