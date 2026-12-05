import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Share2, Users, MessageSquarePlus, Quote, Megaphone, Lightbulb, Target, X, Play, ArrowRight, Crown, BarChart3, Binoculars, Search, Mail, ShieldCheck, Palette, Clapperboard } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAggiunte } from '@/lib/aggiunte'
import { formatQuando } from '@/lib/marketing'
import LavoroIA from '@/components/admin/LavoroIA'
import { useAuth } from '@/context/AuthContext'
import { puo } from '@/lib/permessi'
import ApprovazioneAutomatica from '@/components/admin/ApprovazioneAutomatica'

// Direttore IA (2.0.0), tre schede da questo file:
//   parte «team»: il lavoro del team e gli specialisti (acceso / spento, «Esegui ora»); Graphic Designer (immagini IA, 2.0.2); Video Creator «in sviluppo»
//   parte «regole»: regole fisse (anche quella dei post a basso rischio) e istruzioni per la prossima settimana, del pubblico della pagina
//   parte «percorso»: settimana per settimana cosa ha imparato | cosa prova, le istruzioni date, com'è andata

const B = '/dashboard/admin'
const RICERCA = [['settimana', 'ogni settimana'], ['2settimane', 'ogni 2 settimane'], ['mese', 'una volta al mese']]
const giorno = d => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })

async function leggiImpostazioni() {
  const { data, error } = await supabase.from('mkt_impostazioni').select('chiave, valore')
    .in('chiave', ['ia_ruoli', 'ia_gruppi_ricerca', 'ia_gruppi_cercati_il', 'frasi_del_giorno', 'pubblicita_ia_proposte', 'ia_ambito', 'direttore_nome', 'dna'])
  if (error) throw error
  const v = Object.fromEntries((data || []).map(r => [r.chiave, r.valore]))
  let ruoli = { data: true, concorrenti: true, social: true, gruppi: true, seo: true, email: true, annunci: true, brand: true }
  try { ruoli = { ...ruoli, ...JSON.parse(v.ia_ruoli || '{}') } } catch { /* resta tutto acceso */ }
  let ambito = {}
  try { ambito = JSON.parse(v.ia_ambito || '{}') } catch { /* vuoto */ }
  let concorrenti = 0
  try { concorrenti = (JSON.parse(v.dna || '{}').concorrenti || []).filter(c => String(c?.nome || c || '').trim()).length } catch { /* vuoto */ }
  const nome = String(v.direttore_nome || '').trim()
  return { ruoli, ambito, concorrenti, direttore: nome && !nome.startsWith('{{') ? nome : 'Direttore', ricerca: v.ia_gruppi_ricerca || 'settimana', cercati: v.ia_gruppi_cercati_il || null, sitoFrasi: v.frasi_del_giorno === 'si', annunci: v.pubblicita_ia_proposte !== 'no' }
}
async function leggiPercorso(pubblico) {
  const [p, n, f] = await Promise.all([
    supabase.from('mkt_marketing_piani').select('id, settimana, analisi, strategia, istruzioni, created_at').eq('pubblico', pubblico).order('settimana', { ascending: false }).order('created_at', { ascending: false }).limit(26),
    supabase.rpc('mkt_numeri_settimane', { p_settimane: 26 }),
    supabase.from('mkt_frasi').select('scritta_il').order('scritta_il', { ascending: false }).limit(1),
  ])
  if (p.error) throw p.error
  // un piano per settimana (se l'IA ne ha fatti due, vale l'ultimo)
  const visti = new Set()
  const piani = (p.data || []).filter(x => !visti.has(x.settimana) && visti.add(x.settimana))
  return { piani, numeri: n.data || [], frasiScritte: f.data?.[0]?.scritta_il || null }
}

const Interruttore = ({ acceso, onCambio, disabled }) => (
  <button type="button" role="switch" aria-checked={acceso} disabled={disabled} onClick={() => onCambio(!acceso)}
    className={`relative h-3.5 w-8 shrink-0 rounded-full transition-colors ${acceso ? 'bg-emerald-500' : 'bg-gray-300'} disabled:opacity-50`}>
    <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white shadow transition-all ${acceso ? 'left-5' : 'left-0.5'}`} />
  </button>
)

export default function AgenteIA({ pubblico, v, imposta, salva, colonneNumeri, parte = 'team' }) {
  const { profile } = useAuth()
  const puoImpostazioni = puo(profile, 'impostazioni')
  const { data: imgIA } = useQuery({ queryKey: ['mkt-immagini'], queryFn: async () => (await supabase.rpc('mkt_immagini_stato')).data || {} })
  const pro = pubblico === 'secondo'
  const qc = useQueryClient()
  const aggiunte = useAggiunte()
  const { data: imp } = useQuery({ queryKey: ['mkt-agente-imp'], queryFn: leggiImpostazioni })
  const { data: perc = { piani: [], numeri: [], frasiScritte: null } } = useQuery({ queryKey: ['mkt-agente-percorso', pubblico], queryFn: () => leggiPercorso(pubblico) })
  const [regola, setRegola] = useState('')

  const scrivi = useMutation({
    mutationFn: async righe => {
      const { error } = await supabase.from('mkt_impostazioni').upsert(righe.map(([chiave, valore]) => ({ chiave, valore, aggiornato_il: new Date().toISOString() })))
      if (error) throw error
    },
    onSuccess: () => { toast.success('Salvato'); qc.invalidateQueries({ queryKey: ['mkt-agente-imp'] }) },
    onError: e => toast.error(e.message),
  })
  const esegui = useMutation({
    mutationFn: async ruolo => {
      const { data, error } = ruolo === 'riunione' ? await supabase.rpc('mkt_ia_avvia_ora') : await supabase.rpc('mkt_ia_esegui_ruolo', { p_ruolo: ruolo })
      if (error) throw error
      return data
    },
    onSuccess: d => { toast.success(d === 'avviato' ? 'Partito: lo segui nella Chat, sotto la riunione' : 'Il team sta già lavorando: riprova quando ha finito'); qc.invalidateQueries({ queryKey: ['mkt-ia-lavoro'] }) },
    onError: e => toast.error(e.message),
  })

  const r = imp?.ruoli || {}
  const ruolo = (chiave, acceso) => scrivi.mutate([['ia_ruoli', JSON.stringify({ ...r, [chiave]: acceso })]])
  const conAnnunci = (aggiunte || []).includes('pubblicita')
  // Il team: il direttore e gli specialisti. Uno specialista spento salta il suo passo nella riunione; «Esegui ora» lo fa lavorare subito.
  const RUOLI = [
    { id: 'direttore', icona: Crown, nome: `${imp?.direttore || 'Direttore'} · Direttore marketing`, quando: 'Strategia, un compito per ogni specialista, riepilogo per te; risponde in Chat', esegui: 'riunione', etichetta: 'Riunione adesso' },
    { id: 'data', icona: BarChart3, nome: 'Data Analyst', quando: 'Apre la riunione con i numeri della settimana e cosa funziona', acceso: r.data !== false, cambia: x => ruolo('data', x), esegui: 'data' },
    { id: 'concorrenti', icona: Binoculars, nome: 'Competitor Analyst', quando: imp?.concorrenti ? `Una volta al mese, sui ${imp.concorrenti} concorrenti del DNA aziendale` : 'Una volta al mese: prima indica i concorrenti in Impostazioni → DNA aziendale', acceso: r.concorrenti !== false, cambia: x => ruolo('concorrenti', x), esegui: imp?.concorrenti ? 'concorrenti' : null, apri: imp?.concorrenti || !puoImpostazioni ? null : `${B}/marketing/dna` },
    { id: 'social', icona: Share2, nome: 'Social Manager', quando: 'Post social di ogni social collegato; anche le frasi del giorno', acceso: r.social !== false, cambia: x => ruolo('social', x), esegui: 'social' },
    { id: 'gruppi', icona: Users, nome: 'Social Manager · gruppi', quando: 'Post per i gruppi ogni settimana · ricerca di gruppi nuovi', acceso: r.gruppi !== false, cambia: x => ruolo('gruppi', x), esegui: 'gruppi',
      ultima: imp?.cercati ? `Ultima ricerca: ${formatQuando(imp.cercati)}` : 'Nessuna ricerca ancora',
      extra: (
        <select className="input !h-7 !w-auto !py-0 text-xs" value={imp?.ricerca || 'settimana'} onChange={e => scrivi.mutate([['ia_gruppi_ricerca', e.target.value]])}>
          {RICERCA.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      ) },
    { id: 'seo', icona: Search, nome: 'SEO Specialist', quando: 'Articoli del blog e parole cercate su Google', acceso: r.seo !== false, cambia: x => ruolo('seo', x), esegui: 'seo' },
    { id: 'email', icona: Mail, nome: 'Email Manager', quando: 'Newsletter della settimana', acceso: r.email !== false, cambia: x => ruolo('email', x), esegui: 'email' },
    ...(conAnnunci ? [{ id: 'annunci', icona: Megaphone, nome: 'Advertising Manager', quando: 'Annunci e proposte di campagne, sempre dentro il tetto di spesa', acceso: r.annunci !== false && imp?.annunci, cambia: x => scrivi.mutate([['ia_ruoli', JSON.stringify({ ...r, annunci: x })], ['pubblicita_ia_proposte', x ? 'si' : 'no']]), esegui: 'annunci' }] : []),
    { id: 'brand', icona: ShieldCheck, nome: 'Brand Controller', quando: 'Rilegge tutto prima di Da approvare e fa rifare quello che non va (Post bocciati)', acceso: r.brand !== false, cambia: x => ruolo('brand', x) },
    ...(imp?.sitoFrasi ? [{ id: 'frasi', icona: Quote, nome: 'Frasi del giorno', quando: "Le scrive il Social Manager per l'anno che viene, 60 per volta; tu approvi a blocchi di 25", acceso: imp?.ambito?.frasi !== false, cambia: x => scrivi.mutate([['ia_ambito', JSON.stringify({ ...(imp?.ambito || {}), frasi: x })]]), esegui: 'frasi',
      ultima: perc.frasiScritte ? `Ultime scritte: ${formatQuando(perc.frasiScritte)}` : null }] : []),
    { id: 'post_canale', icona: MessageSquarePlus, nome: 'Lavori chiesti a mano', quando: '«Crea i post di questa settimana» in un canale, «Scrivi la bozza con l\'IA» nel Calendario, gli ordini in Chat', apri: `${B}/marketing/ia/lavori` },
    { id: 'grafica', icona: Palette, nome: 'Graphic Designer', acceso: imgIA?.modo && imgIA.modo !== 'gratuite',
      quando: !imgIA?.modo || imgIA.modo === 'gratuite' ? 'Immagini create con l\'IA: spento, i post usano foto gratuite e modelli grafici'
        : `Crea le immagini con l'IA (${imgIA.modo === 'ia' ? 'tutte' : 'solo i post scelti'}) · ${String(Number(imgIA.speso_mese || 0).toFixed(2)).replace('.', ',')} € su ${imgIA.budget_mese} € questo mese`,
      apri: puoImpostazioni ? `${B}/marketing/intelligenza-artificiale` : null },
    { id: 'video', icona: Clapperboard, nome: 'Video Creator', quando: 'Reel e video brevi', sviluppo: true },
  ]

  const regole = Array.isArray(v.regole) ? v.regole : []
  const aggiungiRegola = () => { const t = regola.trim(); if (!t) return; imposta('regole', [...regole, t.slice(0, 200)]); setRegola('') }
  const numeriDi = s => perc.numeri.find(n => n.settimana === s)
  const finita = s => new Date(s + 'T12:00:00').getTime() + 7 * 864e5 <= Date.now()

  if (parte === 'team') return (
    <div className="space-y-6">
      {!v.attivo && <div className="card border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Sei in Manuale: la riunione della settimana non parte da sola. «Esegui ora» funziona lo stesso: il lavoro arriva in Da approvare.</div>}
      <LavoroIA automatico={v.attivo} />

      {/* Il team */}
      <div className="card p-5">
        <h2 className="text-base font-semibold text-gray-900">Il team</h2>
        <p className="text-xs text-gray-500">Il direttore coordina gli specialisti. Uno specialista spento salta il suo passo nella riunione della settimana; «Esegui ora» lo fa lavorare subito, anche in Manuale. Valgono per tutti e due i pubblici.</p>
        <div className="mt-3 divide-y divide-gray-100">
          {RUOLI.map(x => {
            const Icona = x.icona
            return (
              <div key={x.id} className="flex flex-wrap items-center gap-3 py-3">
                <Icona className={`h-5 w-5 shrink-0 ${x.acceso === false || x.sviluppo ? 'text-gray-300' : 'text-gray-600'}`} />
                <div className="min-w-[200px] flex-1">
                  <p className={`text-sm font-medium ${x.acceso === false || x.sviluppo ? 'text-gray-400' : 'text-gray-900'}`}>{x.nome}{x.sviluppo && <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-normal text-gray-500">in sviluppo</span>}</p>
                  <p className="flex flex-wrap items-center gap-2 text-xs text-gray-500">{x.quando}{x.extra}</p>
                  {x.ultima && <p className="text-[11px] text-gray-400">{x.ultima}</p>}
                </div>
                {x.esegui && <button type="button" onClick={() => esegui.mutate(x.esegui)} disabled={esegui.isPending} className="btn-secondary !py-1 text-xs inline-flex items-center gap-1"><Play className="h-3.5 w-3.5" />{x.etichetta || 'Esegui ora'}</button>}
                {x.apri && <Link to={x.apri} className="btn-secondary !py-1 text-xs inline-flex items-center gap-1">Apri<ArrowRight className="h-3.5 w-3.5" /></Link>}
                {x.cambia ? <Interruttore acceso={!!x.acceso} onCambio={x.cambia} disabled={scrivi.isPending || !imp} /> : <span className="w-9" />}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )

  if (parte === 'regole') return (
    <div className="space-y-6">
      {/* Le istruzioni del proprietario */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Regole fisse</h2>
            <p className="text-xs text-gray-500">Valgono sempre, finché non le togli. Per esempio: «niente post la domenica».</p>
          </div>
          <ApprovazioneAutomatica compatto />
          <div className="flex flex-wrap gap-2">
            {regole.map((t, i) => (
              <span key={i} className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 px-2.5 py-1 text-sm text-gray-800">{t}
                <button type="button" onClick={() => imposta('regole', regole.filter((_, j) => j !== i))} aria-label="Togli la regola" className="text-gray-400 hover:text-gray-700"><X className="h-3.5 w-3.5" /></button>
              </span>
            ))}
            {!regole.length && <span className="text-sm text-gray-400">Nessuna regola.</span>}
          </div>
          <div className="flex gap-2">
            <input className="input text-sm" value={regola} onChange={e => setRegola(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); aggiungiRegola() } }} placeholder="Aggiungi una regola" />
            <button type="button" onClick={aggiungiRegola} className="btn-secondary text-sm">Aggiungi</button>
          </div>
        </div>
        <div className="card p-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Istruzioni per la prossima settimana</h2>
            <p className="text-xs text-gray-500">L'IA le legge quando prepara il prossimo piano (venerdì alle 9:00), poi restano nel percorso di quella settimana. Per esempio: {pro ? '«questo mese puntiamo su questo mese spingi le iscrizioni al corso di gennaio».' : '«questo mese puntiamo su questa settimana spingi la guida gratuita».'}</p>
          </div>
          <textarea className="input min-h-[90px] text-sm" value={v.note || ''} onChange={e => imposta('note', e.target.value)} />
        </div>
      </div>
      <button type="button" onClick={() => salva.mutate(v)} disabled={salva.isPending} className="btn-primary">Salva regole e istruzioni</button>
      <p className="text-xs text-gray-500">Regole e istruzioni si danno anche in Chat: «niente post la domenica», «questa settimana spingi…». Le regole aspettano il tuo Sì.</p>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Il percorso del team */}
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Percorso del team</h2>
          <p className="text-xs text-gray-500">Settimana per settimana: cosa ha imparato il direttore, cosa ha provato, le istruzioni che gli hai dato e com'è andata. I dialoghi completi sono nella Chat.</p>
        </div>
        {!perc.piani.length && <div className="card p-6 text-center text-sm text-gray-500">Il percorso comincia con il primo piano, venerdì alle 9:00.</div>}
        {perc.piani.map((p, i) => {
          const n = numeriDi(p.settimana)
          return (
            <div key={p.id} className="relative pl-6">
              <span className={`absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full ${i === 0 ? 'bg-gray-900' : 'bg-gray-300'}`} />
              {i < perc.piani.length - 1 && <span className="absolute left-[4px] top-5 bottom-[-18px] w-px bg-gray-200" />}
              <p className="mb-2 text-sm font-semibold text-gray-900">Settimana del {giorno(p.settimana)} <span className="font-normal text-gray-500">· {finita(p.settimana) ? 'conclusa' : 'in corso'}</span></p>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="card p-4">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-800"><Lightbulb className="h-4 w-4" />Cosa ha imparato</p>
                  <p className="mt-1.5 whitespace-pre-line text-sm text-gray-700">{p.analisi || '—'}</p>
                </div>
                <div className="card p-4">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-bordeaux-700"><Target className="h-4 w-4" />Cosa prova</p>
                  <p className="mt-1.5 whitespace-pre-line text-sm text-gray-700">{p.strategia || '—'}</p>
                </div>
              </div>
              {p.istruzioni && <p className="mt-2 text-sm text-gray-600">Le tue istruzioni: «{p.istruzioni}»</p>}
              <div className="mt-2">
                {finita(p.settimana) && n ? (
                  <div className="flex flex-wrap gap-2">
                    <span className="self-center text-xs font-medium text-gray-500">Com'è andata:</span>
                    {colonneNumeri.map(([k, l]) => <span key={k} className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs text-gray-600">{l} <strong className="text-gray-900">{Number(n[k] || 0).toLocaleString('it-IT')}</strong></span>)}
                  </div>
                ) : <p className="text-xs text-gray-400">Com'è andata: i numeri arrivano a fine settimana.</p>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
