import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { FileText, Mail, Check, X, Download, Smartphone, Hourglass, Users, ImageIcon } from 'lucide-react'
import ScegliFotoUnsplash from '@/components/ScegliFotoUnsplash'
import { usaPubblico } from '@/components/admin/SchedeMarketing'
import { PIATTAFORME, LINGUE_GRUPPI } from '@/lib/gruppi'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { CANALI, LINGUE_CONTENUTI, fetchArticoliMkt, fetchPostSocial, formatQuando } from '@/lib/marketing'
import GalleriaPost from '@/components/admin/GalleriaPost'

export async function fetchCampagneDaApprovare() {
  const { data, error } = await supabase.from('campagne_email').select('id, titolo, oggetto, programmata_il, stato, created_at, destinatari').eq('stato', 'da_approvare').order('programmata_il', { ascending: true })
  if (error) throw error
  return data || []
}
export async function fetchListaAttesa() {
  const { data, error } = await supabase.from('lista_attesa_app').select('id, email, lingua, created_at').eq('app', 'vicina').order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

/** Marketing — tutto ciò che aspetta: contenuti da approvare e la lista d'attesa dell'app Vicina. */
export default function MarketingInAttesa({ incorporato = false }) {
  const [scheda, setScheda] = useState('contenuti')
  const [filtro, setFiltro] = useState('tutti')
  const [giorno, setGiorno] = useState('tutti')
  const [cambiaFoto, setCambiaFoto] = useState(null)
  const qc = useQueryClient()
  const pubblico = usaPubblico()
  const delPubblico = x => (x?.pubblico || 'clienti') === pubblico
  const { data: articoliTutti = [] } = useQuery({ queryKey: ['mkt-articoli'], queryFn: fetchArticoliMkt })
  const { data: postTutti = [] } = useQuery({ queryKey: ['mkt-post'], queryFn: fetchPostSocial })
  const { data: campagneTutte = [] } = useQuery({ queryKey: ['mkt-campagne-attesa'], queryFn: fetchCampagneDaApprovare })
  // Ogni pubblico vede solo i suoi contenuti
  const articoli = articoliTutti.filter(delPubblico)
  const post = postTutti.filter(delPubblico)
  const campagne = campagneTutte.filter(c => (c.destinatari === 'contatti_pro') === (pubblico === 'professionisti'))
  const { data: lista = [] } = useQuery({ queryKey: ['mkt-lista-attesa'], queryFn: fetchListaAttesa })
  const { data: postGrTutti = [] } = useQuery({
    queryKey: ['mkt-post-gruppi-attesa'],
    queryFn: async () => {
      const { data, error } = await supabase.from('post_gruppi').select('id, testo, link, dal, gruppo:gruppi_community(nome, lingua, piattaforma, pubblico)').eq('stato', 'da_approvare').order('dal')
      if (error) throw error
      return data || []
    },
  })

  const postGr = postGrTutti.filter(x => delPubblico(x.gruppo))
  const gruppi = Object.values(articoli.filter(a => a.stato === 'da_approvare')
    .reduce((acc, a) => { const k = a.gruppo_id || a.id; (acc[k] ||= []).push(a); return acc }, {}))
  const postGruppi = Object.values(post.filter(p => p.stato === 'da_approvare')
    .reduce((acc, p) => { const k = `${p.articolo_id}-${p.canale}-${p.programmato_il}`; (acc[k] ||= []).push(p); return acc }, {}))
    .map(g => ({ ...(g.find(p => p.lingua === 'it') || g[0]), ids: g.map(p => p.id), lingue: g.map(p => p.lingua) }))
    .sort((a, b) => new Date(a.programmato_il) - new Date(b.programmato_il))
  const totContenuti = gruppi.length + postGruppi.length + campagne.length + postGr.length
  const filtri = [
    { id: 'tutti', label: 'Tutti', n: totContenuti },
    { id: 'email', label: 'Email', icona: Mail, colore: '#b45309', n: campagne.length },
    { id: 'blog', label: 'Blog', icona: FileText, colore: '#ac4f61', n: gruppi.length },
    { id: 'gruppi', label: 'Gruppi', icona: Users, colore: '#7c3aed', n: postGr.length },
    ...Object.entries(CANALI).map(([id, c]) => ({ id, label: c.label, icona: c.icona, colore: c.colore, n: postGruppi.filter(p => p.canale === id).length })),
  ]
  const chiaveGiorno = iso => iso ? new Date(iso).toLocaleDateString('sv-SE') : 'senza'
  const etichettaGiorno = k => k === 'senza' ? 'Senza data' : new Date(k + 'T12:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })
  const elementi = [
    ...campagne.map(c => ({ tipo: 'email', canale: 'email', quando: c.programmata_il, c })),
    ...gruppi.map(g => ({ tipo: 'blog', canale: 'blog', quando: (g.find(a => a.lingua === 'it') || g[0]).programmato_il, g })),
    ...postGruppi.map(p => ({ tipo: 'post', canale: p.canale, quando: p.programmato_il, p })),
    ...postGr.map(x => ({ tipo: 'gruppo', canale: 'gruppi', quando: x.dal, x })),
  ].sort((a, b) => (a.quando ? new Date(a.quando) : Infinity) - (b.quando ? new Date(b.quando) : Infinity))
  const perCanale = elementi.filter(e => filtro === 'tutti' || e.canale === filtro)
  const giorni = [...new Set(perCanale.map(e => chiaveGiorno(e.quando)))]
  const visibili = perCanale.filter(e => giorno === 'tutti' || chiaveGiorno(e.quando) === giorno)
  const perGiorno = Object.entries(visibili.reduce((acc, e) => { (acc[chiaveGiorno(e.quando)] ||= []).push(e); return acc }, {}))

  const aggiorna = useMutation({
    mutationFn: async ({ tabella, ids, stato, quando }) => {
      const { error } = await supabase.from(tabella).update({ stato }).in('id', ids)
      if (error) throw error
      // Approvato dopo l'orario previsto: il sistema lo sposta al prossimo orario libero del calendario
      let nuovo = null
      if (stato !== 'scartato' && quando && new Date(quando) <= new Date()) {
        const col = tabella === 'post_gruppi' ? 'dal' : 'programmato_il'
        const { data } = await supabase.from(tabella).select(col).eq('id', ids[0]).maybeSingle()
        if (data?.[col] && data[col] !== quando) nuovo = data[col]
      }
      return { stato, nuovo }
    },
    onSuccess: ({ stato, nuovo }) => {
      if (nuovo) toast.success(`L'orario previsto era già passato: uscirà al prossimo orario disponibile, ${formatQuando(nuovo)}`, { duration: 8000 })
      else toast.success(stato === 'scartato' ? 'Scartato' : stato === 'da_pubblicare' ? 'Approvato: lo trovi in Gruppi e community → Da pubblicare' : 'Approvato: uscirà alla data prevista')
      ;['mkt-articoli', 'mkt-post', 'mkt-post-gruppi-attesa', 'mkt-post-gruppi', 'admin-contatori'].forEach(k => qc.invalidateQueries({ queryKey: [k] }))
    },
    onError: e => toast.error(e.message),
  })

  function scaricaCsv() {
    const righe = [['email', 'lingua', 'iscritta_il'], ...lista.map(r => [r.email, r.lingua, new Date(r.created_at).toISOString().slice(0, 10)])]
    const blob = new Blob([righe.map(r => r.join(';')).join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'lista-attesa-vicina.csv'; a.click()
  }

  const perLingua = lista.reduce((acc, r) => ({ ...acc, [r.lingua]: (acc[r.lingua] || 0) + 1 }), {})
  const settimana = lista.filter(r => Date.now() - new Date(r.created_at).getTime() < 7 * 864e5).length


  const RigaEmail = ({ c }) => (
          
            <div className="card p-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#fef3c7' }}><Mail className="w-5 h-5" style={{ color: '#b45309' }} /></div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Newsletter · {c.programmata_il ? formatQuando(c.programmata_il) : 'senza data'}</p>
                <p className="font-semibold text-gray-900 truncate">{c.oggetto?.it || c.titolo}</p>
              </div>
              <Link to={`/dashboard/admin/marketing/email/${c.id}`} className="btn-primary text-xs px-3 py-2 shrink-0">Apri e approva</Link>
            </div>
  )
  const RigaBlog = ({ g }) => {

            const it = g.find(a => a.lingua === 'it') || g[0]
            return (
              <div className="card p-4 flex items-center gap-4">
                {it.copertina_url
                  ? <img src={it.copertina_url} alt="" className="w-14 h-10 rounded-lg object-cover shrink-0" />
                  : <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#fce7eb' }}><FileText className="w-5 h-5" style={{ color: '#ac4f61' }} /></div>}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Articolo · esce {formatQuando(it.programmato_il)}</p>
                  <p className="font-semibold text-gray-900 truncate">{it.titolo}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{g.map(a => LINGUE_CONTENUTI[a.lingua]).join('  ')}</p>
                </div>
                <Link to={`/dashboard/admin/blog/${it.id}`} className="btn-secondary text-xs px-3 py-2 shrink-0">Leggi</Link>
                <button onClick={() => aggiorna.mutate({ tabella: 'articoli_blog', ids: g.map(a => a.id), stato: 'programmato', quando: it.programmato_il })} className="btn-primary text-xs px-3 py-2 shrink-0 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />Approva</button>
              </div>
            )
  }
  const RigaPost = ({ p }) => {

            const c = CANALI[p.canale] || CANALI.facebook
            return (
              <div className="card p-4 flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: c.sfondo }}><c.icona className="w-5 h-5" style={{ color: c.colore }} /></div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{c.label} · {formatQuando(p.programmato_il)} · {p.lingue.length} lingue</p>
                  <p className="text-sm text-gray-800 line-clamp-3 whitespace-pre-line">{p.testo}</p>
                </div>
                <GalleriaPost piccola immagini={p.immagini?.length ? p.immagini : [p.immagine_url]} />
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button onClick={() => aggiorna.mutate({ tabella: 'post_social', ids: p.ids, stato: 'programmato', quando: p.programmato_il })} className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />Approva</button>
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
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{PIATTAFORME[x.gruppo?.piattaforma] || 'Gruppo'} · {x.gruppo?.nome} · {LINGUE_GRUPPI[x.gruppo?.lingua] || x.gruppo?.lingua} · dal {formatQuando(x.dal)}</p>
                  <p className="text-sm text-gray-800 line-clamp-3 whitespace-pre-line">{x.testo}</p>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button onClick={() => aggiorna.mutate({ tabella: 'post_gruppi', ids: [x.id], stato: 'da_pubblicare', quando: x.dal })} className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />Approva</button>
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
        <PageHeader title={pubblico === 'professionisti' ? 'Da approvare · professionisti' : 'In attesa'} subtitle={pubblico === 'professionisti' ? 'Post, articoli, newsletter e post nei gruppi rivolti al’Academy, da approvare uno per uno' : "Contenuti che aspettano la tua approvazione e iscritte alla lista d'attesa dell'app"} />
        <div className="inline-flex gap-1 rounded-xl bg-gray-100 p-1">
          <Scheda id="contenuti" label="Da approvare" n={totContenuti} />
          {pubblico === 'clienti' && <Scheda id="vicina" label="Lista d'attesa Vicina" n={lista.length} />}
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
          {totContenuti > 0 && visibili.length === 0 && <div className="card p-6 text-center text-sm text-gray-500">Niente in attesa con questi filtri.</div>}
          {perGiorno.map(([k, lista]) => (
            <div key={k} className="space-y-3">
              <p className="pt-2 text-xs font-semibold uppercase tracking-wide capitalize" style={{ color: '#ac4f61' }}>{etichettaGiorno(k)}</p>
              {lista.map(e => e.tipo === 'email' ? <RigaEmail key={'e' + e.c.id} c={e.c} /> : e.tipo === 'blog' ? <RigaBlog key={'b' + e.g[0].id} g={e.g} /> : e.tipo === 'gruppo' ? <RigaGruppo key={'g' + e.x.id} x={e.x} /> : <RigaPost key={'p' + e.p.id} p={e.p} />)}
            </div>
          ))}
          {totContenuti === 0 && <div className="card p-6 text-center text-sm text-gray-500"><Hourglass className="mx-auto mb-2 h-6 w-6 text-gray-300" />Niente in attesa. Le prossime bozze arrivano lunedì.</div>}

        </div>
      )}

      {scheda === 'vicina' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="card p-5"><p className="text-sm text-gray-500">Iscritte in totale</p><p className="mt-2 text-2xl font-bold text-gray-900">{lista.length}</p></div>
            <div className="card p-5"><p className="text-sm text-gray-500">Ultimi 7 giorni</p><p className="mt-2 text-2xl font-bold text-gray-900">{settimana}</p></div>
            <div className="card p-5"><p className="text-sm text-gray-500">Per lingua</p><p className="mt-2 text-sm text-gray-800">{Object.entries(perLingua).map(([l, n]) => `${LINGUE_CONTENUTI[l] || l} ${n}`).join('   ') || '—'}</p></div>
          </div>
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
              <p className="text-sm font-semibold text-gray-900 inline-flex items-center gap-2"><Smartphone className="w-4 h-4" style={{ color: '#ac4f61' }} />Chi vuole essere avvisata all'uscita</p>
              <button onClick={scaricaCsv} disabled={!lista.length} className="btn-secondary text-xs px-3 py-2 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" />Scarica CSV</button>
            </div>
            {lista.length === 0 ? <p className="p-6 text-center text-sm text-gray-500">Ancora nessuna iscritta.</p> : (
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500"><tr><th className="px-5 py-2">Email</th><th className="px-5 py-2">Lingua</th><th className="px-5 py-2">Iscritta il</th></tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {lista.map(r => (
                    <tr key={r.id}><td className="px-5 py-2.5 text-gray-900">{r.email}</td><td className="px-5 py-2.5">{LINGUE_CONTENUTI[r.lingua] || r.lingua}</td><td className="px-5 py-2.5 text-gray-500">{new Date(r.created_at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
