import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAggiunte } from '@/lib/aggiunte'
import { perCampo, daCampo, fusoDiverso, etichettaFuso } from '@/lib/fuso'
import { toast } from 'sonner'
import { Plus, Send, Eye, Mail, ArrowLeft, CheckCircle2 } from 'lucide-react'
import DOMPurify from 'dompurify'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'
import { PageHeader } from '@/components/shared'
import { formatQuando } from '@/lib/marketing'
import { useLingueAttive, etichettaBreve, lp } from '@/lib/lingue'
import { useListeNewsletter } from '@/lib/listeNewsletter'


const STATI = {
  bozza: ['Bozza', 'bg-gray-100 text-gray-700'], da_approvare: ['Da approvare', 'bg-amber-100 text-amber-800'],
  programmata: ['Programmata', 'bg-blue-100 text-blue-700'], in_invio: ['In invio', 'bg-blue-100 text-blue-700'],
  inviata: ['Inviata', 'bg-green-100 text-green-700'], scartata: ['Scartata', 'bg-gray-100 text-gray-500'],
}
const DESTINATARI = { principale: 'Imprenditori', secondo: 'Academy', tutti: 'Imprenditori e Academy' }
const perc = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—')

function useIscritti() {
  return useQuery({
    queryKey: ['newsletter-iscritti'],
    queryFn: async () => {
      const [{ data }, { count }] = await Promise.all([
        supabase.rpc('mkt_newsletter_iscritti'),
        // chi ha lasciato l'email senza iscriversi alla newsletter (per esempio solo per una guida)
        supabase.from('mkt_contatti').select('id', { count: 'exact', head: true }).eq('newsletter', false).is('escluso', null),
      ])
      return { ...(data?.[0] || {}), soloEmail: count || 0 }
    },
  })
}

function Elenco() {
  const navigate = useNavigate()
  const { data: iscritti = {} } = useIscritti()
  const liste = useListeNewsletter()
  const { data: campagne = [], isLoading } = useQuery({
    queryKey: ['campagne-email'],
    queryFn: async () => { const { data, error } = await supabase.from('mkt_campagne_email').select('*').neq('destinatari', 'contatti_secondo').order('created_at', { ascending: false }); if (error) throw error; return data || [] },
  })
  const inviate = campagne.filter(c => c.stato === 'inviata')
  const tot = inviate.reduce((a, c) => ({ n: a.n + c.n_inviate, o: a.o + c.n_aperte, k: a.k + c.n_click }), { n: 0, o: 0, k: 0 })
  return (
    <div className="space-y-6">
      <PageHeader title="Email" subtitle="Newsletter agli iscritti che hanno dato il consenso, divise per lista. L'IA le prepara, tu approvi."
        action={<button className="btn-primary inline-flex items-center gap-2 text-sm" onClick={() => navigate('nuova')}><Plus className="w-4 h-4" />Nuova email</button>} />
      <div className="grid gap-4 sm:grid-cols-4">
        {[['Iscritti alla newsletter', `${iscritti.principale ?? 0} / ${iscritti.totale_principale ?? 0}`], ['Academy iscritti', `${iscritti.secondo ?? 0} / ${iscritti.totale_secondo ?? 0}`],
          ['Aperture medie', perc(tot.o, tot.n)], ['Clic medi', perc(tot.k, tot.n)]].map(([l, v]) => (
          <div key={l} className="card p-5"><p className="text-sm text-gray-500">{l}</p><p className="mt-2 text-2xl font-bold text-gray-900">{v}</p>
            {l === 'Iscritti alla newsletter' && <Link to="../../newsletter" relative="path" className="mt-1 inline-block text-xs text-brand-700 hover:underline">+ {iscritti.soloEmail ?? 0} senza newsletter (solo guide) · vedi l'elenco</Link>}</div>
        ))}
      </div>
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500"><tr>
            <th className="text-left px-5 py-3">Email</th><th className="text-left px-5 py-3">Stato</th><th className="text-left px-5 py-3">Destinatari</th><th className="text-left px-5 py-3">Invio</th><th className="text-right px-5 py-3">Inviate</th><th className="text-right px-5 py-3">Aperte</th><th className="text-right px-5 py-3">Clic</th>
          </tr></thead>
          <tbody className="divide-y divide-gray-100">
            {isLoading && <tr><td colSpan={7} className="px-5 py-6 text-gray-400">Caricamento…</td></tr>}
            {!isLoading && campagne.length === 0 && <tr><td colSpan={7} className="px-5 py-6 text-gray-400">Nessuna email, ancora. La prima bozza arriva con la preparazione settimanale dell'IA.</td></tr>}
            {campagne.map(c => (
              <tr key={c.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => navigate(c.id)}>
                <td className="px-5 py-3"><p className="font-medium text-gray-900">{c.titolo}</p><p className="text-xs text-gray-500 truncate max-w-xs">{c.oggetto?.[lp()]}</p></td>
                <td className="px-5 py-3"><span className={`badge ${STATI[c.stato]?.[1]}`}>{STATI[c.stato]?.[0]}</span>{c.errore && <p className="text-xs text-red-600 mt-1 max-w-[14rem] truncate" title={c.errore}>{c.errore}</p>}</td>
                <td className="px-5 py-3 text-gray-600">{DESTINATARI[c.destinatari]}{c.lista && <p className="text-xs text-gray-400">{liste.find(l => l.codice === c.lista)?.nome || c.lista}</p>}</td>
                <td className="px-5 py-3 text-gray-600">{formatQuando(c.inviata_il || c.programmata_il)}</td>
                <td className="px-5 py-3 text-right">{c.n_inviate || '—'}</td>
                <td className="px-5 py-3 text-right">{c.n_inviate ? perc(c.n_aperte, c.n_inviate) : '—'}</td>
                <td className="px-5 py-3 text-right">{c.n_inviate ? perc(c.n_click, c.n_inviate) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Editor({ id }) {
  const lingueAttive = useLingueAttive()
  const conSecondo = (useAggiunte() || []).includes('secondo_pubblico')
  const nuova = id === 'nuova'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { profile } = useAuth()
  const { data: iscritti = {} } = useIscritti()
  const liste = useListeNewsletter()
  const [c, setC] = useState({ titolo: '', oggetto: {}, anteprima: {}, contenuto: {}, destinatari: 'principale', programmata_il: '', stato: 'bozza' })
  const [lingua, setLingua] = useState(lp())
  // Le lingue arrivano dal database dopo il primo render: se quella scelta non è attiva si passa alla principale
  useEffect(() => { if (!lingueAttive.includes(lingua)) setLingua(lingueAttive[0]) }, [lingueAttive.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  const [vista, setVista] = useState(false)

  const { data } = useQuery({
    queryKey: ['campagna', id], enabled: !nuova,
    queryFn: async () => { const { data, error } = await supabase.from('mkt_campagne_email').select('*').eq('id', id).single(); if (error) throw error; return data },
  })
  useEffect(() => { if (data) setC({ ...data, programmata_il: data.programmata_il ? perCampo(data.programmata_il) : '' }) }, [data])
  const bloccata = ['inviata', 'in_invio'].includes(c.stato)
  const set = (campo, v) => setC(x => ({ ...x, [campo]: v }))
  const setL = (campo, v) => setC(x => ({ ...x, [campo]: { ...x[campo], [lingua]: v } }))
  // contatti_secondo = newsletter del secondo pubblico (si apre da Contenuti → Academy → Newsletter): stesso conteggio dei contatti con consenso
  const destinatariN = c.destinatari === 'principale' ? iscritti.principale : ['secondo', 'contatti_secondo'].includes(c.destinatari) ? iscritti.secondo : (iscritti.principale || 0) + (iscritti.secondo || 0)

  const spostata = useRef(null)
  const salva = useMutation({
    mutationFn: async nuovoStato => {
      if (!c.titolo.trim()) throw new Error('Il titolo è obbligatorio')
      if (['programmata'].includes(nuovoStato)) {
        if (!c.oggetto?.[lp()]?.trim() || !c.contenuto?.[lp()]?.trim()) throw new Error('Serve almeno oggetto e testo nella lingua principale')
      }
      const quando = nuovoStato === 'programmata' ? (c.programmata_il ? new Date(daCampo(c.programmata_il)) : new Date()) : (c.programmata_il ? new Date(daCampo(c.programmata_il)) : null)
      const riga = { titolo: c.titolo.trim(), oggetto: c.oggetto, anteprima: c.anteprima, contenuto: c.contenuto, destinatari: c.destinatari, lista: ['secondo', 'contatti_secondo'].includes(c.destinatari) ? null : (c.lista || null),
        programmata_il: quando ? quando.toISOString() : null, stato: nuovoStato || c.stato, aggiornata_il: new Date().toISOString() }
      if (nuova) {
        const { data, error } = await supabase.from('mkt_campagne_email').insert({ ...riga, creata_da: profile?.id }).select('id').single()
        if (error) throw error
        return data.id
      }
      const { error } = await supabase.from('mkt_campagne_email').update(riga).eq('id', id)
      if (error) throw error
      // Approvata dopo l'orario previsto: il sistema la sposta al prossimo orario libero della newsletter
      if (c.stato === 'da_approvare' && nuovoStato === 'programmata' && quando && quando <= new Date()) {
        const { data } = await supabase.from('mkt_campagne_email').select('programmata_il').eq('id', id).maybeSingle()
        if (data?.programmata_il && new Date(data.programmata_il) > new Date()) spostata.current = data.programmata_il
      }
      return id
    },
    onSuccess: (nuovoId, stato) => {
      if (spostata.current) { toast.success(`L'orario previsto era già passato: partirà al prossimo orario disponibile, ${formatQuando(spostata.current)}`, { duration: 8000 }); spostata.current = null }
      else toast.success(stato === 'programmata' ? 'Programmata: parte all\'ora indicata (entro 10 minuti)' : stato === 'scartata' ? 'Scartata' : 'Salvata')
      queryClient.invalidateQueries({ queryKey: ['campagne-email'] }); queryClient.invalidateQueries({ queryKey: ['campagna', id] })
      if (nuova) navigate(`../${nuovoId}`, { relative: 'path' })
    },
    onError: e => toast.error(e.message),
  })
  const prova = useMutation({
    mutationFn: async () => {
      if (nuova) throw new Error('Salva prima la bozza')
      const { data, error } = await supabase.functions.invoke('mkt-invia-email', { body: { azione: 'prova', campagna_id: id, lingua } })
      if (error || data?.errore) throw new Error(data?.errore || 'Invio non riuscito')
      return data.a
    },
    onSuccess: a => toast.success(`Prova inviata a ${a}`),
    onError: e => toast.error(e.message),
  })

  return (
    <div className="space-y-6">
      <Link to=".." relative="path" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900"><ArrowLeft className="w-4 h-4" />Tutte le email</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-gray-900">{nuova ? 'Nuova email' : c.titolo || 'Email'}</h1>
          <span className={`badge ${STATI[c.stato]?.[1]}`}>{STATI[c.stato]?.[0]}</span>
          {c.fonte === 'claude' && <span className="badge bg-rose-50 text-gray-700">Preparata dall'IA</span>}
        </div>
        {!bloccata && (
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary text-sm" onClick={() => salva.mutate(c.stato === 'da_approvare' ? 'da_approvare' : 'bozza')} disabled={salva.isPending}>Salva</button>
            <button className="btn-secondary text-sm inline-flex items-center gap-1.5" onClick={() => prova.mutate()} disabled={prova.isPending}><Mail className="w-4 h-4" />Mandami una prova ({lingua.toUpperCase()})</button>
            <button className="btn-primary text-sm inline-flex items-center gap-1.5" onClick={() => salva.mutate('programmata')} disabled={salva.isPending}>
              {c.stato === 'da_approvare' ? <><CheckCircle2 className="w-4 h-4" />Approva e programma</> : <><Send className="w-4 h-4" />{c.programmata_il ? 'Programma' : 'Invia ora'}</>}
            </button>
            {!nuova && c.stato !== 'scartata' && <button className="btn-secondary text-sm text-red-600" onClick={() => confirm('Scartare questa email?') && salva.mutate('scartata')}>Scarta</button>}
          </div>
        )}
      </div>
      {bloccata && <div className="card p-4 text-sm text-gray-700">Inviata il {formatQuando(c.inviata_il)} a {c.n_inviate} persone · aperte {perc(c.n_aperte, c.n_inviate)} · clic {perc(c.n_click, c.n_inviate)}</div>}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <input className="input text-sm" placeholder="Titolo interno (es. Newsletter 27 novembre)" value={c.titolo} disabled={bloccata} onChange={e => set('titolo', e.target.value)} />
            <div className="flex gap-1 border-b border-gray-200">
              {lingueAttive.map(l => [l, etichettaBreve(l)]).map(([l, et]) => (
                <button key={l} type="button" onClick={() => setLingua(l)} className={`px-3 py-2 text-sm -mb-px border-b-2 ${lingua === l ? 'border-bordeaux-700 font-medium text-gray-900' : 'border-transparent text-gray-500'}`}>
                  {et}{c.contenuto?.[l]?.trim() ? '' : ' ·'}
                </button>
              ))}
            </div>
            <input className="input text-sm" placeholder="Oggetto" value={c.oggetto?.[lingua] || ''} disabled={bloccata} onChange={e => setL('oggetto', e.target.value)} />
            <input className="input text-sm" placeholder="Anteprima (la riga che si vede accanto all'oggetto)" value={c.anteprima?.[lingua] || ''} disabled={bloccata} onChange={e => setL('anteprima', e.target.value)} />
            <div className="flex justify-end"><button type="button" className="text-xs inline-flex items-center gap-1 text-gray-500 hover:text-gray-900" onClick={() => setVista(v => !v)}><Eye className="w-3.5 h-3.5" />{vista ? 'Torna al testo' : 'Vedi anteprima'}</button></div>
            {vista
              ? <div className="rounded-lg ring-1 ring-gray-200 p-6 prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(c.contenuto?.[lingua] || '<p class="text-gray-400">Nessun contenuto.</p>') }} />
              : <textarea className="input min-h-[360px] font-mono text-xs" disabled={bloccata} placeholder={'<h2>Titolo</h2>\n<p>Testo…</p>\n<p><a href="https://nocanty.com/blog/…">Leggi l\'articolo</a></p>'} value={c.contenuto?.[lingua] || ''} onChange={e => setL('contenuto', e.target.value)} />}
            <p className="text-xs text-gray-500">Le lingue senza testo ricevono la versione nella lingua principale. Logo, piede con i dati dell'azienda e link per disiscriversi vengono aggiunti da soli.</p>
          </div>
        </div>
        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">Destinatari</label>
            <select className="input text-sm" value={c.destinatari} disabled={bloccata} onChange={e => set('destinatari', e.target.value)}>
              {Object.entries(DESTINATARI).filter(([v]) => conSecondo || v === 'principale').map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              {c.destinatari === 'contatti_secondo' && <option value="contatti_secondo">Contatti {'Academy'} con consenso</option>}
            </select>
            <p className="text-xs text-gray-500">{destinatariN ?? 0} persone iscritte alla newsletter</p>
            {!['secondo', 'contatti_secondo'].includes(c.destinatari) && <>
              <label className="block pt-2 text-xs font-medium uppercase tracking-wider text-gray-600">Lista</label>
              <select className="input text-sm" value={c.lista || ''} disabled={bloccata} onChange={e => set('lista', e.target.value || null)}>
                <option value="">Tutte le liste</option>
                {liste.filter(l => l.attiva || l.codice === c.lista).map(l => <option key={l.codice} value={l.codice}>{l.nome}</option>)}
              </select>
              <p className="text-xs text-gray-500">Arriva solo a chi ha scelto questa lista.</p>
            </>}
          </div>
          <div className="card p-5 space-y-3">
            <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">Data e ora di invio</label>
            <input type="datetime-local" className="input text-sm" value={c.programmata_il || ''} disabled={bloccata} onChange={e => set('programmata_il', e.target.value)} />
            {fusoDiverso && <p className="text-[11px] text-gray-400">{etichettaFuso}</p>}
            <p className="text-xs text-gray-500">Vuoto = parte appena premi «Invia ora».</p>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Marketing → Email: elenco delle campagne ed editor. */
export default function MarketingEmail() {
  const { id } = useParams()
  return id ? <Editor id={id} /> : <Elenco />
}
