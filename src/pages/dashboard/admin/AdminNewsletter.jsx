import { Fragment, useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Mail, UserCheck, AtSign, Download, FileDown, Ban, History } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader, SearchInput } from '@/components/shared'
import { formatDate } from '@/lib/utils'

import { etichettaBreve } from '@/lib/lingue'
const LINGUA = new Proxy({}, { get: (_, l) => etichettaBreve(l) })
const GUIDE = {}

// Iscritti alla newsletter e contatti arrivati dalle guide gratuite (tabella mkt_contatti del modulo)
// Supabase restituisce al massimo 1000 righe per richiesta: si leggono a pagine, altrimenti oltre i 1000 iscritti i numeri sarebbero sbagliati
async function tutteLeRighe(tabella, colonne, ordine) {
  const out = []
  for (let da = 0; ; da += 1000) {
    const { data, error } = await supabase.from(tabella).select(colonne).order(ordine).range(da, da + 999)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < 1000) return out
  }
}
async function fetchTutto() {
  const [contatti, richieste, bloccate] = await Promise.all([
    tutteLeRighe('mkt_contatti', 'id, nome, email, lingua, newsletter, newsletter_consenso_il, fonte, created_at, escluso', 'id'),
    tutteLeRighe('mkt_richieste_guide', 'id, contatto_id, guida', 'id'),
    tutteLeRighe('mkt_email_bloccate', 'email, motivo, il', 'email'),
  ])
  const bloccata = Object.fromEntries((bloccate || []).map(b => [b.email, b]))
  const guideDi = {}
  for (const r of richieste || []) (guideDi[r.contatto_id] ||= new Set()).add(r.guida)
  return (contatti || []).map(c => ({ chiave: 'c' + c.id, nome: c.nome || '', email: c.email, tipo: c.fonte ? `Dal sito (${c.fonte})` : 'Dal sito',
    newsletter: c.newsletter && !c.escluso, lingua: c.lingua, dal: c.newsletter_consenso_il || c.created_at, guide: [...(guideDi[c.id] || [])], fonte: c.fonte,
    id: c.id, escluso: c.escluso, bloccata: bloccata[c.email]?.motivo || null }))
    .sort((a, b) => new Date(b.dal) - new Date(a.dal))
}

function csv(righe) {
  const testa = ['Nome', 'Email', 'Tipo', 'Newsletter', 'Lingua', 'Dal', 'Guide richieste']
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`
  const testo = [testa, ...righe.map(r => [r.nome, r.email, r.tipo, r.newsletter ? 'sì' : 'no', r.lingua, r.dal?.slice(0, 10), r.guide.map(g => GUIDE[g] || g).join(', ')])].map(r => r.map(q).join(';')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + testo], { type: 'text/csv;charset=utf-8' }))
  a.download = `iscritti-newsletter-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
}

/** Persone → Iscritti alla newsletter: chi riceve la newsletter e chi ha chiesto solo una guida. */
export default function AdminNewsletter() {
  const { data = [], isLoading, error } = useQuery({ queryKey: ['admin-newsletter'], queryFn: fetchTutto })
  const [filtro, setFiltro] = useState('newsletter')
  const [cerca, setCerca] = useState('')
  const [aperta, setAperta] = useState(null)
  // 2.0.6: gli esclusi (prova, staff, tecnico) e gli indirizzi bloccati (rimbalzo, spam) stanno in una scheda a parte e non contano
  const fuori = r => r.escluso || r.bloccata
  const iscritte = data.filter(r => r.newsletter && !fuori(r))
  const soloGuide = data.filter(r => !r.newsletter && !fuori(r))
  const schede = [
    ['newsletter', 'Ricevono la newsletter', iscritte.length],
    ['guide', 'Solo guide (senza newsletter)', soloGuide.length],
    ['fuori', 'Esclusi e bloccati', data.filter(fuori).length],
  ]
  const righe = useMemo(() => {
    let r = filtro === 'guide' ? soloGuide : filtro === 'fuori' ? data.filter(fuori) : iscritte
    const c = cerca.trim().toLowerCase()
    return c ? r.filter(x => `${x.nome} ${x.email}`.toLowerCase().includes(c)) : r
  }, [data, filtro, cerca]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-6">
      <PageHeader title="Iscritti alla newsletter" subtitle="Chi riceve la newsletter e chi ha lasciato l'email per una guida gratuita."
        action={<button onClick={() => csv(righe)} className="btn-secondary inline-flex items-center gap-2"><FileDown className="w-4 h-4" />Esporta CSV</button>} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4"><p className="text-xs text-gray-500 inline-flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" />Ricevono la newsletter</p><p className="mt-1 text-2xl font-semibold text-gray-900">{iscritte.length}</p></div>
        <div className="card p-4"><p className="text-xs text-gray-500 inline-flex items-center gap-1.5"><UserCheck className="w-3.5 h-3.5" />Nuovi negli ultimi 30 giorni</p><p className="mt-1 text-2xl font-semibold text-gray-900">{iscritte.filter(r => new Date(r.dal) > new Date(Date.now() - 30 * 864e5)).length}</p></div>
        <div className="card p-4"><p className="text-xs text-gray-500 inline-flex items-center gap-1.5"><AtSign className="w-3.5 h-3.5" />Solo guide (senza newsletter)</p><p className="mt-1 text-2xl font-semibold text-gray-900">{soloGuide.length}</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {schede.map(([id, label, n]) => (
            <button key={id} onClick={() => setFiltro(id)} className={`rounded-full px-3.5 py-1.5 text-sm ${filtro === id ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'}`}>{label} <span className="opacity-70">{n}</span></button>
          ))}
        </div>
        <div className="w-full sm:w-72"><SearchInput value={cerca} onChange={setCerca} placeholder="Cerca nome o email" /></div>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-gray-100 text-left text-xs text-gray-500"><th className="px-4 py-3 font-medium">Persona</th><th className="px-4 py-3 font-medium">Tipo</th><th className="px-4 py-3 font-medium">Lingua</th><th className="px-4 py-3 font-medium">Dal</th><th className="px-4 py-3 font-medium">Guide richieste</th><th className="px-4 py-3 font-medium">Nei numeri</th></tr></thead>
          <tbody>
            {isLoading && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">Caricamento…</td></tr>}
            {error && <tr><td colSpan={6} className="px-4 py-8 text-center text-red-600">Non riesco a leggere gli iscritti: {error.message}</td></tr>}
            {!isLoading && !error && righe.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">Nessuno, per ora.</td></tr>}
            {righe.map(r => (
              <Fragment key={r.chiave}>
              <tr className="border-b border-gray-50">
                <td className="px-4 py-3"><p className="font-medium text-gray-900">{r.nome || '—'}</p><p className="text-gray-500">{r.email}</p></td>
                <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${r.newsletter ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{r.tipo}</span>
                  {r.bloccata && <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700" title="Non riceve più email di marketing. Torna solo se si iscrive di nuovo e conferma dal link."><Ban className="h-3 w-3" />{r.bloccata === 'spam' ? 'Ha segnalato spam' : 'Indirizzo che rimbalza'}</span>}</td>
                <td className="px-4 py-3">{LINGUA[r.lingua] || r.lingua || '—'}</td>
                <td className="px-4 py-3 text-gray-600">{r.dal ? formatDate(r.dal) : '—'}</td>
                <td className="px-4 py-3 text-gray-600">{r.guide.length ? <span className="inline-flex flex-wrap gap-1">{r.guide.map(g => <span key={g} className="inline-flex items-center gap-1 rounded bg-gray-100 px-1.5 py-0.5 text-xs"><Download className="w-3 h-3" />{GUIDE[g] || g}</span>)}</span> : '—'}</td>
                <td className="px-4 py-3"><div className="flex items-center gap-2"><Escludi riga={r} />
                  <button onClick={() => setAperta(aperta === r.email ? null : r.email)} title="Storico dei consensi" className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><History className="h-4 w-4" /></button></div></td>
              </tr>
              {aperta === r.email && <tr className="border-b border-gray-50 bg-gray-50/60"><td colSpan={6} className="px-4 py-3"><Consensi email={r.email} /></td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const MOTIVI = { prova: 'Fuori: account di prova', tecnico: 'Fuori: indirizzo tecnico', staff: 'Fuori: staff' }

/** Contatto escluso dai numeri, dalle campagne e dal CRM (prova, tecnico). Lo staff è escluso da solo. */
function Escludi({ riga }) {
  const qc = useQueryClient()
  const cambia = useMutation({
    mutationFn: async motivo => { const { error } = await supabase.rpc('mkt_contatto_escludi', { p_id: riga.id, p_motivo: motivo || null }); if (error) throw error; return motivo },
    onSuccess: m => { qc.invalidateQueries({ queryKey: ['admin-newsletter'] }); toast.success(m ? 'Escluso: non riceve campagne e non conta nei numeri' : 'Di nuovo nei numeri') },
    onError: e => toast.error(e.message),
  })
  if (riga.escluso === 'staff') return <span className="text-xs text-gray-500">{MOTIVI.staff}</span>
  return (
    <select value={riga.escluso || ''} onChange={e => cambia.mutate(e.target.value)} disabled={cambia.isPending}
      className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700">
      <option value="">Conta</option>
      <option value="prova">{MOTIVI.prova}</option>
      <option value="tecnico">{MOTIVI.tecnico}</option>
    </select>
  )
}

const DOVE = { 'prima-del-registro': 'Già presente prima del registro', 'conferma (doppio consenso)': 'Confermato dal link nell\'email', disiscrizione: 'Si è disiscritto', rimbalzo: 'Indirizzo che rimbalza', spam: 'Ha segnalato spam', pannello: 'Dal pannello', sistema: 'Automatico' }

/** Registro dei consensi di un indirizzo: si legge soltanto, nessuno lo può cambiare. */
function Consensi({ email }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ['mkt-consensi', email],
    queryFn: async () => { const { data, error } = await supabase.from('mkt_consensi').select('id, canale, dato, dove, versione_testo, creato_il').eq('email', email).order('creato_il', { ascending: false }); if (error) throw error; return data },
  })
  if (isLoading) return <p className="text-xs text-gray-400">Caricamento…</p>
  if (!data.length) return <p className="text-xs text-gray-500">Nessun consenso registrato.</p>
  return (
    <ul className="space-y-1 text-xs text-gray-600">
      {data.map(c => (
        <li key={c.id}><span className={c.dato ? 'font-medium text-emerald-700' : 'font-medium text-gray-700'}>{c.dato ? 'Consenso dato' : 'Consenso tolto'}</span>
          {' · '}{formatDate(c.creato_il)} · {DOVE[c.dove] || c.dove}{c.canale === 'secondo' ? ' (secondo pubblico)' : ''}
          {c.versione_testo && c.versione_testo !== 'prima-del-registro' && <span className="block text-gray-400">Testo mostrato: «{c.versione_testo}»</span>}</li>
      ))}
    </ul>
  )
}
