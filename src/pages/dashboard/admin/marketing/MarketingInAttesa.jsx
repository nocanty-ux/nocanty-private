import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { FileText, Mail, Check, X, Hourglass, Users, ImageIcon, Quote } from 'lucide-react'
import FrasiDaApprovare, { useFrasiDaApprovare } from '@/components/admin/FrasiDaApprovare'
import ScegliFotoUnsplash from '@/components/ScegliFotoUnsplash'
import { usePubblico } from '@/components/admin/SchedeMarketing'
import { PIATTAFORME, LINGUE_GRUPPI } from '@/lib/gruppi'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { CANALI, LINGUE_CONTENUTI, fetchArticoliMkt, fetchPostSocial, formatQuando } from '@/lib/marketing'
import GalleriaPost from '@/components/admin/GalleriaPost'
import { lp } from '@/lib/lingue'
import { useApprovazioneAutomatica, useSettoreSensibile } from '@/components/admin/ApprovazioneAutomatica'

export async function fetchCampagneDaApprovare() {
  const { data, error } = await supabase.from('mkt_campagne_email').select('id, titolo, oggetto, programmata_il, stato, created_at, destinatari, fonte, revisione').eq('stato', 'da_approvare').order('programmata_il', { ascending: true })
  if (error) throw error
  return data || []
}

// Immagine creata con l'IA ancora da fare (2.0.2): intanto c'è la foto gratuita
const ImmagineIA = ({ s }) => s === 'da_fare' || s === 'in_corso'
  ? <span className="ml-2 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal text-violet-700">immagine IA in preparazione</span>
  : s === 'attesa_budget' ? <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal text-amber-700">immagine IA ferma: budget finito</span> : null

// Segnale della revisione del Brand Controller (2.0.0)
const Revisione = ({ r, s }) => r === 'rifatto'
  ? <span className="ml-2 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal text-indigo-700">rifatto dopo la revisione</span>
  : r === 'bocciato' && s ? <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal text-red-700" title="Settore sensibile: un contenuto bocciato non si pubblica nemmeno se lo approvi. Il motivo è in Direttore IA → Chat.">bocciato dal Brand Controller: settore sensibile, va rifatto</span>
  : r === 'bocciato' ? <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal text-red-700" title="Il motivo è in Direttore IA → Chat. Se lo approvi, si pubblica lo stesso.">bocciato dal Brand Controller: se lo approvi si pubblica lo stesso</span>
  : r === 'ok' ? <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal text-emerald-700">riletto</span> : null

/** Marketing — tutto ciò che aspetta: i contenuti da approvare. */
export default function MarketingInAttesa({ incorporato = false }) {
  const [scheda, setScheda] = useState('contenuti')
  const [filtro, setFiltro] = useState('tutti')
  const [giorno, setGiorno] = useState('tutti')
  const [cambiaFoto, setCambiaFoto] = useState(null)
  const qc = useQueryClient()
  const pubblico = usePubblico()
  // L'etichetta «esce anche se non lo approvi» è vera solo con l'approvazione automatica accesa
  const { data: approvaDaSola = false } = useApprovazioneAutomatica()
  // 2.0.7: nei settori sensibili un contenuto bocciato dal Brand Controller non si approva (lo blocca anche il database)
  const { data: sensibile = false } = useSettoreSensibile()
  const bloccato = r => sensibile && r === 'bocciato'
  const Rifallo = () => <Link to="/dashboard/admin/marketing/ia" title="Settore sensibile: un contenuto bocciato non si pubblica. Chiedi al direttore di rifarlo, oppure scartalo." className="btn-secondary text-xs px-3 py-2 shrink-0 inline-flex items-center gap-1">Chiedi di rifarlo</Link>
  // «Tutti»: i due pubblici insieme nella stessa coda. Quello che il Brand Controller sta ancora rileggendo non si vede.
  const pronto = x => x?.revisione !== 'attesa'
  const delPubblico = x => pubblico === 'tutti' || (x?.pubblico || 'principale') === pubblico
  const { data: articoliTutti = [] } = useQuery({ queryKey: ['mkt-articoli'], queryFn: fetchArticoliMkt })
  const { data: postTutti = [] } = useQuery({ queryKey: ['mkt-post'], queryFn: fetchPostSocial })
  const { data: campagneTutte = [] } = useQuery({ queryKey: ['mkt-campagne-attesa'], queryFn: fetchCampagneDaApprovare })
  // Ogni pubblico vede solo i suoi contenuti
  const articoli = articoliTutti.filter(x => delPubblico(x) && pronto(x))
  const post = postTutti.filter(x => delPubblico(x) && pronto(x))
  // Solo le email scritte dall'IA passano da qui: quelle scritte a mano si approvano in Newsletter
  const campagne = campagneTutte.filter(c => c.fonte === 'claude' && pronto(c) && (pubblico === 'tutti' || (c.destinatari === 'contatti_secondo') === (pubblico === 'secondo')))
  const { data: postGrTutti = [] } = useQuery({
    queryKey: ['mkt-post-gruppi-attesa'],
    queryFn: async () => {
      const { data, error } = await supabase.from('mkt_post_gruppi').select('id, testo, link, dal, rischio, revisione, gruppo:mkt_gruppi_community(nome, lingua, piattaforma, pubblico)').eq('stato', 'da_approvare').order('dal')
      if (error) throw error
      return data || []
    },
  })

  const postGr = postGrTutti.filter(x => delPubblico(x.gruppo) && pronto(x))
  const gruppi = Object.values(articoli.filter(a => a.stato === 'da_approvare')
    .reduce((acc, a) => { const k = a.gruppo_id || a.id; (acc[k] ||= []).push(a); return acc }, {}))
  const postGruppi = Object.values(post.filter(p => p.stato === 'da_approvare')
    .reduce((acc, p) => { const k = `${p.articolo_id}-${p.canale}-${p.programmato_il}`; (acc[k] ||= []).push(p); return acc }, {}))
    .map(g => ({ ...(g.find(p => p.lingua === lp()) || g[0]), ids: g.map(p => p.id), lingue: g.map(p => p.lingua) }))
    .sort((a, b) => new Date(a.programmato_il) - new Date(b.programmato_il))
  // Frasi del giorno: valgono per tutti e due i pubblici, si approvano a blocchi di 25
  const { data: frasiTutte = [] } = useFrasiDaApprovare()
  // le frasi del giorno sono del pubblico principale (come il numerino del menu)
  const frasiDa = pubblico === 'secondo' ? [] : frasiTutte
  const totContenuti = gruppi.length + postGruppi.length + campagne.length + postGr.length
  const filtri = [
    { id: 'tutti', label: 'Tutti', n: totContenuti },
    { id: 'email', label: 'Email', icona: Mail, colore: '#b45309', n: campagne.length },
    { id: 'blog', label: 'Blog', icona: FileText, colore: '#834520', n: gruppi.length },
    { id: 'gruppi', label: 'Gruppi', icona: Users, colore: '#7c3aed', n: postGr.length },
    ...(frasiDa.length ? [{ id: 'frasi', label: 'Frasi del giorno', icona: Quote, colore: '#0f766e', n: frasiDa.length }] : []),
    ...Object.entries(CANALI).map(([id, c]) => ({ id, label: c.label, icona: c.icona, colore: c.colore, n: postGruppi.filter(p => p.canale === id).length })),
  ]
  const chiaveGiorno = iso => iso ? new Date(iso).toLocaleDateString('sv-SE') : 'senza'
  const etichettaGiorno = k => k === 'senza' ? 'Senza data' : new Date(k + 'T12:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })
  const elementi = [
    ...campagne.map(c => ({ tipo: 'email', canale: 'email', quando: c.programmata_il, c })),
    ...gruppi.map(g => ({ tipo: 'blog', canale: 'blog', quando: (g.find(a => a.lingua === lp()) || g[0]).programmato_il, g })),
    ...postGruppi.map(p => ({ tipo: 'post', canale: p.canale, quando: p.programmato_il, p })),
    ...postGr.map(x => ({ tipo: 'gruppo', canale: 'gruppi', quando: x.dal, x })),
  ].sort((a, b) => (a.quando ? new Date(a.quando) : Infinity) - (b.quando ? new Date(b.quando) : Infinity))
  const perCanale = elementi.filter(e => filtro === 'tutti' || e.canale === filtro)
  const giorni = [...new Set(perCanale.map(e => chiaveGiorno(e.quando)))]
  const visibili = perCanale.filter(e => giorno === 'tutti' || chiaveGiorno(e.quando) === giorno)
  const perGiorno = Object.entries(visibili.reduce((acc, e) => { (acc[chiaveGiorno(e.quando)] ||= []).push(e); return acc }, {}))

  const aggiorna = useMutation({
    mutationFn: async ({ tabella, ids, stato, quando }) => {
      // Scartando si può dire perché: il motivo diventa esperienza di chi l'ha scritto (Direttore IA → Esperienza)
      let motivo = null
      if (stato === 'scartato') { motivo = window.prompt('Perché lo scarti? (facoltativo: il team impara dal motivo)'); if (motivo === null) return { stato: 'annullato' } }
      const { error } = await supabase.from('mkt_' + tabella).update({ stato }).in('id', ids)
      if (error) throw error
      if (motivo && motivo.trim()) await supabase.rpc('mkt_scarto_lezione', { p_tipo: { post_social: 'post', post_gruppi: 'post_gruppo', articoli_blog: 'articolo', campagne_email: 'newsletter' }[tabella] || 'post', p_id: ids[0], p_motivo: motivo.trim() })
      // Approvato dopo l'orario previsto: il sistema lo sposta al prossimo orario libero del calendario
      let nuovo = null
      if (stato !== 'scartato' && quando && new Date(quando) <= new Date()) {
        const col = tabella === 'post_gruppi' ? 'dal' : 'programmato_il'
        const { data } = await supabase.from('mkt_' + tabella).select(col).eq('id', ids[0]).maybeSingle()
        if (data?.[col] && data[col] !== quando) nuovo = data[col]
      }
      return { stato, nuovo }
    },
    onSuccess: ({ stato, nuovo }) => {
      if (stato === 'annullato') return
      if (nuovo) toast.success(`L'orario previsto era già passato: uscirà al prossimo orario disponibile, ${formatQuando(nuovo)}`, { duration: 8000 })
      else toast.success(stato === 'scartato' ? 'Scartato' : stato === 'da_pubblicare' ? 'Approvato: lo trovi in Gruppi e community → Da pubblicare' : 'Approvato: uscirà alla data prevista')
      ;['mkt-articoli', 'mkt-post', 'mkt-post-gruppi-attesa', 'mkt-post-gruppi', 'admin-contatori', 'admin-avvisi'].forEach(k => qc.invalidateQueries({ queryKey: [k] }))
    },
    onError: e => toast.error(e.message),
  })




  const RigaEmail = ({ c }) => (
          
            <div className="card p-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#fef3c7' }}><Mail className="w-5 h-5" style={{ color: '#b45309' }} /></div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Newsletter · {c.programmata_il ? formatQuando(c.programmata_il) : 'senza data'}{<Revisione s={sensibile} r={c.revisione} />}</p>
                <p className="font-semibold text-gray-900 truncate">{c.oggetto?.[lp()] || c.titolo}</p>
              </div>
              <Link to={`/dashboard/admin/marketing/email/${c.id}`} className="btn-primary text-xs px-3 py-2 shrink-0">Apri e approva</Link>
            </div>
  )
  const RigaBlog = ({ g }) => {

            const it = g.find(a => a.lingua === lp()) || g[0]
            return (
              <div className="card p-4 flex items-center gap-4">
                {it.copertina_url
                  ? <img src={it.copertina_url} alt="" className="w-14 h-10 rounded-lg object-cover shrink-0" />
                  : <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#8345201a' }}><FileText className="w-5 h-5" style={{ color: '#834520' }} /></div>}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Articolo · esce {formatQuando(it.programmato_il)}{<Revisione s={sensibile} r={(g.find(a => a.revisione) || {}).revisione} />}{<ImmagineIA s={(g.find(a => a.immagine_ia) || {}).immagine_ia} />}</p>
                  <p className="font-semibold text-gray-900 truncate">{it.titolo}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{g.map(a => LINGUE_CONTENUTI[a.lingua]).join('  ')}</p>
                </div>
                <Link to={`/dashboard/admin/blog/${it.id}`} className="btn-secondary text-xs px-3 py-2 shrink-0">Leggi</Link>
                {bloccato((g.find(a => a.revisione) || {}).revisione) ? <Rifallo /> : <button onClick={() => aggiorna.mutate({ tabella: 'articoli_blog', ids: g.map(a => a.id), stato: 'programmato', quando: it.programmato_il })} className="btn-primary text-xs px-3 py-2 shrink-0 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />Approva</button>}
              </div>
            )
  }
  const RigaPost = ({ p }) => {

            const c = CANALI[p.canale] || CANALI.facebook
            return (
              <div className="card p-4 flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: c.sfondo }}><c.icona className="w-5 h-5" style={{ color: c.colore }} /></div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{c.label} · {formatQuando(p.programmato_il)} · {p.lingue.length} lingue{p.rischio === 'basso' && approvaDaSola && <span title="Se nessuno lo approva, esce da solo all'orario (approvazione automatica dei contenuti a basso rischio)" className="ml-2 rounded-full bg-emerald-50 px-1.5 py-px text-[10px] font-medium normal-case tracking-normal text-emerald-700">basso rischio: esce anche se non lo approvi</span>}{<Revisione s={sensibile} r={p.revisione} />}{<ImmagineIA s={p.immagine_ia} />}</p>
                  <p className="text-sm text-gray-800 line-clamp-3 whitespace-pre-line">{p.testo}</p>
                </div>
                <GalleriaPost piccola immagini={p.immagini?.length ? p.immagini : [p.immagine_url]} />
                <div className="flex flex-col gap-1.5 shrink-0">
                  {bloccato(p.revisione) ? <Rifallo /> : <button onClick={() => aggiorna.mutate({ tabella: 'post_social', ids: p.ids, stato: 'programmato', quando: p.programmato_il })} className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />Approva</button>}
                  {['foto', 'carosello'].includes(p.stile) && <button onClick={() => setCambiaFoto(p)} className="btn-secondary text-xs px-3 py-2 inline-flex items-center gap-1"><ImageIcon className="w-3.5 h-3.5" />Cambia foto</button>}
                  <button onClick={() => aggiorna.mutate({ tabella: 'post_social', ids: p.ids, stato: 'scartato' })} className="text-xs text-gray-400 hover:text-red-600 inline-flex items-center justify-center gap-1"><X className="w-3.5 h-3.5" />Scarta</button>
                </div>
              </div>
            )
  }

  const RigaGruppo = ({ x }) => (
              <div className="card p-4 flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#ede9fe' }}><Users className="w-5 h-5" style={{ color: '#7c3aed' }} /></div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{PIATTAFORME[x.gruppo?.piattaforma] || 'Gruppo'} · {x.gruppo?.nome} · {LINGUE_GRUPPI[x.gruppo?.lingua] || x.gruppo?.lingua} · dal {formatQuando(x.dal)}{x.rischio === 'basso' && approvaDaSola && <span title="Se nessuno lo approva, esce da solo all'orario (approvazione automatica dei contenuti a basso rischio)" className="ml-2 rounded-full bg-emerald-50 px-1.5 py-px text-[10px] font-medium normal-case tracking-normal text-emerald-700">basso rischio: esce anche se non lo approvi</span>}{<Revisione s={sensibile} r={x.revisione} />}</p>
                  <p className="text-sm text-gray-800 line-clamp-3 whitespace-pre-line">{x.testo}</p>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  {bloccato(x.revisione) ? <Rifallo /> : <button onClick={() => aggiorna.mutate({ tabella: 'post_gruppi', ids: [x.id], stato: 'da_pubblicare', quando: x.dal })} className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />Approva</button>}
                  <button onClick={() => aggiorna.mutate({ tabella: 'post_gruppi', ids: [x.id], stato: 'scartato' })} className="text-xs text-gray-400 hover:text-red-600 inline-flex items-center justify-center gap-1"><X className="w-3.5 h-3.5" />Scarta</button>
                </div>
              </div>
  )

  const Scheda = ({ id, label, n }) => (
    <button onClick={() => setScheda(id)} className={`px-4 py-2 text-sm font-medium rounded-lg ${scheda === id ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-800'}`}>
      {label} <span className="ml-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{n}</span>
    </button>
  )

  return (
    <div className="space-y-6">
      {cambiaFoto && <ScegliFotoUnsplash postIds={cambiaFoto.ids} suggerimento={cambiaFoto.foto_cerca || ''} onScelta={() => qc.invalidateQueries()} onChiudi={() => setCambiaFoto(null)} />}
      {!incorporato && <>
        <PageHeader title={pubblico === 'secondo' ? 'Da approvare · Academy' : 'Da approvare'} subtitle={pubblico === 'secondo' ? 'Post, articoli, newsletter e post nei gruppi rivolti al pubblico Academy, da approvare uno per uno' : pubblico === 'tutti' ? 'Tutto quello che aspetta il tuo sì, per tutti e due i pubblici: post, articoli, newsletter scritte dall\'IA, post nei gruppi e frasi del giorno' : 'Tutto quello che aspetta il tuo sì: post, articoli, newsletter scritte dall\'IA, post nei gruppi e frasi del giorno'} />
        <div className="inline-flex gap-1 rounded-xl bg-gray-100 p-1">
          <Scheda id="contenuti" label="Da approvare" n={totContenuti + frasiDa.length} />
        </div>
      </>}

      {scheda === 'contenuti' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {filtri.map(f => (
              <button key={f.id} onClick={() => { setFiltro(f.id); setGiorno('tutti') }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm ${filtro === f.id ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400'}`}>
                {f.icona && <f.icona className="w-4 h-4" style={{ color: filtro === f.id ? '#fff' : f.colore }} />}
                {f.label}
                <span className={`rounded-full px-1.5 text-xs ${filtro === f.id ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>{f.n}</span>
              </button>
            ))}
            <select value={giorno} onChange={e => setGiorno(e.target.value)} className="input ml-auto w-auto py-1.5 text-sm">
              <option value="tutti">Tutte le date</option>
              {giorni.map(k => <option key={k} value={k}>{etichettaGiorno(k)} ({perCanale.filter(e => chiaveGiorno(e.quando) === k).length})</option>)}
            </select>
          </div>
          {filtro === 'frasi' && <FrasiDaApprovare />}
          {filtro === 'tutti' && frasiDa.length > 0 && (
            <button type="button" onClick={() => setFiltro('frasi')} className="card flex w-full items-center gap-3 p-4 text-left hover:shadow-md">
              <Quote className="h-5 w-5 text-teal-700" /><span className="flex-1 text-sm text-gray-700"><strong className="text-gray-900">{frasiDa.length} frasi del giorno</strong> da approvare, a blocchi di 25</span><span className="text-sm font-medium text-teal-700">Apri →</span>
            </button>
          )}
          {filtro !== 'frasi' && totContenuti > 0 && visibili.length === 0 && <div className="card p-6 text-center text-sm text-gray-500">Niente in attesa con questi filtri.</div>}
          {perGiorno.map(([k, lista]) => (
            <div key={k} className="space-y-3">
              <p className="pt-2 text-xs font-semibold uppercase tracking-wide capitalize" style={{ color: '#834520' }}>{etichettaGiorno(k)}</p>
              {lista.map(e => e.tipo === 'email' ? <RigaEmail key={'e' + e.c.id} c={e.c} /> : e.tipo === 'blog' ? <RigaBlog key={'b' + e.g[0].id} g={e.g} /> : e.tipo === 'gruppo' ? <RigaGruppo key={'g' + e.x.id} x={e.x} /> : <RigaPost key={'p' + e.p.id} p={e.p} />)}
            </div>
          ))}
          {totContenuti === 0 && !frasiDa.length && <div className="card p-6 text-center text-sm text-gray-500"><Hourglass className="mx-auto mb-2 h-6 w-6 text-gray-300" />Niente in attesa. Le prossime bozze arrivano con la preparazione settimanale dell'IA.</div>}

        </div>
      )}

    </div>
  )
}
