import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Send, Check, X, HelpCircle, MessageCircle, Users, Binoculars, Smartphone } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { formatQuando } from '@/lib/marketing'
import MioCanale from '@/components/admin/MioCanale'
import { useAuth } from '@/context/AuthContext'

// Direttore IA → Chat (2.0.0): parli con il direttore marketing e vedi, parola per parola, quello che si dice il team.
// A sinistra le conversazioni: la riunione di ogni settimana, «Tu e il direttore», quelle arrivate da Telegram e WhatsApp,
// i lavori degli specialisti e i rapporti sui concorrenti. Le decisioni del direttore che toccano soldi o regole hanno i pulsanti Sì / No.

const CHI = {
  direttore: { sigla: 'DM', colore: '#4f46e5' }, data: { nome: 'Data Analyst', sigla: 'DA', colore: '#0891b2' },
  concorrenti: { nome: 'Competitor Analyst', sigla: 'CA', colore: '#7c3aed' }, social: { nome: 'Social Manager', sigla: 'SM', colore: '#db2777' },
  seo: { nome: 'SEO Specialist', sigla: 'SE', colore: '#16a34a' }, email: { nome: 'Email Manager', sigla: 'EM', colore: '#ea580c' },
  annunci: { nome: 'Advertising Manager', sigla: 'AM', colore: '#ca8a04' }, brand: { nome: 'Brand Controller', sigla: 'BC', colore: '#475569' },
  grafica: { nome: 'Graphic Designer', sigla: 'GD', colore: '#9ca3af' }, video: { nome: 'Video Creator', sigla: 'VC', colore: '#9ca3af' },
  sistema: { nome: 'SteadyPost', sigla: 'SP', colore: '#6b7280' }, utente: { sigla: 'TU', colore: '#111827' },
}
const A = { direttore: 'Direttore', cliente: 'te', team: 'tutto il team', data: 'Data Analyst', concorrenti: 'Competitor Analyst', social: 'Social Manager', seo: 'SEO Specialist', email: 'Email Manager', annunci: 'Advertising Manager', brand: 'Brand Controller', gruppi: 'Social Manager' }
const ICONA_CONV = { riunione: Users, diretta: MessageCircle, telegram: Smartphone, whatsapp: Smartphone, concorrenti: Binoculars, revisione: Users }

async function leggiBase() {
  const [c, st, imp, az] = await Promise.all([
    supabase.from('mkt_conversazioni').select('id, tipo, titolo, aggiornata_il, utente_id').order('aggiornata_il', { ascending: false }).limit(60),
    supabase.from('mkt_staff').select('utente_id, nome, email'),
    supabase.from('mkt_impostazioni').select('chiave, valore').in('chiave', ['direttore_nome', 'ia_modo']),
    supabase.from('mkt_azioni').select('id, conversazione_id, descrizione, tipo, creata_il').eq('stato', 'proposta').eq('richiede_ok', true).order('creata_il', { ascending: false }).limit(20),
  ])
  const v = Object.fromEntries((imp.data || []).map(r => [r.chiave, r.valore]))
  const nome = String(v.direttore_nome || '').trim()
  // le conversazioni personali dei colleghi portano il loro nome
  const nomi = Object.fromEntries((st.data || []).map(x => [x.utente_id, x.nome || x.email]))
  const conversazioni = (c.data || []).map(x => ({ ...x, personale: ['diretta', 'telegram', 'whatsapp'].includes(x.tipo), chi: nomi[x.utente_id] || '' }))
  return { conversazioni, direttore: nome && !nome.startsWith('{{') ? nome : 'Direttore', abbonamento: v.ia_modo === 'abbonamento', inAttesa: az.data || [] }
}
async function leggiConversazione(id) {
  const [m, a, l] = await Promise.all([
    supabase.from('mkt_messaggi').select('id, autore, destinatari, testo, canale, creato_il').eq('conversazione_id', id).order('creato_il').limit(400),
    supabase.from('mkt_azioni').select('id, messaggio_id, descrizione, stato, esito, richiede_ok').eq('conversazione_id', id),
    supabase.from('mkt_ia_lavori').select('id, tipo, stato, passo, passi').eq('conversazione_id', id).in('stato', ['in_coda', 'in_corso']).limit(1),
  ])
  return { messaggi: m.data || [], azioni: a.data || [], lavoro: l.data?.[0] || null }
}

function Avatar({ autore }) {
  const c = CHI[autore] || CHI.sistema
  return <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: c.colore }}>{c.sigla}</span>
}

export default function DirettoreChat() {
  const qc = useQueryClient()
  const { profile } = useAuth()
  const [scelta, setScelta] = useState(null)
  const [testo, setTesto] = useState('')
  const fondo = useRef(null)
  const { data: base = { conversazioni: [], direttore: 'Direttore', abbonamento: false, inAttesa: [] } } = useQuery({ queryKey: ['mkt-chat-base'], queryFn: leggiBase, refetchInterval: 15000 })
  const mia = c => !c.personale || c.utente_id === profile?.id
  // all'apertura: la propria «Tu e il direttore», altrimenti la conversazione più recente che non è di un collega
  const attiva = scelta || base.conversazioni.find(c => c.tipo === 'diretta' && c.utente_id === profile?.id)?.id || base.conversazioni.find(mia)?.id || null
  const conv = base.conversazioni.find(c => c.id === attiva)
  const { data: dati = { messaggi: [], azioni: [], lavoro: null } } = useQuery({
    queryKey: ['mkt-chat', attiva], queryFn: () => leggiConversazione(attiva), enabled: !!attiva,
    refetchInterval: q => (q.state.data?.lavoro ? 3000 : 15000),
  })
  useEffect(() => { fondo.current?.scrollIntoView({ block: 'end' }) }, [dati.messaggi.length, attiva])
  const nomeDi = autore => (autore === 'direttore' ? base.direttore : autore === 'utente' ? 'Tu' : CHI[autore]?.nome || autore)
  const azioniDi = useMemo(() => {
    const per = {}
    for (const a of dati.azioni) (per[a.messaggio_id] ||= []).push(a)
    return per
  }, [dati.azioni])

  const invia = useMutation({
    mutationFn: async () => {
      // si scrive nella conversazione aperta (anche in una riunione o in quella di Telegram); altrimenti in «Tu e il direttore»
      // nella conversazione personale di un collega non si scrive: va nella propria
      const { data, error } = await supabase.rpc('mkt_chat_scrivi', { p_testo: testo, p_conversazione: conv && mia(conv) ? attiva : null })
      if (error) throw error
      return data
    },
    onSuccess: id => { setTesto(''); setScelta(id); qc.invalidateQueries({ queryKey: ['mkt-chat'] }); qc.invalidateQueries({ queryKey: ['mkt-chat-base'] }) },
    onError: e => toast.error(e.message),
  })
  const decidi = useMutation({
    mutationFn: async ({ id, si }) => {
      const { data, error } = await supabase.rpc('mkt_azione_decidi', { p_id: id, p_si: si })
      if (error) throw error
      return data
    },
    onSuccess: d => { toast.success(d === 'eseguita' ? 'Fatto' : d === 'rifiutata' ? 'Va bene, non si fa' : d === 'errore' ? 'Non si è potuto fare: guarda la chat' : 'Già deciso'); qc.invalidateQueries({ queryKey: ['mkt-chat'] }); qc.invalidateQueries({ queryKey: ['mkt-chat-base'] }); qc.invalidateQueries({ queryKey: ['admin-contatori'] })
      // un Sì può cambiare regole, limiti, obiettivi o Automatico/Manuale: si rileggono subito anche lì
      for (const k of ['mkt-ia', 'steadypost-automatico', 'mkt-limiti', 'mkt-obiettivi']) qc.invalidateQueries({ queryKey: [k] }) },
    onError: e => toast.error(e.message),
  })
  const scrive = dati.lavoro?.tipo === 'chat'
  const lavora = dati.lavoro && dati.lavoro.tipo !== 'chat'

  return (
    <div className="space-y-4">
      <PageHeader title={`Direttore IA · ${base.direttore}`} subtitle="Parli con il tuo direttore marketing: lui coordina gli specialisti. Qui vedi anche quello che si dicono, parola per parola." />
      <div className="grid gap-4 lg:grid-cols-[260px_1fr_280px]">
        {/* Conversazioni */}
        <div className="card max-h-[70vh] overflow-y-auto p-2">
          {!base.conversazioni.length && <p className="p-3 text-sm text-gray-500">Nessuna conversazione ancora. Scrivi al direttore qui accanto, o aspetta la prima riunione della settimana.</p>}
          {base.conversazioni.map(c => {
            const I = ICONA_CONV[c.tipo] || MessageCircle
            const daDecidere = base.inAttesa.filter(a => a.conversazione_id === c.id).length
            return (
              <button key={c.id} type="button" onClick={() => setScelta(c.id)} className={`flex w-full items-start gap-2 rounded-lg p-2.5 text-left ${c.id === attiva ? 'bg-bordeaux-50' : 'hover:bg-gray-50'}`}>
                <I className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-gray-900">{c.tipo === 'diretta' && !mia(c) ? `Con il direttore · ${c.chi || 'un collega'}` : c.titolo}</span>
                  <span className="block text-xs text-gray-500">{formatQuando(c.aggiornata_il)}{daDecidere > 0 && <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-[10px] text-white">{daDecidere} da decidere</span>}</span>
                </span>
              </button>
            )
          })}
        </div>

        {/* Messaggi */}
        <div className="card flex min-h-[60vh] flex-col">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <p className="font-semibold text-gray-900">{conv?.titolo || 'Tu e il direttore'}</p>
            <p className="text-xs text-gray-400">i messaggi sono quelli veri, salvati</p>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ maxHeight: '60vh' }}>
            {!dati.messaggi.length && <p className="text-sm text-gray-500">Scrivi al direttore: chiedi come vanno le cose, o dagli un ordine («questa settimana spingi…», «scrivi un post per giovedì», «niente post la domenica»).</p>}
            {dati.messaggi.map(m => {
              const mio = m.autore === 'utente'
              const dir = m.autore === 'direttore'
              const az = azioniDi[m.id] || []
              return (
                <div key={m.id} className={`flex max-w-[92%] gap-2.5 ${mio ? 'ml-auto flex-row-reverse' : ''}`}>
                  <Avatar autore={m.autore} />
                  <div className="min-w-0">
                    <p className={`mb-0.5 text-xs font-semibold text-gray-800 ${mio ? 'text-right' : ''}`}>
                      {nomeDi(m.autore)}
                      {!mio && m.destinatari?.length > 0 && <span className="ml-1.5 font-normal text-gray-500">→ {m.destinatari.map(d => A[d] || d).join(', ')}</span>}
                      <span className="ml-1.5 font-normal text-gray-400">{formatQuando(m.creato_il)}{m.canale !== 'pannello' ? ` · da ${m.canale === 'telegram' ? 'Telegram' : 'WhatsApp'}` : ''}</span>
                    </p>
                    <div className={`whitespace-pre-line rounded-xl px-3 py-2 text-sm leading-relaxed ${mio ? 'bg-bordeaux-700 text-white' : dir ? 'border border-indigo-200 bg-indigo-50 text-gray-800' : m.autore === 'sistema' ? 'bg-gray-50 text-gray-600' : 'bg-gray-100 text-gray-800'}`}>
                      {m.testo}
                      {az.map(a => (
                        <div key={a.id} className={`mt-2 rounded-lg border p-2.5 ${a.stato === 'proposta' && a.richiede_ok ? 'border-amber-200 bg-amber-50' : 'border-gray-200 bg-white'}`}>
                          <p className="font-medium text-gray-900">{a.descrizione}</p>
                          {a.stato === 'proposta' && a.richiede_ok ? (
                            <div className="mt-2 flex gap-2">
                              <button type="button" onClick={() => decidi.mutate({ id: a.id, si: true })} disabled={decidi.isPending} className="btn-primary !py-1 text-xs inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" />Sì</button>
                              <button type="button" onClick={() => decidi.mutate({ id: a.id, si: false })} disabled={decidi.isPending} className="btn-secondary !py-1 text-xs inline-flex items-center gap-1"><X className="h-3.5 w-3.5" />No</button>
                              <button type="button" onClick={() => setTesto(`Spiegami meglio: «${a.descrizione}»`)} className="btn-ghost !py-1 text-xs inline-flex items-center gap-1"><HelpCircle className="h-3.5 w-3.5" />Spiegami meglio</button>
                            </div>
                          ) : <p className={`mt-1 text-xs ${a.stato === 'eseguita' ? 'text-emerald-700' : a.stato === 'errore' ? 'text-red-600' : 'text-gray-500'}`}>{a.stato === 'eseguita' ? `Fatto${a.esito ? `: ${a.esito}` : ''}` : a.stato === 'rifiutata' ? 'Hai detto no' : a.stato === 'errore' ? `Non riuscito: ${a.esito || ''}` : 'In corso'}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })}
            {scrive && <p className="text-xs text-gray-500">{base.direttore} sta scrivendo…{base.abbonamento ? ' Con l\'abbonamento risponde al prossimo giro del compito (entro un\'ora).' : ''}</p>}
            {lavora && <p className="text-xs text-gray-500">Il team sta lavorando: passo {dati.lavoro.passo + 1} di {Math.max((dati.lavoro.passi || []).length, 1)}.</p>}
            <div ref={fondo} />
          </div>
          <form className="flex gap-2 border-t border-gray-100 p-3" onSubmit={e => { e.preventDefault(); if (testo.trim()) invia.mutate() }}>
            <textarea className="input min-h-[44px] flex-1 text-sm" rows={1} value={testo} onChange={e => setTesto(e.target.value)} maxLength={4000}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (testo.trim()) invia.mutate() } }}
              placeholder={`Scrivi a ${base.direttore}…`} />
            <button type="submit" disabled={invia.isPending || !testo.trim()} className="btn-primary inline-flex items-center gap-1.5"><Send className="h-4 w-4" />Invia</button>
          </form>
        </div>

        {/* Decisioni che aspettano */}
        <div className="card h-fit p-4">
          <p className="text-sm font-semibold text-gray-900">Decisioni che aspettano te</p>
          {!base.inAttesa.length && <p className="mt-1 text-sm text-gray-500">Nessuna.</p>}
          {base.inAttesa.map(a => (
            <button key={a.id} type="button" onClick={() => setScelta(a.conversazione_id)} className="mt-2 block w-full rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-left text-sm text-gray-800 hover:bg-amber-100">
              {a.descrizione}
              <span className="block text-xs text-gray-500">{formatQuando(a.creata_il)}</span>
            </button>
          ))}
          <p className="mt-4 text-xs text-gray-500">Soldi, limiti, obiettivi, regole fisse e Automatico/Manuale aspettano il tuo Sì. I contenuti che chiedi vanno in Da approvare.</p>
          <div className="mt-5 border-t border-gray-100 pt-4"><MioCanale compatto /></div>
        </div>
      </div>
    </div>
  )
}
