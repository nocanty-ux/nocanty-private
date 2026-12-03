import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Sparkles, FileText, Mail, Lightbulb, Target } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { CANALI, LINGUE_CONTENUTI, formatQuando } from '@/lib/marketing'
import PianoSettimana from './PianoSettimana'

const OBIETTIVI_PRO = [
  { id: 'candidature', label: 'Candidature del’Academy', nota: 'quantl’Academy si candidano, e da quale contenuto arrivano' },
  { id: 'abbonamenti', label: 'Abbonamenti', nota: 'chi si iscrive all\'Academy' },
  { id: 'contatti', label: 'Contatti con consenso', nota: 'chi lascia l\'email per ricevere informazioni sull\'Academy' },
  { id: 'visite', label: 'Visite alla pagina per l’Academy', nota: 'quanti arrivano sulla pagina Academy' },
]
const BASE_PRO = { attivo: false, obiettivi: { candidature: 'alta', abbonamenti: 'alta', contatti: 'media', visite: 'media' }, limiti: { articoli: 1, newsletter: 1, post_giorno: 1, post_settimana: 2 }, note: '' }
const OBIETTIVI_CLIENTI = [
  { id: 'iscrizioni', label: 'Iscrizioni gratuite', nota: 'quante persone si iscrivono, e da quale contenuto arrivano' },
  { id: 'richieste', label: 'Messaggi dal sito', nota: 'chi scrive dal modulo contatti' },
  { id: 'visite', label: 'Visite da Google e dai social', nota: 'quante persone arrivano sul sito' },
  { id: 'consulenze', label: 'Consulenze e percorsi con Antonio', nota: 'vendite di consulenza e percorso' },
]
const PESI = { alta: 'Alta', media: 'Media', bassa: 'Bassa', no: 'Non conta' }
const BASE_CLIENTI = { attivo: false, obiettivi: { iscrizioni: 'alta', richieste: 'alta', visite: 'media', consulenze: 'media' }, limiti: { articoli: 2, newsletter: 1, post_giorno: 1 }, note: '' }

async function fetchImpostazioni(chiave, base) {
  const { data, error } = await supabase.from('impostazioni_sito').select('valore').eq('chiave', chiave).maybeSingle()
  if (error) throw error
  try { const v = JSON.parse(data?.valore || '{}'); return { ...base, ...v, obiettivi: { ...base.obiettivi, ...v.obiettivi }, limiti: { ...base.limiti, ...v.limiti } } } catch { return base }
}
async function fetchPiani(pubblico) {
  const { data, error } = await supabase.from('marketing_piani').select('*').eq('pubblico', pubblico).order('settimana', { ascending: false }).order('created_at', { ascending: false }).limit(8)
  if (error) throw error
  return data || []
}
async function fetchContenuti(pianoId) {
  if (!pianoId) return { articoli: [], post: [], newsletter: [] }
  const [a, p, n] = await Promise.all([
    supabase.from('articoli_blog').select('id, titolo, lingua, stato, programmato_il').eq('piano_id', pianoId),
    supabase.from('post_social').select('id, canale, lingua, stato, programmato_il, testo').eq('piano_id', pianoId),
    supabase.from('campagne_email').select('id, titolo, stato, programmata_il').eq('piano_id', pianoId),
  ])
  for (const r of [a, p, n]) if (r.error) throw r.error
  return { articoli: a.data || [], post: p.data || [], newsletter: n.data || [] }
}
async function fetchNumeri() {
  const { data, error } = await supabase.rpc('marketing_numeri_settimane', { p_settimane: 8 })
  if (error) throw error
  return data || []
}

const giorno = d => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })

/** Marketing automatico IA: l'IA propone il piano della settimana in base agli obiettivi e ai risultati; tu approvi. */
export default function MarketingIA({ pubblico = 'clienti' }) {
  const pro = pubblico === 'professionisti'
  const CHIAVE = pro ? 'marketing_ia_pro' : 'marketing_ia'
  const BASE = pro ? BASE_PRO : BASE_CLIENTI
  const OBIETTIVI = pro ? OBIETTIVI_PRO : OBIETTIVI_CLIENTI
  const qc = useQueryClient()
  const { data: imp } = useQuery({ queryKey: ['mkt-ia', CHIAVE], queryFn: () => fetchImpostazioni(CHIAVE, BASE) })
  const { data: piani = [] } = useQuery({ queryKey: ['mkt-ia-piani', pubblico], queryFn: () => fetchPiani(pubblico) })
  const { data: numeri = [] } = useQuery({ queryKey: ['mkt-ia-numeri'], queryFn: fetchNumeri })
  const [v, setV] = useState(BASE)
  useEffect(() => { if (imp) setV(imp) }, [imp])
  const piano = piani[0]
  const { data: cont = { articoli: [], post: [], newsletter: [] } } = useQuery({ queryKey: ['mkt-ia-cont', piano?.id], queryFn: () => fetchContenuti(piano?.id), enabled: !!piano })

  const salva = useMutation({
    mutationFn: async nuovo => {
      const { error } = await supabase.from('impostazioni_sito').upsert({ chiave: CHIAVE, valore: JSON.stringify(nuovo), aggiornato_il: new Date().toISOString() })
      if (error) throw error
      return nuovo
    },
    onSuccess: n => { qc.setQueryData(['mkt-ia', CHIAVE], n); toast.success(n.attivo === imp?.attivo ? 'Salvato' : n.attivo ? 'Ora decide l\'IA: il primo piano arriva lunedì' : 'Ora decidi tu: l\'IA segue il tuo calendario') },
    onError: e => toast.error(e.message),
  })
  const imposta = (campo, valore) => setV(x => ({ ...x, [campo]: valore }))
  const COLONNE_NUMERI = pro
    ? [['contatti_professionisti', 'Contatti'], ['iscrizioni_professionisti', 'Candidature'], ['abbonamenti_nuovi', 'Abbonamenti'], ['usciti', 'Contenuti usciti']]
    : [['iscrizioni', 'Iscrizioni'], ['richieste', 'Richieste'], ['visite', 'Visite'], ['consulenze', 'Consulenze'], ['usciti', 'Contenuti usciti']]

  return (
    <div className="space-y-6">
      <PageHeader title={pro ? 'Marketing automatico prof IA' : 'Marketing automatico IA'} subtitle={pro
        ? "Il marketing per l’Academy. Ogni venerdì l'IA scrive post, articoli e newsletter per loro. Tu approvi."
        : "Ogni venerdì l'IA scrive articoli, post e newsletter della settimana. Tu approvi. Con l'interruttore scegli chi decide giorni e orari."} />

      {/* Interruttore */}
      <div className={`card p-5 flex flex-wrap items-center gap-4 ${v.attivo ? 'ring-2 ring-emerald-500/40' : ''}`}>
        <div className="w-11 h-11 rounded-full flex items-center justify-center" style={{ backgroundColor: v.attivo ? '#dcfce7' : '#f3f4f6' }}>
          <Sparkles className="w-5 h-5" style={{ color: v.attivo ? '#15803d' : '#9ca3af' }} />
        </div>
        <div className="flex-1 min-w-[220px]">
          <p className="font-semibold text-gray-900">{v.attivo ? 'Decide l\'IA' : 'Decidi tu'}</p>
          <p className="text-sm text-gray-500">{v.attivo
            ? `L'IA legge i risultati e sceglie argomenti, canali, giorni e orari per arrivare agli obiettivi, negli orari liberi del calendario unico. Il piano arriva il lunedì alle 6:37. Ogni contenuto lo approvi tu.`
            : `L'IA scrive i contenuti negli orari del calendario segnati ${pro ? 'Academy' : 'Imprenditori'}. Ogni contenuto lo approvi tu; le tue cose le aggiungi da Contenuti.`}</p>
        </div>
        <button type="button" role="switch" aria-checked={v.attivo} disabled={salva.isPending}
          onClick={() => { const n = { ...v, attivo: !v.attivo }; setV(n); salva.mutate(n) }}
          className={`relative h-8 w-14 rounded-full transition-colors ${v.attivo ? 'bg-emerald-600' : 'bg-gray-300'}`}>
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${v.attivo ? 'left-7' : 'left-1'}`} />
          <span className="sr-only">Accendi o spegni</span>
        </button>
      </div>

      {/* Spento: il calendario lo decidi tu */}
      {/* Un solo calendario per imprenditori e Academy: così due post non escono insieme sullo stesso social */}
      <PianoSettimana evidenzia={pubblico} />

      {/* Piano della settimana */}
      {v.attivo && <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-gray-900">Piano della settimana</h2>
          {piano && <span className="text-xs text-gray-500">settimana del {giorno(piano.settimana)}</span>}
        </div>
        {!piano && <div className="card p-6 text-center text-sm text-gray-500">Il primo piano arriva lunedì mattina.</div>}
        {piano && (
          <div className="card p-5 space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl bg-amber-50 p-4">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-800"><Lightbulb className="w-4 h-4" />Cosa ha imparato</p>
                <p className="mt-2 whitespace-pre-line text-sm text-gray-800">{piano.analisi}</p>
              </div>
              <div className="rounded-xl bg-rose-50 p-4">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-bordeaux-700"><Target className="w-4 h-4" />Cosa prova questa settimana</p>
                <p className="mt-2 whitespace-pre-line text-sm text-gray-800">{piano.strategia}</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-gray-500"><th className="py-2 pr-3">Quando</th><th className="py-2 pr-3">Dove</th><th className="py-2 pr-3">Argomento</th><th className="py-2">Perché</th></tr></thead>
                <tbody>
                  {(piano.voci || []).map((x, i) => {
                    const c = CANALI[x.canale]
                    const Icona = c?.icona || (x.tipo === 'newsletter' ? Mail : FileText)
                    return (
                      <tr key={i} className="border-t border-gray-100 align-top">
                        <td className="py-2.5 pr-3 whitespace-nowrap text-gray-800">{formatQuando(x.quando)}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap"><span className="inline-flex items-center gap-1.5"><Icona className="w-4 h-4" style={{ color: c?.colore || '#ac4f61' }} />{c?.label || (x.tipo === 'newsletter' ? 'Newsletter' : 'Blog')}{x.lingua && <span className="text-xs text-gray-400">{LINGUE_CONTENUTI[x.lingua] || x.lingua}</span>}</span></td>
                        <td className="py-2.5 pr-3 font-medium text-gray-900">{x.argomento}</td>
                        <td className="py-2.5 text-gray-600">{x.motivo}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="border-t border-gray-100 pt-4 text-sm text-gray-500">{cont.articoli.length} versioni di articoli · {cont.post.length} post · {cont.newsletter.length} newsletter scritti per questo piano: li approvi uno per uno in Contenuti.</p>
          </div>
        )}
      </div>}

      {/* I contenuti si approvano in un posto solo: Contenuti → Da approvare */}
      <Link to={pro ? '/dashboard/admin/marketing/pro/in-attesa' : '/dashboard/admin/marketing/in-attesa'} className="card p-4 flex items-center gap-3 hover:shadow-md transition-shadow">
        <FileText className="w-5 h-5" style={{ color: '#ac4f61' }} />
        <span className="flex-1 text-sm text-gray-700">I contenuti scritti dall'IA (e i tuoi) si approvano uno per uno in <strong>Contenuti → {pro ? 'Academy' : 'Imprenditori'} → Da approvare</strong>.</span>
        <span className="text-sm font-medium" style={{ color: '#ac4f61' }}>Apri →</span>
      </Link>

      {/* Obiettivi e limiti */}
      {v.attivo && <>
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="card p-5 space-y-3 lg:col-span-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Obiettivi</h2>
            <p className="text-xs text-gray-500">L'IA sceglie argomenti, canali e orari per far crescere questi numeri, e li ricontrolla ogni venerdì.</p>
          </div>
          {OBIETTIVI.map(o => (
            <div key={o.id} className="flex items-center gap-3 border-t border-gray-100 pt-3">
              <div className="flex-1"><p className="text-sm font-medium text-gray-900">{o.label}</p><p className="text-xs text-gray-500">{o.nota}</p></div>
              <select className="input !w-32 text-sm" value={v.obiettivi[o.id]} onChange={e => imposta('obiettivi', { ...v.obiettivi, [o.id]: e.target.value })}>
                {Object.entries(PESI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
          ))}
          <div className="border-t border-gray-100 pt-3">
            <p className="text-sm font-medium text-gray-900">Indicazioni per l'IA</p>
            <p className="text-xs text-gray-500 mb-1.5">Facoltative. Per esempio: {pro ? '«questo mese puntiamo su chi ha già un\'attività da rilanciare».' : '«questo mese puntiamo su chi ha un\'idea ma non ha ancora iniziato».'}</p>
            <textarea className="input min-h-[80px] text-sm" value={v.note || ''} onChange={e => imposta('note', e.target.value)} />
          </div>
        </div>
        <div className="card p-5 space-y-3 lg:col-span-2">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Quanto al massimo</h2>
            <p className="text-xs text-gray-500">L'IA decide quanto e quando pubblicare, senza superare questi limiti.</p>
          </div>
          {[['articoli', 'Articoli a settimana', 0, 5], ['newsletter', pro ? 'Newsletter ogni 2 settimane' : 'Newsletter a settimana', 0, 1], ...(pro ? [['post_settimana', 'Post a settimana per canale', 0, 7]] : [])].map(([k, l, min, max]) => (
            <div key={k} className="flex items-center gap-3 border-t border-gray-100 pt-3">
              <p className="flex-1 text-sm text-gray-900">{l}</p>
              <input type="number" min={min} max={max} className="input !w-20 text-sm text-center" value={v.limiti[k]}
                onChange={e => imposta('limiti', { ...v.limiti, [k]: Math.max(min, Math.min(max, Number(e.target.value) || 0)) })} />
            </div>
          ))}
          <p className="border-t border-gray-100 pt-3 text-sm font-medium text-gray-900">Post al giorno, social per social</p>
          {[['facebook', 'Facebook'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['tiktok', 'TikTok']].map(([k, l]) => {
            const val = v.limiti.post_canale?.[k] ?? v.limiti.post_giorno ?? 1
            return (
              <div key={k} className="flex items-center gap-3 border-t border-gray-100 pt-3">
                <p className="flex-1 text-sm text-gray-900">{l}</p>
                <input type="number" min={0} max={5} className="input !w-20 text-sm text-center" value={val}
                  onChange={e => { const pc = { facebook: 1, instagram: 1, linkedin: 1, tiktok: 1, ...(v.limiti.post_canale || {}), [k]: Math.max(0, Math.min(5, Number(e.target.value) || 0)) }; imposta('limiti', { ...v.limiti, post_canale: pc, post_giorno: Math.max(...Object.values(pc)) }) }} />
              </div>
            )
          })}
          <p className="text-xs text-gray-400 border-t border-gray-100 pt-3">0 = nessun post su quel social. I post vanno solo sui canali collegati in Impostazioni → Canali social.{pro && ' L’Academy pubblica meno: al massimo la metà dei post degli Imprenditori, e mai a meno di 2 ore da un post per gli Imprenditori.'}</p>
        </div>
      </div>
      <button onClick={() => salva.mutate(v)} disabled={salva.isPending} className="btn-primary">Salva obiettivi e limiti</button>
      </>}

      {/* Risultati */}
      <div className="card p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Settimana per settimana</h2>
          <p className="text-xs text-gray-500">Gli stessi numeri che l'IA legge ogni venerdì per correggere il piano.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-gray-500"><th className="py-2 pr-3">Settimana</th>{COLONNE_NUMERI.map(([, l]) => <th key={l} className="py-2 pr-3 text-right">{l}</th>)}<th className="py-2">Chi ha deciso</th></tr></thead>
            <tbody>
              {numeri.map(n => {
                const p = piani.find(x => x.settimana === n.settimana)
                return (
                  <tr key={n.settimana} className="border-t border-gray-100">
                    <td className="py-2 pr-3 text-gray-800">dal {giorno(n.settimana)}</td>
                    {COLONNE_NUMERI.map(([k]) => <td key={k} className="py-2 pr-3 text-right tabular-nums text-gray-900">{Number(n[k] || 0).toLocaleString('it-IT')}</td>)}
                    <td className="py-2 text-xs text-gray-500">{p ? 'deciso dall\'IA' : 'calendario'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
