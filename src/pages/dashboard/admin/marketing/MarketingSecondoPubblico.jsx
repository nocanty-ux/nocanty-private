import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Upload, Send, Search, ShieldCheck, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'

// Secondo pubblico (aggiunta): contatti, email di benvenuto, newsletter e risultati dedicati
const FONTI = { sito: 'Dal sito', lista: 'Lista con consenso', personale: 'Invito personale' }
const STATI = {
  da_confermare: ['Deve confermare', 'bg-amber-50 text-amber-700'], nuovo: ['Nuovo', 'bg-gray-100 text-gray-700'], in_serie: ['Riceve le email', 'bg-blue-50 text-blue-700'], invitato: ['Invitato', 'bg-blue-50 text-blue-700'],
  iscritto: ['Iscritto', 'bg-emerald-50 text-emerald-700'], abbonato: ['Cliente pagante', 'bg-emerald-100 text-emerald-800'], disiscritto: ['Disiscritto', 'bg-amber-50 text-amber-700'], rimbalzata: ['Email sbagliata', 'bg-red-50 text-red-700'],
}
// [PERSONALIZZA] categorie del secondo pubblico (domanda B3)
const CATEGORIE = ['Aspiranti imprenditori', 'Imprenditori', 'Consulenti']
const dataIt = d => d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const Bollino = ({ stato }) => { const [t, c] = STATI[stato] || [stato, 'bg-gray-100 text-gray-700']; return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${c}`}>{t}</span> }
const Numero = ({ n, label, nota }) => <div className="card p-4"><p className="text-2xl font-bold text-gray-900">{n}</p><p className="text-sm text-gray-600">{label}</p>{nota && <p className="mt-0.5 text-xs text-gray-400">{nota}</p>}</div>

/** Persone → Contatti del pubblico Academy: chi non è ancora iscritto, solo con consenso (o invito personale singolo). */
export function ContattiSecondo() {
  const qc = useQueryClient()
  const [cerca, setCerca] = useState(''); const [fonte, setFonte] = useState('')
  const [finestra, setFinestra] = useState(null)
  const { data: righe = [] } = useQuery({
    queryKey: ['contatti-secondo'],
    queryFn: async () => (await supabase.from('mkt_contatti_secondo').select('*').order('created_at', { ascending: false })).data || [],
  })
  const filtrate = righe.filter(r => (!fonte || r.fonte === fonte) && (!cerca || `${r.nome} ${r.cognome} ${r.email} ${r.citta}`.toLowerCase().includes(cerca.toLowerCase())))
  const iscritti = righe.filter(r => ['iscritto', 'abbonato'].includes(r.stato)).length
  return (
    <div className="space-y-5">
      <PageHeader title="Contatti · Academy" subtitle="Academy: persone non ancora iscritte. Le email partono solo a chi ha dato il consenso." />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Numero n={righe.length} label="Contatti" nota={`${righe.filter(r => r.consenso_il).length} con il consenso registrato`} />
        <Numero n={righe.filter(r => r.stato === 'in_serie' || r.stato === 'invitato').length} label="Stanno ricevendo le email" />
        <Numero n={iscritti} label="Si sono iscritti" nota={righe.length ? `${Math.round(iscritti / righe.length * 100)}% dei contatti` : ''} />
        <Numero n={righe.filter(r => r.stato === 'abbonato').length} label="Clienti paganti" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" /><input value={cerca} onChange={e => setCerca(e.target.value)} placeholder="Cerca nome, email, città" className="input w-full pl-9" /></div>
        <select value={fonte} onChange={e => setFonte(e.target.value)} className="input w-auto"><option value="">Tutte le provenienze</option>{Object.entries(FONTI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <button onClick={() => setFinestra('importa')} className="btn-secondary inline-flex items-center gap-2 text-sm"><Upload className="h-4 w-4" />Importa lista</button>
        <button onClick={() => setFinestra('invita')} className="btn-primary inline-flex items-center gap-2 text-sm"><Send className="h-4 w-4" />Invita una persona</button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-100 text-left text-xs uppercase text-gray-500"><tr>
            <th className="px-4 py-3">Persona</th><th className="px-4 py-3">Categoria</th><th className="px-4 py-3">Città</th><th className="px-4 py-3">Provenienza</th><th className="px-4 py-3">Consenso</th><th className="px-4 py-3">Stato</th>
          </tr></thead>
          <tbody className="divide-y divide-gray-50">
            {filtrate.map(r => (
              <tr key={r.id}>
                <td className="px-4 py-3"><p className="font-medium text-gray-900">{r.nome} {r.cognome}</p><p className="text-xs text-gray-500">{r.email}</p></td>
                <td className="px-4 py-3 capitalize text-gray-700">{r.categoria || '—'}</td>
                <td className="px-4 py-3 text-gray-700">{r.citta || '—'}</td>
                <td className="px-4 py-3 text-gray-700">{FONTI[r.fonte]}{r.fonte_dettaglio && <p className="text-xs text-gray-400">{r.fonte_dettaglio}</p>}</td>
                <td className="px-4 py-3 text-gray-700">{r.consenso_il ? <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />{dataIt(r.consenso_il)}</span> : <span className="text-xs text-gray-500">solo invito personale</span>}</td>
                <td className="px-4 py-3"><Bollino stato={r.stato} />{r.stato === 'in_serie' && <p className="mt-0.5 text-xs text-gray-400">email {r.serie_passo} di 4</p>}</td>
              </tr>
            ))}
            {!filtrate.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-gray-500">Nessun contatto</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">Chi lascia l'email nella pagina /academy del sito entra qui da solo, con il consenso. Ogni email ha il link per disiscriversi: chi si disiscrive non riceve più niente.</p>
      {finestra === 'importa' && <Importa onChiudi={() => setFinestra(null)} onFatto={() => qc.invalidateQueries({ queryKey: ['contatti-secondo'] })} />}
      {finestra === 'invita' && <Invita onChiudi={() => setFinestra(null)} onFatto={() => qc.invalidateQueries({ queryKey: ['contatti-secondo'] })} />}
    </div>
  )
}

function Finestra({ titolo, onChiudi, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onChiudi}>
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="font-semibold text-gray-900">{titolo}</h3><button onClick={onChiudi}><X className="h-5 w-5 text-gray-400" /></button></div>
        {children}
      </div>
    </div>
  )
}

function Importa({ onChiudi, onFatto }) {
  const [file, setFile] = useState(null); const [fornitore, setFornitore] = useState(''); const [dichiaro, setDichiaro] = useState(false)
  const importa = async () => {
    const testo = await file.text()
    const { data, error } = await supabase.rpc('mkt_contatti_secondo_importa', { p_csv: testo, p_fornitore: fornitore })
    if (error) return toast.error(error.message)
    toast.success(`Importati ${data?.importati ?? 0} contatti (${data?.scartati ?? 0} scartati)`); onFatto(); onChiudi()
  }
  return (
    <Finestra titolo="Importa una lista con consenso" onChiudi={onChiudi}>
      <div className="space-y-4 text-sm">
        <p className="text-gray-600">File CSV con le colonne <b>email, nome, cognome, categoria, città, data del consenso</b>. Le righe senza data del consenso vengono scartate.</p>
        <label className="block"><span className="mb-1 block font-medium text-gray-700">Da chi arriva la lista</span><input value={fornitore} onChange={e => setFornitore(e.target.value)} className="input w-full" placeholder="Nome del fornitore" /></label>
        <input type="file" accept=".csv,text/csv" onChange={e => setFile(e.target.files?.[0] || null)} />
        <label className="flex items-start gap-2 text-gray-700"><input type="checkbox" checked={dichiaro} onChange={e => setDichiaro(e.target.checked)} className="mt-0.5" />Il fornitore ci ha dato la prova scritta che queste persone hanno accettato di ricevere email promozionali da terzi.</label>
        <button disabled={!file || !fornitore || !dichiaro} onClick={importa} className="btn-primary w-full disabled:opacity-50">Importa</button>
      </div>
    </Finestra>
  )
}

function Invita({ onChiudi, onFatto }) {
  // La categoria parte dalla prima: è quella che la tendina mostra (con '' la tendina mostrerebbe la prima ma salverebbe vuoto)
  const [v, setV] = useState({ nome: '', cognome: '', email: '', categoria: CATEGORIE[0], messaggio: 'Ciao, mi piacerebbe presentarti Nocanty: ti lascio il link per vedere come funziona.' })
  const invia = async () => {
    const { error } = await supabase.rpc('mkt_contatti_secondo_invita', { p_dati: v })
    if (error) return toast.error(error.message)
    toast.success('Invito inviato'); onFatto(); onChiudi()
  }
  const campo = (k, props) => <input value={v[k]} onChange={e => setV(x => ({ ...x, [k]: e.target.value }))} className="input w-full" {...props} />
  return (
    <Finestra titolo="Invita una persona che conosci" onChiudi={onChiudi}>
      <div className="space-y-3 text-sm">
        <p className="text-gray-600">Un invito personale, uno alla volta, a una persona che conosci. Parte una sola email con il tuo nome: se non si iscrive non riceve altro.</p>
        <div className="grid grid-cols-2 gap-3">{campo('nome', { placeholder: 'Nome' })}{campo('cognome', { placeholder: 'Cognome' })}</div>
        {campo('email', { type: 'email', placeholder: 'Email' })}
        <select value={v.categoria} onChange={e => setV(x => ({ ...x, categoria: e.target.value }))} className="input w-full capitalize">{CATEGORIE.map(c => <option key={c}>{c}</option>)}</select>
        <textarea value={v.messaggio} onChange={e => setV(x => ({ ...x, messaggio: e.target.value }))} rows={4} className="input w-full" />
        <button disabled={!v.nome || !/@/.test(v.email)} onClick={invia} className="btn-primary w-full disabled:opacity-50">Invia l'invito</button>
      </div>
    </Finestra>
  )
}

export function SerieSecondo() {
  const { data: email = [] } = useQuery({
    queryKey: ['serie-secondo'],
    queryFn: async () => (await supabase.from('mkt_email_automatiche').select('evento, attiva, titolo, quando, ordine').eq('gruppo', 'serie_secondo').order('ordine')).data || [],
  })
  return (
    <div className="space-y-4">
      <PageHeader title="Email di benvenuto" subtitle="Le 4 email al pubblico Academy non ancora iscritti" />
      <p className="text-sm text-gray-600">Chi lascia l'email sul sito o arriva da una lista con consenso riceve queste 4 email in due settimane. Si fermano da sole appena si iscrive. I testi si modificano in <Link to="/dashboard/admin/marketing/email-automatiche" className="text-bordeaux-700 underline">Email automatiche</Link>, gruppo «Academy: benvenuto».</p>
      {email.map(e => (
        <div key={e.evento} className="card flex items-center gap-4 p-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bordeaux-50 text-sm font-bold text-bordeaux-700">{e.ordine}</div>
          <div className="flex-1"><p className="font-medium text-gray-900">{e.titolo}</p><p className="text-xs text-gray-500">{e.quando}</p></div>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${e.attiva ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>{e.attiva ? 'Accesa' : 'Spenta'}</span>
        </div>
      ))}
    </div>
  )
}

export function NewsletterSecondo() {
  const { data: lista = [] } = useQuery({
    queryKey: ['newsletter-secondo'],
    queryFn: async () => (await supabase.from('mkt_campagne_email').select('id, titolo, stato, programmata_il, inviata_il, n_destinatari, n_aperte, n_click').eq('destinatari', 'contatti_secondo').order('programmata_il', { ascending: false })).data || [],
  })
  const STATO = { da_approvare: ['Da approvare', 'bg-amber-50 text-amber-700'], programmata: ['Programmata', 'bg-blue-50 text-blue-700'], inviata: ['Inviata', 'bg-emerald-50 text-emerald-700'], scartata: ['Scartata', 'bg-gray-100 text-gray-500'] }
  return (
    <div className="space-y-4">
      <PageHeader title="Newsletter · Academy" subtitle="Al pubblico Academy non ancora iscritti che hanno dato il consenso" />
      <p className="max-w-3xl text-sm text-gray-600">Con il ritmo scelto all'installazione l'IA prepara una newsletter per il pubblico Academy. La approvi in <Link to="/dashboard/admin/marketing/secondo/in-attesa" className="text-bordeaux-700 underline">Da approvare (scegli Academy o Tutti)</Link>, come le altre. Va ai contatti con consenso che non si sono ancora iscritti.</p>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-100 text-left text-xs uppercase text-gray-500"><tr><th className="px-4 py-3">Newsletter</th><th className="px-4 py-3">Data</th><th className="px-4 py-3">Stato</th><th className="px-4 py-3 text-right">Inviate</th><th className="px-4 py-3 text-right">Aperte</th><th className="px-4 py-3 text-right">Clic</th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {lista.map(n => (
              <tr key={n.id}>
                <td className="px-4 py-3 font-medium text-gray-900"><Link to={`/dashboard/admin/marketing/email/${n.id}`} className="hover:underline">{n.titolo}</Link></td>
                <td className="px-4 py-3 text-gray-700">{dataIt(n.inviata_il || n.programmata_il)}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${(STATO[n.stato] || [])[1]}`}>{(STATO[n.stato] || [n.stato])[0]}</span></td>
                <td className="px-4 py-3 text-right">{n.n_destinatari || '—'}</td><td className="px-4 py-3 text-right">{n.n_aperte || '—'}</td><td className="px-4 py-3 text-right">{n.n_click || '—'}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-gray-500">Ancora nessuna newsletter</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Risultati → Academy → Panoramica: come va il marketing verso il pubblico Academy, settimana per settimana */
export function PanoramicaSecondo() {
  const { data: sett = [] } = useQuery({
    queryKey: ['mkt-ia-numeri'],
    queryFn: async () => { const { data, error } = await supabase.rpc('mkt_numeri_settimane', { p_settimane: 8 }); if (error) throw error; return data || [] },
  })
  const { data: contatti = [] } = useQuery({ queryKey: ['contatti-secondo'], queryFn: async () => (await supabase.from('mkt_contatti_secondo').select('*')).data || [] })
  const somma = k => sett.reduce((n, s) => n + (Number(s[k]) || 0), 0)
  const fonti = Object.entries(contatti.reduce((o, c) => ({ ...o, [c.fonte]: (o[c.fonte] || 0) + 1 }), {}))
  return (
    <div className="space-y-5">
      <PageHeader title="Risultati · Academy" subtitle="Ultime 8 settimane: contatti, iscrizioni e paganti del pubblico Academy" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Numero n={somma('contatti_secondo')} label="Contatti nuovi" nota="hanno lasciato l'email o arrivano da una lista" />
        <Numero n={somma('iscrizioni_secondo')} label="Iscrizioni al prodotto" nota="serve l'aggancio al prodotto" />
        <Numero n={somma('paganti_nuovi')} label="Paganti nuovi" nota="tutti i pubblici" />
        <Numero n={contatti.filter(c => ['in_serie', 'nuovo'].includes(c.stato)).length} label="Ricevono le email" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card overflow-x-auto">
          <p className="px-4 pt-4 font-semibold text-gray-900">Settimana per settimana</p>
          <table className="mt-2 w-full text-sm">
            <thead className="border-b border-gray-100 text-left text-xs uppercase text-gray-500"><tr><th className="px-4 py-2">Settimana</th><th className="px-4 py-2 text-right">Contatti</th><th className="px-4 py-2 text-right">Iscrizioni</th><th className="px-4 py-2 text-right">Paganti</th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {sett.map(s => <tr key={s.settimana}><td className="px-4 py-2 text-gray-700">{dataIt(s.settimana)}</td><td className="px-4 py-2 text-right">{s.contatti_secondo ?? 0}</td><td className="px-4 py-2 text-right">{s.iscrizioni_secondo ?? 0}</td><td className="px-4 py-2 text-right">{s.paganti_nuovi ?? 0}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="card p-4">
          <p className="font-semibold text-gray-900">Da dove arrivano i contatti</p>
          <div className="mt-3 space-y-2">
            {fonti.map(([f, n]) => (
              <div key={f} className="flex items-center gap-3 text-sm"><span className="w-36 text-gray-700">{FONTI[f] || f}</span>
                <div className="h-2 flex-1 rounded-full bg-gray-100"><div className="h-2 rounded-full bg-sky-600" style={{ width: `${Math.round(n / Math.max(contatti.length, 1) * 100)}%` }} /></div>
                <span className="w-8 text-right font-medium">{n}</span></div>
            ))}
            {!fonti.length && <p className="text-sm text-gray-500">Ancora nessun contatto.</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
