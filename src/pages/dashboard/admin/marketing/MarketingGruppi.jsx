import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Copy, ExternalLink, Check, X, Plus, MessageSquare, Pencil, Users, Link2, Search, Zap, AlertTriangle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { usePubblico } from '@/components/admin/SchedeMarketing'
import { formatQuando } from '@/lib/marketing'
import BadgePiattaforma, { coloreSocial } from '@/components/admin/BadgePiattaforma'
import { PIATTAFORME, LINGUE_GRUPPI, STATI_GRUPPO, messaggioAmministratore } from '@/lib/gruppi'
import { lp } from '@/lib/lingue'

async function fetchGruppi() {
  const { data, error } = await supabase.from('mkt_gruppi_community').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}
async function fetchPost() {
  const { data, error } = await supabase.from('mkt_post_gruppi').select('*, gruppo:mkt_gruppi_community(nome, link, lingua, piattaforma, collegato, pubblico)')
    .in('stato', ['da_approvare', 'da_pubblicare']).order('dal', { ascending: true })
  if (error) throw error
  return data || []
}
async function fetchIscrizioni() {
  const { data, error } = await supabase.from('mkt_iscrizioni').select('campagna').like('campagna', 'gruppo-%')
  if (error) throw error
  return (data || []).reduce((o, r) => ({ ...o, [r.campagna]: (o[r.campagna] || 0) + 1 }), {})
}

const VUOTO = { stato: 'da_contattare', post_settimana: '', piattaforma: 'facebook', nome: '', link: '', lingua: lp(), luogo: '', iscritti: '', privacy: 'privato', regole: '', note: '' }

/** Gruppi e community (Facebook, Telegram, WhatsApp…): Antonio Nocera partecipa con il suo profilo, l'IA scrive i post, lo staff li pubblica. */
export default function MarketingGruppi() {
  const qc = useQueryClient()
  const [scheda, setScheda] = useState('pubblicare')
  const [modulo, setModulo] = useState(null) // null | gruppo da modificare o nuovo
  const [messaggio, setMessaggio] = useState(null) // gruppo di cui mostrare il messaggio
  const pubblico = usePubblico()
  const pro = pubblico === 'secondo'
  const { data: gruppiTutti = [] } = useQuery({ queryKey: ['mkt-gruppi'], queryFn: fetchGruppi })
  const { data: postTutti = [] } = useQuery({ queryKey: ['mkt-post-gruppi'], queryFn: fetchPost })
  // Ogni pubblico ha i suoi gruppi: quelli del pubblico Imprenditori e quelli del pubblico Academy
  const gruppi = gruppiTutti.filter(g => (g.pubblico || 'principale') === pubblico)
  const post = postTutti.filter(p => (p.gruppo?.pubblico || 'principale') === pubblico)
  const { data: iscritte = {} } = useQuery({ queryKey: ['mkt-gruppi-iscritte'], queryFn: fetchIscrizioni })
  const daPubblicare = post.filter(p => p.stato === 'da_pubblicare')
  const proposti = gruppi.filter(g => g.stato === 'proposto')
  const elenco = gruppi.filter(g => g.stato !== 'proposto')
  const collegati = gruppi.filter(g => g.collegato && g.telegram_chat_id)
  const { data: pubblicati = {} } = useQuery({
    queryKey: ['mkt-gruppi-pubblicati'],
    queryFn: async () => {
      const { data } = await supabase.from('mkt_post_gruppi').select('gruppo_id, pubblicato_il').eq('stato', 'pubblicato')
      return (data || []).reduce((o, r) => { const x = o[r.gruppo_id] || { n: 0, ultimo: null }; x.n++; if (!x.ultimo || r.pubblicato_il > x.ultimo) x.ultimo = r.pubblicato_il; return { ...o, [r.gruppo_id]: x } }, {})
    },
  })
  const daApprovare = post.filter(p => p.stato === 'da_approvare').length
  const aggiorna = () => { ['mkt-gruppi', 'mkt-post-gruppi', 'admin-contatori'].forEach(k => qc.invalidateQueries({ queryKey: [k] })) }

  const salvaGruppo = useMutation({
    mutationFn: async g => {
      const riga = { ...g, iscritti: g.iscritti === '' || g.iscritti == null ? null : Number(g.iscritti), post_settimana: g.post_settimana === '' || g.post_settimana == null ? null : Math.max(1, Math.min(21, Number(g.post_settimana))), aggiornato_il: new Date().toISOString() }
      const { id, created_at, codice, ...dati } = riga // eslint-disable-line no-unused-vars
      const { error } = id ? await supabase.from('mkt_gruppi_community').update(dati).eq('id', id) : await supabase.from('mkt_gruppi_community').insert(dati)
      if (error) throw error
    },
    onSuccess: () => { toast.success('Gruppo salvato'); setModulo(null); aggiorna() },
    onError: e => toast.error(e.message),
  })
  const statoGruppo = useMutation({
    mutationFn: async ({ id, stato }) => { const { error } = await supabase.from('mkt_gruppi_community').update({ stato, aggiornato_il: new Date().toISOString() }).eq('id', id); if (error) throw error },
    onSuccess: aggiorna, onError: e => toast.error(e.message),
  })
  const statoPost = useMutation({
    mutationFn: async ({ id, stato }) => {
      const { error } = await supabase.from('mkt_post_gruppi').update({ stato, pubblicato_il: stato === 'pubblicato' ? new Date().toISOString() : null }).eq('id', id)
      if (error) throw error
      return stato
    },
    onSuccess: s => { toast.success(s === 'pubblicato' ? 'Segnato come pubblicato' : 'Scartato'); aggiorna() },
    onError: e => toast.error(e.message),
  })

  async function copiaEApri(p) {
    try { await navigator.clipboard.writeText(p.link ? `${p.testo}\n\n${p.link}` : p.testo); toast.success('Testo copiato: incollalo nel gruppo') } catch { toast.error('Copia non riuscita: seleziona il testo a mano') }
    window.open(p.gruppo?.link, '_blank', 'noopener')
  }
  async function copiaMessaggio(g) {
    try { await navigator.clipboard.writeText(messaggioAmministratore(g)); toast.success('Messaggio copiato') } catch { toast.error('Copia non riuscita') }
  }

  const Scheda = ({ id, label, n }) => (
    <button onClick={() => setScheda(id)} className={`px-4 py-2 text-sm font-medium rounded-lg ${scheda === id ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-800'}`}>
      {label} <span className="ml-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{n}</span>
    </button>
  )

  return (
    <div className="space-y-6">
      <PageHeader title={pro ? 'Gruppi del pubblico Academy' : 'Gruppi e community'}
        subtitle={pro ? "Gruppi LinkedIn, Facebook e Telegram dove si trova il pubblico Academy. L'IA li cerca ogni settimana e scrive i post; tu li approvi e li pubblichi con «Copia e apri»." : "Facebook, Telegram, WhatsApp e altri gruppi, nostri o di altri. L'IA scrive i post nella lingua di ogni gruppo e tu li approvi. Nei gruppi e canali Telegram collegati escono da soli; negli altri li pubblichi tu con «Copia e apri» (quei social non permettono di farlo con un programma)."}
        action={<div className="flex flex-wrap gap-2">
          <Link to="/dashboard/admin/marketing/collegamenti" className="btn-secondary text-sm inline-flex items-center gap-1.5"><Link2 className="w-4 h-4" />Collega nuovo gruppo</Link>
          <button onClick={() => { setModulo({ ...VUOTO, lingua: lp(), pubblico, piattaforma: pro ? 'linkedin' : 'facebook' }); setScheda('gruppi') }} className="btn-primary text-sm inline-flex items-center gap-1.5"><Plus className="w-4 h-4" />Aggiungi gruppo</button>
        </div>} />

      <div className="inline-flex gap-1 rounded-xl bg-gray-100 p-1">
        <Scheda id="pubblicare" label="Da pubblicare" n={daPubblicare.length} />
        <Scheda id="proposti" label="Trovati dall'IA" n={proposti.length} />
        <Scheda id="gruppi" label="Gruppi" n={elenco.length} />
        <Scheda id="collegati" label="Collegati (automatici)" n={collegati.length} />
      </div>

      {scheda === 'pubblicare' && (
        <div className="space-y-3">
          {daApprovare > 0 && (
            <Link to={pro ? '/dashboard/admin/marketing/secondo/in-attesa' : '/dashboard/admin/marketing/in-attesa'} className="card p-4 flex items-center gap-3 hover:shadow-md transition-shadow">
              <Users className="w-5 h-5" style={{ color: '#834520' }} />
              <span className="flex-1 text-sm text-gray-700">{daApprovare} post per i gruppi aspettano la tua approvazione in <strong>Da approvare</strong>.</span>
              <span className="text-sm font-medium" style={{ color: '#834520' }}>Apri →</span>
            </Link>
          )}
          {daPubblicare.length === 0 && <div className="card p-6 text-center text-sm text-gray-500">Niente da pubblicare. I post arrivano quando esce un articolo e ci sono gruppi approvati.</div>}
          {daPubblicare.map(p => {
            const pronto = new Date(p.dal) <= new Date()
            const auto = p.gruppo?.collegato
            return (
              <div key={p.id} className="card p-4 space-y-3" style={coloreSocial(p.gruppo?.piattaforma)}>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <BadgePiattaforma piattaforma={p.gruppo?.piattaforma} />
                  <span className="font-semibold text-gray-900">{p.gruppo?.nome}</span>
                  <span className="text-gray-400">{LINGUE_GRUPPI[p.gruppo?.lingua] || p.gruppo?.lingua}</span>
                  {auto
                    ? <span className="ml-auto badge badge-blue inline-flex items-center gap-1"><Zap className="w-3 h-3" />{p.errore ? 'Non uscito: ' + p.errore : `Esce da solo ${pronto ? 'a breve' : formatQuando(p.dal)}`}</span>
                    : <span className={`ml-auto badge ${pronto ? 'badge-green' : 'badge-gray'}`}>{pronto ? 'Pronto da pubblicare' : `Dal ${formatQuando(p.dal)}`}</span>}
                </div>
                <p className="whitespace-pre-line text-sm text-gray-800">{p.testo}</p>
                {p.link && <p className="truncate text-xs text-gray-400">{p.link}</p>}
                <div className="flex flex-wrap gap-2">
                  {!auto && <button onClick={() => copiaEApri(p)} disabled={!pronto} className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-1.5"><Copy className="w-3.5 h-3.5" />Copia e apri il gruppo</button>}
                  {!auto && <button onClick={() => statoPost.mutate({ id: p.id, stato: 'pubblicato' })} className="btn-secondary text-xs px-3 py-2 inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5" />Pubblicato</button>}
                  <button onClick={() => statoPost.mutate({ id: p.id, stato: 'scartato' })} className="text-xs text-gray-400 hover:text-red-600 inline-flex items-center gap-1"><X className="w-3.5 h-3.5" />Scarta</button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {scheda === 'collegati' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-gray-600">Gruppi e canali Telegram dove i post escono da soli: post approvati, newsletter, nuovi articoli e una guida a settimana.</p>
            <Link to="/dashboard/admin/marketing/collegamenti" className="btn-primary text-sm inline-flex items-center gap-1.5"><Link2 className="w-4 h-4" />Collega nuovo gruppo</Link>
          </div>
          {collegati.length === 0 && <div className="card p-6 text-center text-sm text-gray-500">Nessun gruppo collegato. Si collegano da Impostazioni → Gruppi Telegram.</div>}
          {collegati.length > 0 && (
            <div className="card overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                  <tr><th className="px-4 py-2">Gruppo o canale</th><th className="px-4 py-2">Lingua</th><th className="px-4 py-2">Riceve</th><th className="px-4 py-2 text-right">Post usciti</th><th className="px-4 py-2">Ultimo post</th><th className="px-4 py-2 text-right">Iscrizioni portate</th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {collegati.map(g => (
                    <tr key={g.id} className="align-top">
                      <td className="px-4 py-3">
                        <a href={g.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-gray-900 hover:text-bordeaux-700">{g.nome}<ExternalLink className="w-3 h-3" /></a>
                        <p className="text-xs text-gray-500">Telegram · {g.telegram_tipo}{g.iscritti != null ? ` · ${Number(g.iscritti).toLocaleString('it-IT')} iscritti` : ''}</p>
                        {g.ultimo_errore && <p className="mt-1 text-xs text-red-600 inline-flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />{g.ultimo_errore}</p>}
                      </td>
                      <td className="px-4 py-3 text-gray-700">{LINGUE_GRUPPI[g.lingua] || g.lingua}</td>
                      <td className="px-4 py-3 text-xs text-gray-600">{[g.auto_newsletter && 'newsletter', g.auto_articoli && 'articoli', g.auto_guide && 'guide', 'post approvati'].filter(Boolean).join(' · ')}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-gray-900">{pubblicati[g.id]?.n || 0}</td>
                      <td className="px-4 py-3 text-gray-600">{pubblicati[g.id]?.ultimo ? formatQuando(pubblicati[g.id].ultimo) : '—'}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-gray-900">{iscritte[`gruppo-${g.codice}`] || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-gray-400">Le iscrizioni contano chi si è iscritto dopo aver cliccato un link di quel gruppo. Newsletter, articoli e guide inviati in automatico non compaiono tra i «post usciti».</p>
        </div>
      )}

      {scheda === 'proposti' && (
        <div className="space-y-3">
          <div className="card p-4 flex gap-3 text-sm text-gray-700">
            <Search className="w-5 h-5 shrink-0" style={{ color: '#834520' }} />
            <p>Ogni settimana, insieme ai contenuti, l'IA cerca nuovi gruppi e canali <b>Telegram</b>, <b>Facebook</b>, WhatsApp e altri sui temi del pubblico {pro ? 'Academy' : 'Imprenditori'}, nelle lingue attive. Li trovi qui: <b>Accetta</b> li sposta in Gruppi (da contattare), <b>Scarta</b> li toglie e non vengono più proposti. Se vuoi una ricerca subito, chiedila all'IA.</p>
          </div>
          {proposti.length === 0 && <div className="card p-6 text-center text-sm text-gray-500">Nessun gruppo nuovo da valutare. La prossima ricerca arriva con la preparazione settimanale dell'IA.</div>}
          {proposti.map(g => (
            <div key={g.id} className="card p-4 flex flex-wrap items-start gap-3" style={coloreSocial(g.piattaforma)}>
              <div className="flex-1 min-w-[240px]">
                <div className="flex flex-wrap items-center gap-2"><BadgePiattaforma piattaforma={g.piattaforma} />
                <a href={g.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-gray-900 hover:text-bordeaux-700">{g.nome}<ExternalLink className="w-3 h-3" /></a></div>
                <p className="mt-1 text-xs text-gray-500">{LINGUE_GRUPPI[g.lingua] || g.lingua}{g.luogo ? ` · ${g.luogo}` : ''}{g.iscritti != null ? ` · ${Number(g.iscritti).toLocaleString('it-IT')} iscritti` : ''} · {g.privacy}</p>
                {g.note && <p className="mt-1 text-sm text-gray-600">{g.note}</p>}
              </div>
              <button onClick={() => statoGruppo.mutate({ id: g.id, stato: 'da_contattare' })} className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5" />Accetta</button>
              <button onClick={() => statoGruppo.mutate({ id: g.id, stato: 'rifiutato' })} className="text-xs text-gray-400 hover:text-red-600 inline-flex items-center gap-1 py-2"><X className="w-3.5 h-3.5" />Scarta</button>
            </div>
          ))}
        </div>
      )}

      {scheda === 'gruppi' && (
        <div className="space-y-4">
          {modulo && (
            <div className="card p-5 space-y-3">
              <p className="text-sm font-semibold text-gray-900">{modulo.id ? 'Modifica gruppo' : 'Nuovo gruppo'}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-gray-600">Piattaforma<select className="input mt-1 text-sm" value={modulo.piattaforma} onChange={e => setModulo({ ...modulo, piattaforma: e.target.value })}>{Object.entries(PIATTAFORME).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label className="text-xs text-gray-600">Lingua del gruppo<select className="input mt-1 text-sm" value={modulo.lingua} onChange={e => setModulo({ ...modulo, lingua: e.target.value })}>{Object.entries(LINGUE_GRUPPI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label className="text-xs text-gray-600">Nome<input className="input mt-1 text-sm" value={modulo.nome} onChange={e => setModulo({ ...modulo, nome: e.target.value })} /></label>
                <label className="text-xs text-gray-600">Link<input className="input mt-1 text-sm" placeholder="https://www.facebook.com/groups/…" value={modulo.link} onChange={e => setModulo({ ...modulo, link: e.target.value })} /></label>
                <label className="text-xs text-gray-600">Città o Paese<input className="input mt-1 text-sm" value={modulo.luogo || ''} onChange={e => setModulo({ ...modulo, luogo: e.target.value })} /></label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs text-gray-600">Iscritti<input type="number" className="input mt-1 text-sm" value={modulo.iscritti ?? ''} onChange={e => setModulo({ ...modulo, iscritti: e.target.value })} /></label>
                  <label className="text-xs text-gray-600">Tipo<select className="input mt-1 text-sm" value={modulo.privacy} onChange={e => setModulo({ ...modulo, privacy: e.target.value })}><option value="privato">Privato</option><option value="pubblico">Pubblico</option></select></label>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-800">
                <input type="checkbox" className="h-4 w-4" checked={modulo.stato === 'nostro'}
                  onChange={e => setModulo({ ...modulo, stato: e.target.checked ? 'nostro' : 'da_contattare' })} />
                È un gruppo nostro (niente messaggio all'amministratore: riceve subito i post)
              </label>
              <label className="block text-xs text-gray-600">Post a settimana
                <input type="number" min="1" max="21" className="input mt-1 !w-32 text-sm" placeholder="solo articoli" value={modulo.post_settimana ?? ''} onChange={e => setModulo({ ...modulo, post_settimana: e.target.value })} />
                <span className="mt-1 block text-gray-400">Vuoto = solo quando esce un articolo. Con un numero l'IA scrive anche consigli, domande e risposte, distribuiti nella settimana.</span>
              </label>
              <label className="block text-xs text-gray-600">Regole del gruppo (giorni, link, temi ammessi)<textarea className="input mt-1 min-h-[60px] text-sm" value={modulo.regole || ''} onChange={e => setModulo({ ...modulo, regole: e.target.value })} /></label>
              <label className="block text-xs text-gray-600">Note<textarea className="input mt-1 min-h-[50px] text-sm" value={modulo.note || ''} onChange={e => setModulo({ ...modulo, note: e.target.value })} /></label>
              <div className="flex gap-2">
                <button onClick={() => salvaGruppo.mutate(modulo)} disabled={!modulo.nome || !modulo.link || salvaGruppo.isPending} className="btn-primary text-sm">Salva</button>
                <button onClick={() => setModulo(null)} className="btn-secondary text-sm">Annulla</button>
              </div>
            </div>
          )}

          {elenco.length === 0 && !modulo && <div className="card p-6 text-center text-sm text-gray-500">Nessun gruppo ancora. Aggiungili con «Aggiungi gruppo».</div>}
          {elenco.length > 0 && (
            <div className="card overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                  <tr><th className="px-4 py-2">Gruppo</th><th className="px-4 py-2">Lingua</th><th className="px-4 py-2 text-right">Iscritti</th><th className="px-4 py-2">Stato</th><th className="px-4 py-2 text-right">Iscrizioni portate</th><th className="px-4 py-2"></th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {elenco.map(g => (
                    <Fragment key={g.id}>
                      <tr className="align-top" style={coloreSocial(g.piattaforma)}>
                        <td className="px-4 py-3">
                          <div className="mb-1"><BadgePiattaforma piattaforma={g.piattaforma} extra={g.telegram_tipo} /></div>
                          <a href={g.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-gray-900 hover:text-bordeaux-700">{g.nome}<ExternalLink className="w-3 h-3" /></a>
                          {g.collegato && <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"><Zap className="w-3 h-3" />Collegato: i post escono da soli</span>}
                          <p className="text-xs text-gray-500">{g.privacy}{g.luogo ? ` · ${g.luogo}` : ''} · {g.post_settimana ? `${g.post_settimana} post a settimana` : 'solo articoli'}</p>
                          {g.regole && <p className="mt-1 text-xs text-gray-400 line-clamp-2">Regole: {g.regole}</p>}
                        </td>
                        <td className="px-4 py-3 text-gray-700">{LINGUE_GRUPPI[g.lingua] || g.lingua}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-gray-900">{g.iscritti != null ? Number(g.iscritti).toLocaleString('it-IT') : '—'}</td>
                        <td className="px-4 py-3">
                          <select className="input !py-1 text-xs" value={g.stato} onChange={e => statoGruppo.mutate({ id: g.id, stato: e.target.value })}>
                            {Object.entries(STATI_GRUPPO).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-gray-900">{iscritte[`gruppo-${g.codice}`] || 0}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-right">
                          {g.stato !== 'nostro' && <button onClick={() => setMessaggio(messaggio === g.id ? null : g.id)} title="Messaggio per l'amministratore" className="p-1.5 text-gray-500 hover:text-bordeaux-700"><MessageSquare className="w-4 h-4" /></button>}
                          <button onClick={() => setModulo({ ...g, iscritti: g.iscritti ?? '', post_settimana: g.post_settimana ?? '' })} title="Modifica" className="p-1.5 text-gray-500 hover:text-bordeaux-700"><Pencil className="w-4 h-4" /></button>
                        </td>
                      </tr>
                      {messaggio === g.id && (
                        <tr>
                          <td colSpan={6} className="bg-rose-50/50 px-4 py-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Messaggio per l'amministratore · {LINGUE_GRUPPI[g.lingua] || g.lingua}</p>
                            <p className="mt-2 whitespace-pre-line text-sm text-gray-800">{messaggioAmministratore(g)}</p>
                            <div className="mt-3 flex gap-2">
                              <button onClick={() => copiaMessaggio(g)} className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-1.5"><Copy className="w-3.5 h-3.5" />Copia</button>
                              <button onClick={() => { statoGruppo.mutate({ id: g.id, stato: 'messaggio_inviato' }); setMessaggio(null) }} className="btn-secondary text-xs px-3 py-2">Segna «messaggio inviato»</button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

