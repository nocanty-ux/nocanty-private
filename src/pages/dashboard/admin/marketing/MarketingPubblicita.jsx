import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Copy, Sparkles, Check, Pause, Play, Square, Upload, X, Link2, Settings2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { useLingueAttive, etichettaBreve } from '@/lib/lingue'
import { useAggiunte } from '@/lib/aggiunte'
import { useAuth } from '@/context/AuthContext'

/**
 * Aggiunta «Campagne a pagamento sui social».
 * L'IA propone campagne e annunci; nessun annuncio spende soldi senza approvazione.
 * Meta (Facebook e Instagram) parte da solo dopo l'approvazione; LinkedIn, Google e TikTok si caricano a mano con i testi pronti.
 */
const PIATTAFORME = { meta: 'Facebook e Instagram (Meta)', linkedin: 'LinkedIn', google: 'Google', tiktok: 'TikTok' }
const OBIETTIVI = { traffico: 'Visite al sito', iscrizioni: 'Iscrizioni', vendite: 'Vendite', notorieta: 'Farsi conoscere', interazioni: 'Interazioni' }
const STATI = {
  bozza: ['Bozza', 'bg-gray-100 text-gray-700'], da_approvare: ['Da approvare', 'bg-amber-50 text-amber-700'],
  approvata: ['Approvata: parte al prossimo giro', 'bg-blue-50 text-blue-700'], in_avvio: ['In avvio', 'bg-blue-50 text-blue-700'],
  attiva: ['In corso', 'bg-emerald-50 text-emerald-700'], in_pausa: ['In pausa', 'bg-gray-100 text-gray-600'], finita: ['Finita', 'bg-gray-100 text-gray-500'],
  rifiutata: ['Rifiutata dalla piattaforma', 'bg-red-50 text-red-700'], errore: ['Errore', 'bg-red-50 text-red-700'], a_mano: ['Da caricare a mano', 'bg-amber-50 text-amber-700'],
}
const AZIONI = { LEARN_MORE: 'Scopri di più', SIGN_UP: 'Iscriviti', SHOP_NOW: 'Acquista', CONTACT_US: 'Contattaci', DOWNLOAD: 'Scarica' }
const euro = n => (n == null || n === '' ? '—' : Number(n).toLocaleString(undefined, { style: 'currency', currency: 'EUR' }))
const Bollino = ({ stato }) => { const [t, c] = STATI[stato] || [stato, 'bg-gray-100 text-gray-700']; return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${c}`}>{t}</span> }
const copia = t => { navigator.clipboard.writeText(t || ''); toast.success('Copiato') }

function Finestra({ titolo, onChiudi, children, larga }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onChiudi}>
      <div className={`max-h-[90vh] w-full overflow-y-auto rounded-xl bg-white p-6 shadow-xl ${larga ? 'max-w-3xl' : 'max-w-lg'}`} onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="font-semibold text-gray-900">{titolo}</h3><button onClick={onChiudi}><X className="h-5 w-5 text-gray-400" /></button></div>
        {children}
      </div>
    </div>
  )
}

export default function MarketingPubblicita() {
  const qc = useQueryClient()
  const [cerca, setCerca] = useSearchParams()
  const [scheda, setScheda] = useState('campagne')
  const [nuova, setNuova] = useState(false)
  const aperta = cerca.get('campagna')
  const { data: campagne = [] } = useQuery({
    queryKey: ['pubblicita-campagne'],
    queryFn: async () => (await supabase.from('mkt_v_campagne_pubblicita').select('*').order('created_at', { ascending: false })).data || [],
    refetchInterval: 60_000,
  })
  const { data: riepilogo } = useQuery({ queryKey: ['pubblicita-riepilogo'], queryFn: async () => (await supabase.rpc('mkt_pubblicita_riepilogo')).data || {} })
  const aggiorna = () => { qc.invalidateQueries({ queryKey: ['pubblicita-campagne'] }); qc.invalidateQueries({ queryKey: ['pubblicita-riepilogo'] }) }
  const c = campagne.find(x => x.id === aperta)

  return (
    <div className="space-y-5">
      <PageHeader title="Pubblicità" subtitle="Campagne a pagamento sui social: l'IA le propone, tu le approvi, il modulo le segue" />
      <div className="flex gap-2">
        {[['campagne', 'Campagne'], ['impostazioni', 'Impostazioni']].map(([k, l]) => (
          <button key={k} onClick={() => setScheda(k)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${scheda === k ? 'bg-bordeaux-700 text-white' : 'bg-gray-100 text-gray-700'}`}>{l}</button>
        ))}
      </div>
      {scheda === 'impostazioni' ? <Impostazioni /> : <>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[['Spesa del mese', euro(riepilogo?.spesa_mese), riepilogo?.tetto_mese ? `tetto ${euro(riepilogo.tetto_mese)}` : 'nessun tetto'],
            ['Campagne in corso', riepilogo?.attive ?? 0], ['Clic del mese', riepilogo?.click_mese ?? 0], ['Iscritti dalle campagne', riepilogo?.iscritti_mese ?? 0, 'questo mese']].map(([l, v, n]) => (
            <div key={l} className="card p-4"><p className="text-2xl font-bold text-gray-900">{v}</p><p className="text-sm text-gray-600">{l}</p>{n && <p className="text-xs text-gray-400">{n}</p>}</div>
          ))}
        </div>
        <div className="flex justify-end"><button onClick={() => setNuova(true)} className="btn-primary inline-flex items-center gap-2 text-sm"><Plus className="h-4 w-4" />Nuova campagna</button></div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-100 text-left text-xs uppercase text-gray-500"><tr>
              <th className="px-4 py-3">Campagna</th><th className="px-4 py-3">Dove</th><th className="px-4 py-3">Budget</th><th className="px-4 py-3">Stato</th>
              <th className="px-4 py-3 text-right">Spesa</th><th className="px-4 py-3 text-right">Clic</th><th className="px-4 py-3 text-right">Iscritti</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {campagne.map(x => (
                <tr key={x.id} className="cursor-pointer hover:bg-gray-50" onClick={() => setCerca({ campagna: x.id })}>
                  <td className="px-4 py-3"><p className="font-medium text-gray-900">{x.nome}</p><p className="text-xs text-gray-500">{OBIETTIVI[x.obiettivo] || x.obiettivo} · {x.n_annunci} annunci{x.fonte === 'ia' ? ' · proposta dall’IA' : ''}</p></td>
                  <td className="px-4 py-3 text-gray-700">{PIATTAFORME[x.piattaforma] || x.piattaforma}</td>
                  <td className="px-4 py-3 text-gray-700">{x.budget_giorno ? `${euro(x.budget_giorno)} al giorno` : '—'}<p className="text-xs text-gray-400">{x.dal || '…'} → {x.al || '…'}</p></td>
                  <td className="px-4 py-3"><Bollino stato={x.stato} /></td>
                  <td className="px-4 py-3 text-right">{euro(x.spesa_reale)}</td><td className="px-4 py-3 text-right">{x.click || 0}</td><td className="px-4 py-3 text-right">{x.iscritti || 0}</td>
                </tr>
              ))}
              {!campagne.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-500">Nessuna campagna. Creane una o aspetta le proposte dell'IA.</td></tr>}
            </tbody>
          </table>
        </div>
      </>}
      {nuova && <NuovaCampagna onChiudi={() => setNuova(false)} onFatto={id => { aggiorna(); setCerca({ campagna: id }) }} />}
      {c && <Dettaglio c={c} onChiudi={() => setCerca({})} onCambio={aggiorna} />}
    </div>
  )
}

function NuovaCampagna({ onChiudi, onFatto }) {
  const lingue = useLingueAttive()
  const aggiunte = useAggiunte() || []
  const [v, setV] = useState({ nome: '', piattaforma: 'meta', obiettivo: 'traffico', pubblico_scelto: 'principale', pubblico: '', budget_giorno: '', dal: '', al: '', link_destinazione: '', lingue: [lingue[0]] })
  const campo = (k, props = {}) => <input value={v[k]} onChange={e => setV(x => ({ ...x, [k]: e.target.value }))} className="input w-full" {...props} />
  const crea = async (conIA) => {
    const { data: id, error } = await supabase.rpc('mkt_campagna_pubblicita_crea', { p_dati: v })
    if (error) return toast.error(error.message)
    if (conIA) await supabase.rpc('mkt_campagna_chiedi_ia', { p_id: id })
    toast.success(conIA ? "Creata: l'IA prepara gli annunci" : 'Creata'); onFatto(id); onChiudi()
  }
  return (
    <Finestra titolo="Nuova campagna" onChiudi={onChiudi}>
      <div className="space-y-3 text-sm">
        {campo('nome', { placeholder: 'Nome (es. Lancio primavera)' })}
        <div className="grid grid-cols-2 gap-3">
          <select value={v.piattaforma} onChange={e => setV(x => ({ ...x, piattaforma: e.target.value }))} className="input w-full">{Object.entries(PIATTAFORME).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select value={v.obiettivo} onChange={e => setV(x => ({ ...x, obiettivo: e.target.value }))} className="input w-full">{Object.entries(OBIETTIVI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
        {aggiunte.includes('secondo_pubblico') && (
          <select value={v.pubblico_scelto} onChange={e => setV(x => ({ ...x, pubblico_scelto: e.target.value }))} className="input w-full">
            <option value="principale">Pubblico {'Imprenditori'}</option><option value="secondo">Pubblico {'Academy'}</option>
          </select>
        )}
        {campo('pubblico', { placeholder: 'A chi si rivolge (età, zona, interessi)' })}
        <div className="grid grid-cols-3 gap-3">
          {campo('budget_giorno', { type: 'number', min: 1, placeholder: 'Budget al giorno' })}
          {campo('dal', { type: 'date' })}{campo('al', { type: 'date' })}
        </div>
        {campo('link_destinazione', { placeholder: 'Pagina di arrivo (vuoto = home del sito)' })}
        <div className="flex flex-wrap gap-2">{lingue.map(l => (
          <label key={l} className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 px-3 py-1">
            <input type="checkbox" checked={v.lingue.includes(l)} onChange={e => setV(x => ({ ...x, lingue: e.target.checked ? [...x.lingue, l] : x.lingue.filter(y => y !== l) }))} />{etichettaBreve(l)}
          </label>))}</div>
        <div className="grid grid-cols-2 gap-3">
          <button disabled={!v.nome} onClick={() => crea(false)} className="btn-secondary w-full disabled:opacity-50">Crea vuota</button>
          <button disabled={!v.nome} onClick={() => crea(true)} className="btn-primary inline-flex w-full items-center justify-center gap-2 disabled:opacity-50"><Sparkles className="h-4 w-4" />Crea e fai proporre all'IA</button>
        </div>
      </div>
    </Finestra>
  )
}

function Dettaglio({ c, onChiudi, onCambio }) {
  const qc = useQueryClient()
  const { data: annunci = [] } = useQuery({
    queryKey: ['pubblicita-annunci', c.id],
    queryFn: async () => (await supabase.from('mkt_annunci').select('*').eq('campagna_id', c.id).order('lingua').order('created_at')).data || [],
  })
  const [budget, setBudget] = useState({ budget_giorno: c.budget_giorno ?? '', dal: c.dal ?? '', al: c.al ?? '' })
  const ricarica = () => { qc.invalidateQueries({ queryKey: ['pubblicita-annunci', c.id] }); onCambio() }
  const modificabile = ['bozza', 'da_approvare', 'rifiutata', 'errore', 'in_pausa'].includes(c.stato)
  const salvaBudget = async () => {
    const { error } = await supabase.from('mkt_campagne_pubblicita').update({ budget_giorno: budget.budget_giorno || null, dal: budget.dal || null, al: budget.al || null }).eq('id', c.id)
    if (error) return toast.error(error.message); toast.success('Salvato'); onCambio()
  }
  const approva = async () => {
    await salvaBudget()
    const { data, error } = await supabase.rpc('mkt_campagna_approva', { p_id: c.id })
    if (error) return toast.error(error.message); toast.success(`Approvata: ${data}`); ricarica()
  }
  const stato = async azione => {
    const { error } = await supabase.rpc('mkt_campagna_stato', { p_id: c.id, p_azione: azione })
    if (error) return toast.error(error.message); ricarica()
  }
  const salvaAnnuncio = async (a, campi) => {
    const { error } = await supabase.from('mkt_annunci').update(campi).eq('id', a.id)
    if (error) return toast.error(error.message); ricarica()
  }
  const aggiungi = async () => {
    const { error } = await supabase.from('mkt_annunci').insert({ campagna_id: c.id, testo: 'Testo dell’annuncio', titolo: c.nome })
    if (error) return toast.error(error.message); ricarica()
  }
  const chiediIA = async () => {
    const { error } = await supabase.rpc('mkt_campagna_chiedi_ia', { p_id: c.id })
    if (error) return toast.error(error.message); toast.success("Richiesta inviata: l'IA prepara gli annunci entro un'ora")
  }
  return (
    <Finestra titolo={c.nome} onChiudi={onChiudi} larga>
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-center gap-2"><Bollino stato={c.stato} /><span className="text-gray-500">{PIATTAFORME[c.piattaforma]} · {OBIETTIVI[c.obiettivo]}{c.pubblico ? ` · ${c.pubblico}` : ''}</span></div>
        {c.nota && <p className="rounded-lg bg-blue-50 p-3 text-blue-800">{c.nota}</p>}
        {c.ultimo_errore && <p className="rounded-lg bg-red-50 p-3 text-red-700">{c.ultimo_errore}</p>}
        <div className="flex items-center gap-2 text-xs"><Link2 className="h-3.5 w-3.5 text-gray-400" /><code className="flex-1 truncate rounded bg-gray-100 px-2 py-1 text-gray-700">{c.link}</code><button onClick={() => copia(c.link)} className="inline-flex items-center gap-1 text-bordeaux-700"><Copy className="h-3.5 w-3.5" />Copia link</button></div>
        <div className="grid grid-cols-3 gap-3">
          <label>Budget al giorno<input type="number" min={1} disabled={!modificabile} value={budget.budget_giorno} onChange={e => setBudget(x => ({ ...x, budget_giorno: e.target.value }))} className="input mt-1 w-full" /></label>
          <label>Dal<input type="date" disabled={!modificabile} value={budget.dal} onChange={e => setBudget(x => ({ ...x, dal: e.target.value }))} className="input mt-1 w-full" /></label>
          <label>Al<input type="date" disabled={!modificabile} value={budget.al} onChange={e => setBudget(x => ({ ...x, al: e.target.value }))} className="input mt-1 w-full" /></label>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between"><p className="font-semibold text-gray-900">Annunci</p>
            {modificabile && <div className="flex gap-2"><button onClick={chiediIA} className="btn-secondary inline-flex items-center gap-1.5 text-xs"><Sparkles className="h-3.5 w-3.5" />Proposte dell'IA</button><button onClick={aggiungi} className="btn-secondary inline-flex items-center gap-1.5 text-xs"><Plus className="h-3.5 w-3.5" />Annuncio</button></div>}</div>
          {annunci.map(a => <Annuncio key={a.id} a={a} modificabile={modificabile} onSalva={campi => salvaAnnuncio(a, campi)} aMano={c.stato === 'a_mano'} />)}
          {!annunci.length && <p className="text-gray-500">Nessun annuncio: aggiungine uno o chiedi le proposte all'IA.</p>}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
          {modificabile && <button onClick={salvaBudget} className="btn-secondary">Salva</button>}
          {modificabile && <button onClick={approva} disabled={!annunci.length} className="btn-primary inline-flex items-center gap-2 disabled:opacity-50"><Check className="h-4 w-4" />Approva e fai partire</button>}
          {c.stato === 'a_mano' && <button onClick={() => stato('caricata_a_mano')} className="btn-primary inline-flex items-center gap-2"><Upload className="h-4 w-4" />Caricata sulla piattaforma</button>}
          {['attiva', 'approvata'].includes(c.stato) && <button onClick={() => stato('pausa')} className="btn-secondary inline-flex items-center gap-2"><Pause className="h-4 w-4" />Metti in pausa</button>}
          {c.stato === 'in_pausa' && c.id_esterno && <button onClick={() => stato('riprendi')} className="btn-secondary inline-flex items-center gap-2"><Play className="h-4 w-4" />Riprendi</button>}
          {!['finita', 'bozza'].includes(c.stato) && <button onClick={() => stato('chiudi')} className="btn-secondary inline-flex items-center gap-2"><Square className="h-4 w-4" />Chiudi</button>}
        </div>
        <p className="text-xs text-gray-500">L'approvazione controlla il budget massimo al giorno e il tetto di spesa del mese (Impostazioni). Su Meta la campagna parte da sola; sulle altre piattaforme copia testi e link e caricali a mano, poi premi «Caricata».</p>
      </div>
    </Finestra>
  )
}

function Annuncio({ a, modificabile, onSalva, aMano }) {
  const [v, setV] = useState({ titolo: a.titolo || '', testo: a.testo || '', invito_azione: a.invito_azione, immagine_url: a.immagine_url || '' })
  const cambiato = v.titolo !== (a.titolo || '') || v.testo !== a.testo || v.invito_azione !== a.invito_azione || v.immagine_url !== (a.immagine_url || '')
  return (
    <div className="rounded-lg border border-gray-100 p-3">
      <div className="mb-2 flex items-center justify-between text-xs text-gray-500"><span>{etichettaBreve(a.lingua)} · {a.formato}{a.impressioni ? ` · ${a.impressioni} visualizzazioni, ${a.click} clic` : ''}</span><Bollino stato={a.stato === 'attivo' ? 'attiva' : a.stato === 'rifiutato' ? 'rifiutata' : a.stato} /></div>
      {a.ultimo_errore && <p className="mb-2 rounded bg-red-50 p-2 text-xs text-red-700">{a.ultimo_errore}</p>}
      <div className="grid gap-3 md:grid-cols-[160px_1fr]">
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-gray-50 text-xs text-gray-400">{v.immagine_url ? <img src={v.immagine_url} alt="" className="h-full w-full object-cover" /> : 'Nessuna immagine'}</div>
        <div className="space-y-2">
          <input disabled={!modificabile} value={v.titolo} onChange={e => setV(x => ({ ...x, titolo: e.target.value }))} placeholder="Titolo" className="input w-full" />
          <textarea disabled={!modificabile} value={v.testo} onChange={e => setV(x => ({ ...x, testo: e.target.value }))} rows={3} className="input w-full" />
          <div className="grid grid-cols-2 gap-2">
            <select disabled={!modificabile} value={v.invito_azione} onChange={e => setV(x => ({ ...x, invito_azione: e.target.value }))} className="input w-full">{Object.entries(AZIONI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <input disabled={!modificabile} value={v.immagine_url} onChange={e => setV(x => ({ ...x, immagine_url: e.target.value }))} placeholder="Link dell'immagine" className="input w-full" />
          </div>
          <div className="flex justify-end gap-2">
            {aMano && <button onClick={() => copia(`${v.titolo}\n\n${v.testo}`)} className="inline-flex items-center gap-1 text-xs text-bordeaux-700"><Copy className="h-3.5 w-3.5" />Copia testo</button>}
            {modificabile && cambiato && <button onClick={() => onSalva(v)} className="btn-primary text-xs">Salva l'annuncio</button>}
          </div>
        </div>
      </div>
    </div>
  )
}

function Impostazioni() {
  const qc = useQueryClient()
  // Tetto del mese e budget massimo al giorno li cambia solo un amministratore
  const { isAdmin } = useAuth()
  const { data } = useQuery({
    queryKey: ['pubblicita-impostazioni'],
    queryFn: async () => {
      const [{ data: account }, { data: imp }] = await Promise.all([
        supabase.from('mkt_account_pubblicita').select('*').order('piattaforma'),
        supabase.from('mkt_impostazioni').select('chiave, valore').in('chiave', ['pubblicita_tetto_mese', 'pubblicita_budget_giorno_max', 'pubblicita_ia_proposte']),
      ])
      return { account: account || [], imp: Object.fromEntries((imp || []).map(r => [r.chiave, r.valore])) }
    },
  })
  const [limiti, setLimiti] = useState(null)
  const val = limiti || data?.imp || {}
  const [collega, setCollega] = useState(null)
  const salvaLimiti = async () => {
    // Prima che i limiti siano letti si salverebbero valori vuoti: tetto di spesa e budget massimo sparirebbero
    if (!data) return toast.error('Aspetta che i limiti siano caricati')
    const righe = (isAdmin ? ['pubblicita_tetto_mese', 'pubblicita_budget_giorno_max', 'pubblicita_ia_proposte'] : ['pubblicita_ia_proposte']).map(k => ({ chiave: k, valore: String(val[k] ?? ''), aggiornato_il: new Date().toISOString() }))
    const { error } = await supabase.from('mkt_impostazioni').upsert(righe)
    if (error) return toast.error(error.message); toast.success('Salvato'); qc.invalidateQueries({ queryKey: ['pubblicita-impostazioni'] })
  }
  const scollega = async p => {
    const { error } = await supabase.rpc('mkt_pubblicita_scollega', { p_piattaforma: p })
    if (error) return toast.error(error.message); qc.invalidateQueries({ queryKey: ['pubblicita-impostazioni'] })
  }
  return (
    <div className="space-y-5">
      <div className="card space-y-4 p-5">
        <p className="font-semibold text-gray-900">Limiti di spesa</p>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-sm">Tetto di spesa al mese<input type="number" min={0} disabled={!isAdmin} value={val.pubblicita_tetto_mese ?? ''} onChange={e => setLimiti({ ...val, pubblicita_tetto_mese: e.target.value })} className="input mt-1 w-full" /></label>
          <label className="text-sm">Budget massimo al giorno per campagna<input type="number" min={0} disabled={!isAdmin} value={val.pubblicita_budget_giorno_max ?? ''} onChange={e => setLimiti({ ...val, pubblicita_budget_giorno_max: e.target.value })} className="input mt-1 w-full" /></label>
          <label className="text-sm">Proposte dell'IA ogni settimana<select value={val.pubblicita_ia_proposte || 'si'} onChange={e => setLimiti({ ...val, pubblicita_ia_proposte: e.target.value })} className="input mt-1 w-full"><option value="si">Sì</option><option value="no">No</option></select></label>
        </div>
        <p className="text-xs text-gray-500">Superato il tetto del mese, nessuna campagna nuova si può approvare e quelle su Meta vengono messe in pausa da sole. Il mese dopo non ripartono da sole: le riaccendi tu con «Riprendi». 0 = nessun limite.{!isAdmin && ' Tetto e budget massimo li cambia solo un amministratore.'}</p>
        <div className="flex justify-end"><button onClick={salvaLimiti} className="btn-primary">Salva i limiti</button></div>
      </div>
      <div className="card divide-y divide-gray-50">
        {(data?.account || []).map(a => (
          <div key={a.piattaforma} className="flex flex-wrap items-center gap-3 p-4">
            <div className="flex-1"><p className="font-medium text-gray-900">{PIATTAFORME[a.piattaforma]}</p>
              <p className="text-xs text-gray-500">{a.collegato ? `Account ${a.account_nome || a.account_id} · ${a.valuta}` : 'Non collegato'} · {a.automatico ? 'avvio automatico' : 'caricamento a mano'}</p>
              {a.ultimo_errore && <p className="text-xs text-red-600">{a.ultimo_errore}</p>}</div>
            {a.collegato && <button onClick={() => scollega(a.piattaforma)} className="btn-secondary text-xs">Scollega</button>}
            <button onClick={() => setCollega(a)} className="btn-primary inline-flex items-center gap-1.5 text-xs"><Settings2 className="h-3.5 w-3.5" />{a.collegato ? 'Modifica' : 'Collega'}</button>
          </div>
        ))}
      </div>
      {collega && <Collega a={collega} onChiudi={() => setCollega(null)} onFatto={() => qc.invalidateQueries({ queryKey: ['pubblicita-impostazioni'] })} />}
    </div>
  )
}

function Collega({ a, onChiudi, onFatto }) {
  const [v, setV] = useState({ account_id: a.account_id || '', account_nome: a.account_nome || '', pagina_id: a.pagina_id || '', instagram_id: a.instagram_id || '', valuta: a.valuta || 'EUR', token: '' })
  const campo = (k, ph) => <input value={v[k]} onChange={e => setV(x => ({ ...x, [k]: e.target.value }))} placeholder={ph} className="input w-full" />
  const salva = async () => {
    const { error } = await supabase.rpc('mkt_pubblicita_collega', { p_piattaforma: a.piattaforma, p_account_id: v.account_id, p_account_nome: v.account_nome, p_pagina_id: v.pagina_id, p_instagram_id: v.instagram_id, p_valuta: v.valuta, p_token: v.token, p_scade_il: null })
    if (error) return toast.error(error.message); toast.success('Salvato'); onFatto(); onChiudi()
  }
  return (
    <Finestra titolo={`Collega ${PIATTAFORME[a.piattaforma]}`} onChiudi={onChiudi}>
      <div className="space-y-3 text-sm">
        {a.piattaforma === 'meta'
          ? <p className="text-gray-600">Serve l'ID dell'account pubblicitario (inizia con «act_»), l'ID della pagina Facebook e un token di sistema con il permesso «ads_management». Il manuale spiega dove trovarli (sezione «Campagne a pagamento»).</p>
          : <p className="text-gray-600">Per ora su questa piattaforma le campagne si caricano a mano: basta scrivere l'account per ricordarlo e la valuta.</p>}
        {campo('account_id', a.piattaforma === 'meta' ? 'ID account (act_…)' : 'ID account')}
        {campo('account_nome', 'Nome dell’account (facoltativo)')}
        {a.piattaforma === 'meta' && <>{campo('pagina_id', 'ID della pagina Facebook')}{campo('instagram_id', 'ID account Instagram (facoltativo)')}</>}
        {campo('valuta', 'Valuta (es. EUR)')}
        {a.piattaforma === 'meta' && <input type="password" value={v.token} onChange={e => setV(x => ({ ...x, token: e.target.value }))} placeholder={a.collegato ? 'Nuovo token (vuoto = lascia quello di prima)' : 'Token di accesso'} className="input w-full" />}
        <button onClick={salva} disabled={!v.account_id} className="btn-primary w-full disabled:opacity-50">Salva</button>
      </div>
    </Finestra>
  )
}
