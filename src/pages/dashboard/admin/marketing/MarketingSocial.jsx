import { useEffect, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, X, Pencil, ExternalLink, AlertTriangle, ImageIcon, Trophy, FlaskConical } from 'lucide-react'
import { useAutomatico } from '@/components/admin/InterruttoreSteadyPost'
import ScegliFotoUnsplash from '@/components/ScegliFotoUnsplash'
import { usePubblico } from '@/components/admin/SchedeMarketing'
import { supabase } from '@/lib/supabase'
import { perCampo, daCampo, prossimaVolta, fusoDiverso, etichettaFuso } from '@/lib/fuso'
import { useApprovazioneAutomatica } from '@/components/admin/ApprovazioneAutomatica'
import { PageHeader, EmptyState } from '@/components/shared'
import { CANALI, LINGUE_CONTENUTI, STATI_MKT, fetchPostSocial, formatQuando } from '@/lib/marketing'
import { useLingueAttive, lp } from '@/lib/lingue'
import GalleriaPost from '@/components/admin/GalleriaPost'

/** Post social: anteprima come apparirà su ogni canale, approvazione e modifica. */
export default function MarketingSocial() {
  const { data: approvaDaSola = false } = useApprovazioneAutomatica()
  const lingueAttive = useLingueAttive()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const canale = params.get('canale') || 'tutti'
  const stato = params.get('stato') || 'tutti'
  const [lingua, setLingua] = useState(lp())
  const navigate = useNavigate()
  // Le lingue arrivano dal database dopo il primo render: se quella scelta non è attiva si passa alla principale
  useEffect(() => { if (!lingueAttive.includes(lingua)) setLingua(lingueAttive[0]) }, [lingueAttive.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  const [inModifica, setInModifica] = useState(null)
  const [testo, setTesto] = useState('')
  // Orario del post: si può spostare a mano anche in automatico (l'IA non lo rimette dov'era)
  const [quando, setQuando] = useState('')
  // Orari migliori imparati da SteadyPost: in Manuale si suggeriscono quando sposti un post
  const { data: automatico = false } = useAutomatico()
  const { data: orari = {} } = useQuery({ queryKey: ['mkt-orari-migliori'], queryFn: async () => (await supabase.rpc('mkt_orari_migliori')).data || {} })
  const GG = ['', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom']
  // Prossima volta che cade quel giorno (1 = lunedì) a quell'ora, nel fuso del cliente, in formato per il campo data e ora
  const prossima = prossimaVolta
  const aLocale = perCampo
  const [cambiaFoto, setCambiaFoto] = useState(null)

  const { data: post = [], isLoading } = useQuery({ queryKey: ['mkt-post'], queryFn: fetchPostSocial })
  const pubblico = usePubblico()
  const lista = post.filter(p => (p.pubblico || 'principale') === pubblico && (canale === 'tutti' || p.canale === canale) && (stato === 'tutti' || p.stato === stato) && p.lingua === lingua)

  const aggiorna = useMutation({
    mutationFn: async ({ id, campi }) => {
      const { error } = await supabase.from('mkt_post_social').update(campi).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['mkt-post'] }); setInModifica(null) },
    onError: e => toast.error(e.message),
  })

  // Arrivo da un avviso (?post=id): lingua giusta, filtri tolti, scorre fino al post e lo evidenzia
  const daAprire = params.get('post')
  useEffect(() => {
    if (!daAprire || !post.length) return
    const p = post.find(x => x.id === daAprire)
    if (!p) return
    // Post dell'altro pubblico (link dagli Allarmi o dagli avvisi): si apre la sua pagina
    if ((p.pubblico || 'principale') !== pubblico) { navigate(`/dashboard/admin/marketing/${p.pubblico === 'secondo' ? 'secondo/' : ''}social?post=${p.id}`, { replace: true }); return }
    if (p.lingua !== lingua) { setLingua(p.lingua); return }
    if (canale !== 'tutti' || stato !== 'tutti') { const q = new URLSearchParams(params); q.delete('canale'); q.delete('stato'); setParams(q, { replace: true }); return }
    const el = document.getElementById('post-' + daAprire)
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('ring-2', 'ring-amber-400'); setTimeout(() => el.classList.remove('ring-2', 'ring-amber-400'), 4000) }
  }, [daAprire, post.length, lingua, canale, stato, pubblico])

  const imposta = (k, v) => { const p = new URLSearchParams(params); v === 'tutti' ? p.delete(k) : p.set(k, v); setParams(p) }
  const conta = s => post.filter(p => (p.pubblico || 'principale') === pubblico && p.stato === s && p.lingua === lingua).length

  return (
    <div className="space-y-5">
      {cambiaFoto && <ScegliFotoUnsplash postIds={post.filter(x => x.piano_id === cambiaFoto.piano_id && x.canale === cambiaFoto.canale && x.programmato_il === cambiaFoto.programmato_il).map(x => x.id)} suggerimento={cambiaFoto.foto_cerca || ''} onScelta={() => qc.invalidateQueries({ queryKey: ['mkt-post'] })} onChiudi={() => setCambiaFoto(null)} />}
      <PageHeader title={pubblico === 'secondo' ? 'Post social · Academy' : 'Post social'} subtitle={pubblico === 'secondo' ? 'I post rivolti al pubblico Academy. Escono solo quelli approvati.' : 'Ogni articolo diventa più post, distribuiti nei giorni seguenti. Escono solo quelli approvati.'} />

      <div className="flex flex-wrap items-center gap-2">
        {['tutti', ...Object.keys(CANALI)].map(k => {
          const c = CANALI[k]
          return (
            <button key={k} onClick={() => imposta('canale', k)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm border transition-colors ${canale === k ? 'text-white border-transparent' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`}
              style={canale === k ? { backgroundColor: c?.colore || '#834520' } : {}}>
              {c && <c.icona className="w-3.5 h-3.5" />}{c ? c.label : 'Tutti i canali'}
            </button>
          )
        })}
        <span className="mx-1 h-6 w-px bg-gray-200" />
        <select className="input w-auto py-1.5 text-sm" value={stato} onChange={e => imposta('stato', e.target.value)}>
          <option value="tutti">Tutti gli stati</option>
          {['da_approvare', 'programmato', 'pubblicato', 'errore'].map(s => <option key={s} value={s}>{STATI_MKT[s].label} ({conta(s)})</option>)}
        </select>
        <select className="input w-auto py-1.5 text-sm" value={lingua} onChange={e => setLingua(e.target.value)}>
          {lingueAttive.map(k => <option key={k} value={k}>{LINGUE_CONTENUTI[k]}</option>)}
        </select>
      </div>

      {isLoading ? <div className="card p-8 text-center text-gray-400">Caricamento...</div>
        : lista.length === 0 ? <div className="card"><EmptyState title="Nessun post" description="Con questi filtri non c'è niente." /></div>
          : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {lista.map(p => {
                const c = CANALI[p.canale]
                const st = STATI_MKT[p.stato]
                const modifica = inModifica === p.id
                return (
                  <div key={p.id} id={`post-${p.id}`} className="card overflow-hidden flex flex-col transition-shadow">
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100" style={{ backgroundColor: c.sfondo }}>
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: c.colore }}><c.icona className="w-4 h-4" />{c.label}</span>
                      <span className={`badge ${st.badge}`}>{st.label}</span>
                    </div>
                    {/* Anteprima stile social */}
                    <div className="p-4 flex-1">
                      <div className="flex items-center gap-2">
                        <img src="/logo.png" alt="" className="w-8 h-8 rounded-full object-contain bg-white ring-1 ring-gray-100" />
                        <div><p className="text-sm font-semibold text-gray-900 leading-tight">Nocanty</p><p className="text-[11px] text-gray-400">{formatQuando(p.programmato_il)}{p.prova && <span title="SteadyPost prova questo orario per imparare quando i post funzionano meglio" className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-indigo-50 px-1.5 py-px text-[10px] font-medium text-indigo-700"><FlaskConical className="h-2.5 w-2.5" />orario in prova</span>}{p.stato === 'da_approvare' && p.rischio === 'basso' && approvaDaSola && <span title="Se nessuno lo approva, esce da solo all'orario (approvazione automatica dei post a basso rischio)" className="ml-1.5 inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-px text-[10px] font-medium text-emerald-700">basso rischio</span>}{p.approvato_auto && <span title="Nessuno l'aveva approvato: è uscito da solo perché a basso rischio" className="ml-1.5 inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-px text-[10px] font-medium text-emerald-700">approvato in automatico</span>}</p></div>
                      </div>
                      {modifica && <label className="mt-3 block text-xs font-medium text-gray-500">Esce il
                        <input type="datetime-local" className="input mt-1 text-sm" value={quando} onChange={e => setQuando(e.target.value)} />{fusoDiverso && <span className="mt-0.5 block text-[11px] text-gray-400">{etichettaFuso}</span>}</label>}
                      {modifica && !automatico && (orari[`${p.canale}:${p.pubblico || 'principale'}`]?.migliori || []).length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-gray-400">Orari migliori:</span>
                          {orari[`${p.canale}:${p.pubblico || 'principale'}`].migliori.map((m, i) => (
                            <button key={i} type="button" onClick={() => setQuando(prossima(m.giorno, m.ora))}
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100">
                              <Trophy className="h-3 w-3" />{GG[m.giorno]} {m.ora}
                            </button>
                          ))}
                        </div>
                      )}
                      {modifica
                        ? <textarea className="input mt-3 min-h-[140px] text-sm" value={testo} onChange={e => setTesto(e.target.value)} />
                        : <p className="mt-3 text-sm text-gray-800 whitespace-pre-line line-clamp-6">{p.testo}</p>}
                      <GalleriaPost immagini={p.immagini?.length ? p.immagini : [p.immagine_url]} />
                      {p.errore && <p className="mt-3 flex items-start gap-1.5 text-xs text-red-600"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{p.errore}</p>}
                    </div>
                    <div className="px-4 py-3 border-t border-gray-100 flex items-center gap-2">
                      {modifica ? (
                        <>
                          <button onClick={() => aggiorna.mutate({ id: p.id, campi: { testo, ...(quando ? { programmato_il: daCampo(quando) } : {}) } })} className="btn-primary text-xs px-3 py-2">Salva</button>
                          <button onClick={() => setInModifica(null)} className="btn-secondary text-xs px-3 py-2">Annulla</button>
                        </>
                      ) : p.stato === 'pubblicato' ? (
                        p.link_esterno && <a href={p.link_esterno} target="_blank" rel="noopener noreferrer" className="btn-secondary text-xs px-3 py-2 inline-flex items-center gap-1"><ExternalLink className="w-3.5 h-3.5" />Apri il post</a>
                      ) : (
                        <>
                          {p.stato !== 'programmato' && <button onClick={() => aggiorna.mutate({ id: p.id, campi: { stato: 'programmato', errore: null } })} className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />{p.stato === 'errore' ? 'Riprova' : 'Approva'}</button>}
                          <button onClick={() => { setInModifica(p.id); setTesto(p.testo); setQuando(aLocale(p.programmato_il)) }} className="btn-secondary text-xs px-3 py-2 inline-flex items-center gap-1"><Pencil className="w-3.5 h-3.5" />Modifica</button>
                          {['foto', 'carosello'].includes(p.stile) && <button onClick={() => setCambiaFoto(p)} className="btn-secondary text-xs px-3 py-2 inline-flex items-center gap-1"><ImageIcon className="w-3.5 h-3.5" />Cambia foto</button>}
                          <button onClick={() => aggiorna.mutate({ id: p.id, campi: { stato: 'scartato' } })} className="ml-auto text-xs text-gray-400 hover:text-red-600 inline-flex items-center gap-1"><X className="w-3.5 h-3.5" />Scarta</button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
    </div>
  )
}
