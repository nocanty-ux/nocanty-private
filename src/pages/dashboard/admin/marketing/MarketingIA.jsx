import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Sparkles, FileText, Target, List, CalendarDays, ArrowRight, Plus, Mail, Share2, Megaphone } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { LINGUE_CONTENUTI, formatQuando } from '@/lib/marketing'
import LogoSocial, { nomeDove } from '@/components/admin/LogoSocial'
import CalendarioSettimana from './CalendarioSettimana'
import PianoSettimana from './PianoSettimana'
import AgenteIA from './AgenteIA'
import NuovoPost from '@/components/admin/NuovoPost'
import { usePubblico } from '@/components/admin/SchedeMarketing'
import { useAggiunte } from '@/lib/aggiunte'

const OBIETTIVI_PRO = [
  { id: 'iscrizioni', label: 'Iscrizioni al prodotto', nota: 'quante persone del pubblico Academy si iscrivono, e da quale contenuto arrivano' },
  { id: 'vendite', label: 'Paganti', nota: 'chi del pubblico Academy diventa cliente pagante (serve l’aggancio al prodotto)' },
  { id: 'contatti', label: 'Contatti con consenso', nota: 'chi lascia l\'email per ricevere informazioni sul pubblico Academy' },
  { id: 'visite', label: 'Visite alla pagina per il pubblico Academy', nota: 'quanti arrivano sulla pagina Academy' },
]
const BASE_PRO = { attivo: false, obiettivi: { iscrizioni: 'alta', vendite: 'alta', contatti: 'media', visite: 'media' }, limiti: { articoli: 1, newsletter: 1, post_giorno: 1, post_settimana: 2 }, note: '' }
const OBIETTIVI_CLIENTI = [
  { id: 'iscrizioni', label: 'Iscrizioni gratuite', nota: 'quante persone si iscrivono, e da quale contenuto arrivano' },
  { id: 'richieste', label: 'Messaggi dal sito', nota: 'chi scrive dal modulo contatti' },
  { id: 'visite', label: 'Visite da Google e dai social', nota: 'quante persone arrivano sul sito' },
  { id: 'vendite', label: 'Vendite', nota: 'chi paga il prodotto (serve l’aggancio al prodotto)' },
]
const PESI = { alta: 'Alta', media: 'Media', bassa: 'Bassa', no: 'Non conta' }
const BASE_CLIENTI = { attivo: false, obiettivi: { iscrizioni: 'alta', richieste: 'alta', visite: 'media', vendite: 'media' }, limiti: { articoli: 2, newsletter: 1, post_giorno: 1 }, note: '' }

async function fetchImpostazioni(chiave, base) {
  const { data, error } = await supabase.from('mkt_impostazioni').select('valore').eq('chiave', chiave).maybeSingle()
  if (error) throw error
  try { const v = JSON.parse(data?.valore || '{}'); return { ...base, ...v, obiettivi: { ...base.obiettivi, ...v.obiettivi }, limiti: { ...base.limiti, ...v.limiti } } } catch { return base }
}
async function fetchPiani(pubblico) {
  const { data, error } = await supabase.from('mkt_marketing_piani').select('*').eq('pubblico', pubblico).order('settimana', { ascending: false }).order('created_at', { ascending: false }).limit(8)
  if (error) throw error
  return data || []
}
async function fetchContenuti(pianoId) {
  if (!pianoId) return { articoli: [], post: [], newsletter: [] }
  const [a, p, n] = await Promise.all([
    supabase.from('mkt_articoli_blog').select('id, titolo, lingua, stato, programmato_il').eq('piano_id', pianoId),
    supabase.from('mkt_post_social').select('id, canale, lingua, stato, programmato_il, testo').eq('piano_id', pianoId),
    supabase.from('mkt_campagne_email').select('id, titolo, stato, programmata_il').eq('piano_id', pianoId),
  ])
  for (const r of [a, p, n]) if (r.error) throw r.error
  return { articoli: a.data || [], post: p.data || [], newsletter: n.data || [] }
}
async function fetchNumeri() {
  const { data, error } = await supabase.rpc('mkt_numeri_settimane', { p_settimane: 8 })
  if (error) throw error
  return data || []
}

const giorno = d => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })

/** Marketing SteadyPost (1.5.0): una pagina per ogni passo, con gli stessi dati.
 *  pagina «obiettivi»: modalità, obiettivi e priorità, limiti, numeri settimana per settimana;
 *  pagina «calendario»: il calendario unico (contenuti veri, logo e stato), il piano dell'IA, gli orari fissi in Manuale, i contenuti nuovi;
 *  pagina «agente»: l'agente IA (lavoro, ruoli, regole fisse, istruzioni, percorso).
 *  Il pubblico viene dalla pagina (?p=secondo, ?p=tutti nel calendario). */
export default function MarketingIA({ pagina = 'obiettivi', parte = 'team' }) {
  const pubblicoPagina = usePubblico()
  const conSecondo = (useAggiunte() || []).includes('secondo_pubblico')
  const tutti = pagina === 'calendario' && conSecondo && pubblicoPagina === 'tutti'
  const pubblico = !conSecondo || pubblicoPagina === 'tutti' ? 'principale' : pubblicoPagina
  const pro = pubblico === 'secondo'
  const CHIAVE = pro ? 'marketing_ia_pro' : 'marketing_ia'
  const BASE = pro ? BASE_PRO : BASE_CLIENTI
  const OBIETTIVI = pro ? OBIETTIVI_PRO : OBIETTIVI_CLIENTI
  const aggiunte = useAggiunte() || []
  const qc = useQueryClient()
  const { data: imp } = useQuery({ queryKey: ['mkt-ia', CHIAVE], queryFn: () => fetchImpostazioni(CHIAVE, BASE) })
  const { data: piani = [] } = useQuery({ queryKey: ['mkt-ia-piani', pubblico], queryFn: () => fetchPiani(pubblico) })
  const { data: numeri = [] } = useQuery({ queryKey: ['mkt-ia-numeri'], queryFn: fetchNumeri })
  const [v, setV] = useState(BASE)
  const [nuovoPost, setNuovoPost] = useState(false)
  // Vista del piano: Calendario o Elenco (il piano dell'IA); si ricorda l'ultima scelta
  const [vista, setVistaStato] = useState(() => { try { return localStorage.getItem('mkt-vista-piano') || 'calendario' } catch { return 'calendario' } })
  const setVista = x => { setVistaStato(x); try { localStorage.setItem('mkt-vista-piano', x) } catch { /* senza memoria del browser vale per questa visita */ } }
  useEffect(() => { if (imp) setV(imp) }, [imp])
  const piano = piani[0]
  const { data: cont = { articoli: [], post: [], newsletter: [] } } = useQuery({ queryKey: ['mkt-ia-cont', piano?.id], queryFn: () => fetchContenuti(piano?.id), enabled: !!piano && pagina === 'calendario' })

  const salva = useMutation({
    mutationFn: async modificato => {
      // si salvano solo i campi cambiati qui, sopra il valore attuale del database:
      // così non si perdono una regola approvata in Chat con «Sì» o l'interruttore cambiato nel frattempo
      const { data: ora } = await supabase.from('mkt_impostazioni').select('valore').eq('chiave', CHIAVE).maybeSingle()
      let attuale = {}
      try { attuale = JSON.parse(ora?.valore || '{}') || {} } catch { attuale = {} }
      const nuovo = { ...attuale }
      for (const k of Object.keys(modificato)) if (JSON.stringify(modificato[k]) !== JSON.stringify(imp?.[k])) nuovo[k] = modificato[k]
      const { error } = await supabase.from('mkt_impostazioni').upsert({ chiave: CHIAVE, valore: JSON.stringify(nuovo), aggiornato_il: new Date().toISOString() })
      if (error) throw error
      return { ...BASE, ...nuovo }
    },
    onSuccess: n => { qc.setQueryData(['mkt-ia', CHIAVE], n); qc.invalidateQueries({ queryKey: ['steadypost-automatico'] }); toast.success('Salvato') },
    onError: e => toast.error(e.message),
  })
  const imposta = (campo, valore) => setV(x => ({ ...x, [campo]: valore }))
  const COLONNE_NUMERI = pro
    ? [['contatti_secondo', 'Contatti'], ['iscrizioni_secondo', 'Iscrizioni'], ['paganti_nuovi', 'Paganti'], ['usciti', 'Contenuti usciti']]
    : [['iscrizioni', 'Iscrizioni'], ['richieste', 'Richieste'], ['visite', 'Visite'], ['vendite', 'Vendite'], ['usciti', 'Contenuti usciti']]
  const pre = pro ? '/secondo' : ''

  if (pagina === 'agente') return (
    <div className="space-y-6">
      <PageHeader title={{ team: 'Il team', regole: 'Regole e istruzioni', percorso: 'Percorso del team' }[parte] + (pro && parte !== 'team' ? ' · Academy' : '')} subtitle={{
        team: v.attivo ? 'Il direttore marketing e i suoi specialisti: chi fa cosa, acceso o spento, «Esegui ora».' : "Sei in Manuale: la riunione della settimana non parte da sola, ma il team lavora quando glielo chiedi: qui con «Esegui ora», in Chat, o su un solo post con «Scrivi la bozza con l'IA» nel Calendario.",
        regole: 'Le regole fisse valgono sempre; le istruzioni valgono per la prossima riunione della settimana.',
        percorso: 'Settimana per settimana: cosa ha imparato il direttore, cosa prova, com\'è andata.',
      }[parte]} />
      <AgenteIA pubblico={pubblico} v={v} imposta={imposta} salva={salva} colonneNumeri={COLONNE_NUMERI} parte={parte} />
    </div>
  )

  if (pagina === 'calendario') return (
    <div className="space-y-6">
      {nuovoPost && <NuovoPost pubblico={tutti ? 'principale' : pubblico} scegliPubblico={tutti} onChiudi={() => setNuovoPost(false)} />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Calendario" subtitle={v.attivo
          ? "Tutto quello che esce, giorno per giorno: i contenuti preparati dall'IA e i tuoi. Puoi aggiungere i tuoi quando vuoi: l'IA li rispetta e li conta nei limiti."
          : "Il tuo calendario: crei i contenuti, scegli dove e quando escono, e SteadyPost li pubblica da solo."} />
        {/* Contenuti nuovi, in tutti e due i percorsi */}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setNuovoPost(true)} className="btn-primary text-sm inline-flex items-center gap-1.5"><Plus className="h-4 w-4" /><Share2 className="h-4 w-4" />Post social</button>
          <Link to={`/dashboard/admin/blog/nuovo${pro ? '?pubblico=secondo' : ''}`} className="btn-secondary text-sm inline-flex items-center gap-1.5"><Plus className="h-4 w-4" /><FileText className="h-4 w-4" />Articolo</Link>
          <Link to={`/dashboard/admin/marketing${pre}/${pro ? 'newsletter' : 'email'}`} className="btn-secondary text-sm inline-flex items-center gap-1.5"><Plus className="h-4 w-4" /><Mail className="h-4 w-4" />Newsletter</Link>
          {aggiunte.includes('pubblicita') && <Link to="/dashboard/admin/marketing/pubblicita" className="btn-secondary text-sm inline-flex items-center gap-1.5"><Megaphone className="h-4 w-4" />Campagne</Link>}
        </div>
      </div>

      {/* Cosa prova questa settimana: una riga; il percorso completo è in Direttore IA */}
      {v.attivo && !tutti && piano?.strategia && (
        <Link to={`/dashboard/admin/marketing/ia/percorso${pro ? '?p=secondo' : ''}`} className="card flex w-full items-center gap-3 p-4 text-left hover:shadow-md transition-shadow">
          <Target className="h-5 w-5 shrink-0 text-bordeaux-700" />
          <span className="flex-1 text-sm text-gray-700"><strong className="text-gray-900">Questa settimana prova:</strong> {piano.strategia.split(/(?<=[.!?])\s/)[0]}</span>
          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium" style={{ color: '#834520' }}>Percorso del team<ArrowRight className="h-4 w-4" /></span>
        </Link>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-base font-semibold text-gray-900">{tutti ? 'Tutti e due i pubblici' : v.attivo ? 'Piano della settimana' : 'La tua settimana'}</h2>
            {piano && v.attivo && !tutti && <span className="text-xs text-gray-500">piano del {giorno(piano.settimana)}</span>}
          </div>
          {v.attivo && !tutti && (
            <div className="inline-flex rounded-lg border border-gray-200 p-0.5">
              {[['calendario', 'Calendario', CalendarDays], ['elenco', 'Piano dell\'IA', List]].map(([id, nome, Icona]) => (
                <button key={id} type="button" onClick={() => setVista(id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-sm ${vista === id ? 'bg-gray-100 font-medium text-gray-900' : 'text-gray-500 hover:text-gray-800'}`}>
                  <Icona className="h-4 w-4" />{nome}
                </button>
              ))}
            </div>
          )}
        </div>
        {(vista === 'calendario' || !v.attivo || tutti) && <div className="card p-5"><CalendarioSettimana pubblico={tutti ? 'tutti' : pubblico} settimanaPiano={v.attivo ? piano?.settimana : null} voci={piano?.voci || []} /></div>}
        {v.attivo && !tutti && vista === 'elenco' && !piano && <div className="card p-6 text-center text-sm text-gray-500">Il primo piano arriva venerdì alle 9:00.</div>}
        {v.attivo && !tutti && vista === 'elenco' && piano && (
          <div className="card p-5 space-y-5">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-gray-500"><th className="py-2 pr-3">Quando</th><th className="py-2 pr-3">Dove</th><th className="py-2 pr-3">Argomento</th><th className="py-2">Perché</th></tr></thead>
                <tbody>
                  {(piano.voci || []).map((x, i) => {
                    const dove = x.canale || (x.tipo === 'newsletter' ? 'newsletter' : 'blog')
                    return (
                      <tr key={i} className="border-t border-gray-100 align-top">
                        <td className="py-2.5 pr-3 whitespace-nowrap text-gray-800">{formatQuando(x.quando)}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap"><span className="inline-flex items-center gap-1.5"><LogoSocial dove={dove} />{nomeDove(dove)}{x.lingua && <span className="text-xs text-gray-400">{LINGUE_CONTENUTI[x.lingua] || x.lingua}</span>}</span></td>
                        <td className="py-2.5 pr-3 font-medium text-gray-900">{x.argomento}</td>
                        <td className="py-2.5 text-gray-600">{x.motivo}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="border-t border-gray-100 pt-4 text-sm text-gray-500">{cont.articoli.length} versioni di articoli · {cont.post.length} post · {cont.newsletter.length} newsletter scritti per questo piano: li approvi in <Link to={`/dashboard/admin/marketing${pre}/in-attesa`} className="underline">Da approvare</Link>.</p>
          </div>
        )}
      </div>

      {/* Gli orari fissi della settimana: in Manuale sono i tuoi appuntamenti (un solo calendario per i due pubblici) */}
      {!v.attivo && <PianoSettimana evidenzia={tutti ? 'principale' : pubblico} />}
    </div>
  )

  return (
    <div className="space-y-6">
      <PageHeader title={pro ? 'Obiettivi e limiti · Academy' : 'Obiettivi e limiti'} subtitle="Cosa vuoi ottenere, quanto conta ogni obiettivo e quanto pubblicare al massimo. Sotto, i numeri settimana per settimana." />

      {/* Modalità attuale (si cambia solo dal menu) */}
      <div className={`card p-5 flex flex-wrap items-center gap-4 ${v.attivo ? 'ring-2 ring-emerald-500/40' : ''}`}>
        <div className="w-11 h-11 rounded-full flex items-center justify-center" style={{ backgroundColor: v.attivo ? '#dcfce7' : '#f3f4f6' }}>
          <Sparkles className="w-5 h-5" style={{ color: v.attivo ? '#15803d' : '#9ca3af' }} />
        </div>
        <div className="flex-1 min-w-[220px]">
          <p className="font-semibold text-gray-900">{v.attivo ? 'Automatico: l\'IA lavora per questi obiettivi' : 'Manuale: gli obiettivi li insegui tu'}</p>
          <p className="text-sm text-gray-500">{v.attivo
            ? `Ogni venerdì alle 9:00 l'IA confronta obiettivi e risultati, cambia la strategia e la verifica la settimana dopo (Direttore IA → Percorso).`
            : `L'IA non prepara niente: qui sotto vedi come vanno i numeri. Con l'Automatico l'IA lavorerebbe ogni settimana per questi obiettivi.`}</p>
        </div>
        <p className="text-xs text-gray-400 sm:max-w-[200px] sm:text-right">Automatico o Manuale si cambia con l'interruttore nel menu, accanto a «Marketing SteadyPost».</p>
      </div>

      {/* Obiettivi e limiti: servono in tutti e due i percorsi (in Manuale per leggere i risultati e i consigli) */}
      <>
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="card p-5 space-y-3 lg:col-span-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Obiettivi</h2>
            <p className="text-xs text-gray-500">L'IA sceglie argomenti, canali e orari per far crescere questi numeri, e li ricontrolla ogni settimana.</p>
          </div>
          {OBIETTIVI.map(o => (
            <div key={o.id} className="flex items-center gap-3 border-t border-gray-100 pt-3">
              <div className="flex-1"><p className="text-sm font-medium text-gray-900">{o.label}</p><p className="text-xs text-gray-500">{o.nota}</p></div>
              <select className="input !w-32 text-sm" value={v.obiettivi[o.id]} onChange={e => imposta('obiettivi', { ...v.obiettivi, [o.id]: e.target.value })}>
                {Object.entries(PESI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
          ))}
          <p className="border-t border-gray-100 pt-3 text-xs text-gray-500">Regole fisse e istruzioni per la prossima settimana stanno in <Link to={`/dashboard/admin/marketing/ia/regole${pro ? '?p=secondo' : ''}`} className="underline">Direttore IA → Regole e istruzioni</Link>.</p>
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
          <p className="text-xs text-gray-400 border-t border-gray-100 pt-3">0 = nessun post su quel social. I post vanno solo sui canali collegati in Impostazioni → Canali social.{pro && ' Il pubblico Academy pubblica meno: al massimo la quota fissata dei post del pubblico Imprenditori, e mai a meno della distanza minima da un post del pubblico Imprenditori.'}</p>
        </div>
      </div>
      <button onClick={() => salva.mutate(v)} disabled={salva.isPending} className="btn-primary">Salva obiettivi e limiti</button>
      </>

      {aggiunte.includes('pubblicita') && <p className="text-sm text-gray-500">Il tetto di spesa del mese per la pubblicità e il budget massimo al giorno sono in <Link to="/dashboard/admin/marketing/pubblicita" className="underline">Contenuti → Campagne → Impostazioni</Link>.</p>}

      {/* Risultati */}
      <div className="card p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Settimana per settimana</h2>
          <p className="text-xs text-gray-500">Gli stessi numeri che l'IA legge ogni settimana per correggere il piano.</p>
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
