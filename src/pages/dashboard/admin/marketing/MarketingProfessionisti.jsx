import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Upload, Send, Search, ShieldCheck, Gift, Megaphone, Mail, Users, Copy, Plus, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'

const FONTI = { sito: 'Dal sito', lista: 'Lista con consenso', personale: 'Invito personale' }
const STATI = {
  nuovo: ['Nuovo', 'bg-gray-100 text-gray-700'], in_serie: ['Riceve le email', 'bg-blue-50 text-blue-700'], invitato: ['Invitato', 'bg-blue-50 text-blue-700'],
  iscritto: ['Iscritto', 'bg-emerald-50 text-emerald-700'], abbonato: ['Abbonato', 'bg-emerald-100 text-emerald-800'], disiscritto: ['Disiscritto', 'bg-amber-50 text-amber-700'], rimbalzata: ['Email sbagliata', 'bg-red-50 text-red-700'],
}
const CATEGORIE = ['avvocato', 'mediatore', 'psicologo', 'ctu', 'investigatore', 'traduttore', 'coach']
const dataIt = d => d ? new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const Bollino = ({ stato }) => { const [t, c] = STATI[stato] || [stato, 'bg-gray-100 text-gray-700']; return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${c}`}>{t}</span> }
const Numero = ({ n, label, nota }) => <div className="card p-4"><p className="text-2xl font-bold text-gray-900">{n}</p><p className="text-sm text-gray-600">{label}</p>{nota && <p className="mt-0.5 text-xs text-gray-400">{nota}</p>}</div>

/** Persone → Contattil pubblico generale: chi non è ancora iscritto, solo con consenso (o invito personale singolo). */
export function ContattiProfessionisti() {
  const qc = useQueryClient()
  const [cerca, setCerca] = useState(''); const [fonte, setFonte] = useState('')
  const [finestra, setFinestra] = useState(null)
  const { data: righe = [] } = useQuery({
    queryKey: ['contatti-pro'],
    queryFn: async () => (await supabase.from('contatti_pro').select('*').order('created_at', { ascending: false })).data || [],
  })
  const filtrate = righe.filter(r => (!fonte || r.fonte === fonte) && (!cerca || `${r.nome} ${r.cognome} ${r.email} ${r.citta}`.toLowerCase().includes(cerca.toLowerCase())))
  const iscritti = righe.filter(r => ['iscritto', 'abbonato'].includes(r.stato)).length
  return (
    <div className="space-y-5">
      <PageHeader title="Contattil pubblico generale" subtitle="Avvocati, mediatori, psicologi e altril pubblico generale non ancora iscritti. Le email partono solo a chi ha dato il consenso." />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Numero n={righe.length} label="Contatti" nota={`${righe.filter(r => r.consenso_il).length} con il consenso registrato`} />
        <Numero n={righe.filter(r => r.stato === 'in_serie' || r.stato === 'invitato').length} label="Stanno ricevendo le email" />
        <Numero n={iscritti} label="Si sono iscritti" nota={righe.length ? `${Math.round(iscritti / righe.length * 100)}% dei contatti` : ''} />
        <Numero n={righe.filter(r => r.stato === 'abbonato').length} label="Hanno l'abbonamento" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" /><input value={cerca} onChange={e => setCerca(e.target.value)} placeholder="Cerca nome, email, città" className="input w-full pl-9" /></div>
        <select value={fonte} onChange={e => setFonte(e.target.value)} className="input w-auto"><option value="">Tutte le provenienze</option>{Object.entries(FONTI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <button onClick={() => setFinestra('importa')} className="btn-secondary inline-flex items-center gap-2 text-sm"><Upload className="h-4 w-4" />Importa lista</button>
        <button onClick={() => setFinestra('invita')} className="btn-primary inline-flex items-center gap-2 text-sm"><Send className="h-4 w-4" />Invita un professionista</button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-100 text-left text-xs uppercase text-gray-500"><tr>
            <th className="px-4 py-3">Professionista</th><th className="px-4 py-3">Categoria</th><th className="px-4 py-3">Città</th><th className="px-4 py-3">Provenienza</th><th className="px-4 py-3">Consenso</th><th className="px-4 py-3">Stato</th>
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
      <p className="text-xs text-gray-500">Chi lascia l'email nella pagina «Diventa professionista» entra qui da solo, con il consenso. Ogni email ha il link per disiscriversi: chi si disiscrive non riceve più niente.</p>
      {finestra === 'importa' && <Importa onChiudi={() => setFinestra(null)} onFatto={() => qc.invalidateQueries({ queryKey: ['contatti-pro'] })} />}
      {finestra === 'invita' && <Invita onChiudi={() => setFinestra(null)} onFatto={() => qc.invalidateQueries({ queryKey: ['contatti-pro'] })} />}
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
    const { data, error } = await supabase.rpc('contatti_pro_importa', { p_csv: testo, p_fornitore: fornitore })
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
  const [v, setV] = useState({ nome: '', cognome: '', email: '', categoria: 'avvocato', messaggio: 'Ciao, ti scrivo perché con Divorzio Facile aiutiamo donne che si separano a trovare professionisti seri e verificati. Mi piacerebbe che ci fossi anche tu: ti lascio il link per vedere come funziona.' })
  const invia = async () => {
    const { error } = await supabase.rpc('contatti_pro_invita', { p_dati: v })
    if (error) return toast.error(error.message)
    toast.success('Invito inviato'); onFatto(); onChiudi()
  }
  const campo = (k, props) => <input value={v[k]} onChange={e => setV(x => ({ ...x, [k]: e.target.value }))} className="input w-full" {...props} />
  return (
    <Finestra titolo="Invita un professionista che conosci" onChiudi={onChiudi}>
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

export function ProSerie() {
  const { data: email = [] } = useQuery({
    queryKey: ['serie-pro'],
    queryFn: async () => (await supabase.from('email_automatiche').select('evento, attiva, titolo, quando, ordine').eq('gruppo', 'serie_pro').order('ordine')).data || [],
  })
  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="Email di benvenuto" subtitle="Le 4 email ail pubblico generale non ancora iscritti" />
      <p className="text-sm text-gray-600">Chi lascia l'email sul sito o arriva da una lista con consenso riceve queste 4 email in due settimane. Si fermano da sole appena si iscrive. I testi si modificano in <Link to="/dashboard/admin/marketing/email-automatiche" className="text-bordeaux-700 underline">Email automatiche</Link>, gruppo «Generale: benvenuto».</p>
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

export function ProNewsletter() {
  const { data: lista = [] } = useQuery({
    queryKey: ['newsletter-pro'],
    queryFn: async () => (await supabase.from('campagne_email').select('id, titolo, stato, programmata_il, inviata_il, n_destinatari, n_aperte, n_click').eq('destinatari', 'contatti_pro').order('programmata_il', { ascending: false })).data || [],
  })
  const STATO = { da_approvare: ['Da approvare', 'bg-amber-50 text-amber-700'], programmata: ['Programmata', 'bg-blue-50 text-blue-700'], inviata: ['Inviata', 'bg-emerald-50 text-emerald-700'], scartata: ['Scartata', 'bg-gray-100 text-gray-500'] }
  return (
    <div className="space-y-4">
      <PageHeader title="Newsletter · professionisti" subtitle="Ail pubblico generale non ancora iscritti che hanno dato il consenso" />
      <p className="max-w-3xl text-sm text-gray-600">Ogni 2 settimane l'IA prepara una newsletter per il pubblico generale: novità della piattaforma, quante richieste arrivano, consigli per farsi trovare. La approvi in <Link to="/dashboard/admin/marketing/pro/in-attesa" className="text-bordeaux-700 underline">Contenuti → Generale → Da approvare</Link>, come le altre. Va ai contatti con consenso che non si sono ancora iscritti.</p>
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
            {!lista.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-gray-500">La prima arriva lunedì</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ProCollega({ soloPremio = false }) {
  const qc = useQueryClient()
  const { data } = useQuery({
    queryKey: ['inviti-colleghi'],
    queryFn: async () => {
      const [{ data: imp }, { data: inviti }] = await Promise.all([
        supabase.from('impostazioni_sito').select('valore').eq('chiave', 'pro_invito_mesi_gratis').maybeSingle(),
        supabase.from('v_inviti_colleghi').select('*').order('created_at', { ascending: false }),
      ])
      return { mesi: imp?.valore ?? '1', inviti: inviti || [] }
    },
  })
  const [mesi, setMesi] = useState(null)
  const valore = mesi ?? data?.mesi ?? '1'
  const inviti = data?.inviti || []
  const salva = async () => {
    const { error } = await supabase.from('impostazioni_sito').upsert({ chiave: 'pro_invito_mesi_gratis', valore: String(valore), aggiornato_il: new Date().toISOString() })
    if (error) return toast.error(error.message)
    toast.success('Salvato'); qc.invalidateQueries({ queryKey: ['inviti-colleghi'] })
  }
  if (soloPremio) return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Invita un collega" subtitle="Il premio per il pubblico generale che portano un collega" />
      <div className="card space-y-3 p-6">
        <p className="text-sm text-gray-600">Ogni professionista iscritto ha nella sua area un link personale «Invita un collega». Quando un collega arriva dal link, si iscrive e paga l'abbonamento, chi l'ha invitato riceve dei mesi gratis, aggiunti da soli al suo abbonamento.</p>
        <div className="flex items-end gap-3">
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Mesi gratis per ogni collega abbonato</span><input type="number" min={0} max={12} value={valore} onChange={e => setMesi(e.target.value)} className="input w-32" /></label>
          <button onClick={salva} className="btn-primary">Salva</button>
        </div>
        <p className="text-xs text-gray-500">0 = premio spento (il link resta, ma non dà mesi gratis).</p>
      </div>
    </div>
  )
  return (
    <div className="space-y-5">
      <PageHeader title="Invita un collega" subtitle="Colleghi arrivati dal link personale deil pubblico generale iscritti. Il premio si imposta in Impostazioni marketing → Generale." />
      <div className="grid grid-cols-3 gap-4 md:max-w-3xl">
        <Numero n={inviti.length} label="Colleghi arrivati dal link" />
        <Numero n={inviti.filter(i => i.stato === 'abbonato').length} label="Hanno l'abbonamento" />
        <Numero n={inviti.filter(i => i.mesi_regalati > 0).reduce((a, i) => a + i.mesi_regalati, 0)} label="Mesi regalati" />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-100 text-left text-xs uppercase text-gray-500"><tr><th className="px-4 py-3">Chi ha invitato</th><th className="px-4 py-3">Collega</th><th className="px-4 py-3">Arrivato il</th><th className="px-4 py-3">Stato</th><th className="px-4 py-3 text-right">Mesi regalati</th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {inviti.map(i => (
              <tr key={i.id}>
                <td className="px-4 py-3 font-medium text-gray-900">{i.invitante_nome}</td><td className="px-4 py-3 text-gray-700">{i.invitato_nome}</td>
                <td className="px-4 py-3 text-gray-700">{dataIt(i.created_at)}</td><td className="px-4 py-3"><Bollino stato={i.stato} /></td><td className="px-4 py-3 text-right">{i.mesi_regalati || '—'}</td>
              </tr>
            ))}
            {!inviti.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-gray-500">Ancora nessun collega invitato</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ProPubblicita() {
  const qc = useQueryClient()
  const [nuova, setNuova] = useState(false)
  const { data: campagne = [] } = useQuery({
    queryKey: ['campagne-pubblicita'],
    queryFn: async () => (await supabase.from('v_campagne_pubblicita').select('*').order('created_at', { ascending: false })).data || [],
  })
  const copia = t => { navigator.clipboard.writeText(t); toast.success('Copiato') }
  return (
    <div className="space-y-5">
      <PageHeader title="Pubblicità" subtitle="Campagne a pagamento rivolte ail pubblico generale, con link tracciato" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-3xl text-sm text-gray-600">Le campagne a pagamento si creano e si pagano su LinkedIn o Google. Qui l'IA prepara i testi e il link tracciato da usare: così vedi quantil pubblico generale ha portato ogni campagna e quanto è costato ognuno.</p>
        <button onClick={() => setNuova(true)} className="btn-primary inline-flex items-center gap-2 text-sm"><Plus className="h-4 w-4" />Nuova campagna</button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {campagne.map(c => (
          <div key={c.id} className="card space-y-3 p-5">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-semibold text-gray-900">{c.nome}</p><p className="text-xs capitalize text-gray-500">{c.piattaforma} · {c.pubblico}</p></div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${c.stato === 'attiva' ? 'bg-emerald-50 text-emerald-700' : c.stato === 'finita' ? 'bg-gray-100 text-gray-500' : 'bg-amber-50 text-amber-700'}`}>{c.stato === 'attiva' ? 'In corso' : c.stato === 'finita' ? 'Finita' : 'Da avviare'}</span>
            </div>
            <div className="rounded-lg bg-gray-50 p-3 text-sm"><p className="font-medium text-gray-900">{c.titolo_annuncio}</p><p className="mt-1 text-gray-700">{c.testo_annuncio}</p></div>
            <div className="flex items-center gap-2 text-xs"><code className="flex-1 truncate rounded bg-gray-100 px-2 py-1 text-gray-700">{c.link}</code><button onClick={() => copia(c.link)} className="inline-flex items-center gap-1 text-bordeaux-700"><Copy className="h-3.5 w-3.5" />Copia link</button></div>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[['Visite', c.visite], ['Iscritti', c.iscritti], ['Abbonati', c.abbonati], ['Costo per abbonato', c.spesa && c.abbonati ? `${Math.round(c.spesa / c.abbonati)} €` : '—']].map(([l, v]) => (
                <div key={l} className="rounded-lg border border-gray-100 py-2"><p className="text-lg font-bold text-gray-900">{v ?? 0}</p><p className="text-[11px] text-gray-500">{l}</p></div>
              ))}
            </div>
          </div>
        ))}
        {!campagne.length && <p className="text-sm text-gray-500">Nessuna campagna.</p>}
      </div>
      {nuova && <NuovaCampagna onChiudi={() => setNuova(false)} onFatto={() => qc.invalidateQueries({ queryKey: ['campagne-pubblicita'] })} />}
    </div>
  )
}

function NuovaCampagna({ onChiudi, onFatto }) {
  const [v, setV] = useState({ nome: '', piattaforma: 'linkedin', pubblico: 'avvocati di famiglia', spesa: '' })
  const crea = async () => {
    const { error } = await supabase.rpc('campagna_pubblicita_crea', { p_dati: v })
    if (error) return toast.error(error.message)
    toast.success('Creata: l\'IA prepara i testi entro lunedì'); onFatto(); onChiudi()
  }
  return (
    <Finestra titolo="Nuova campagna" onChiudi={onChiudi}>
      <div className="space-y-3 text-sm">
        <input value={v.nome} onChange={e => setV(x => ({ ...x, nome: e.target.value }))} placeholder="Nome (es. Avvocati Milano dicembre)" className="input w-full" />
        <select value={v.piattaforma} onChange={e => setV(x => ({ ...x, piattaforma: e.target.value }))} className="input w-full"><option value="linkedin">LinkedIn</option><option value="google">Google</option><option value="facebook">Facebook / Instagram</option></select>
        <input value={v.pubblico} onChange={e => setV(x => ({ ...x, pubblico: e.target.value }))} placeholder="A chi si rivolge" className="input w-full" />
        <input type="number" value={v.spesa} onChange={e => setV(x => ({ ...x, spesa: e.target.value }))} placeholder="Budget previsto (€)" className="input w-full" />
        <button disabled={!v.nome} onClick={crea} className="btn-primary w-full disabled:opacity-50">Crea e prepara i testi</button>
      </div>
    </Finestra>
  )
}

/** Risultati → Generale → Panoramica: come va il marketing verso il pubblico generale, settimana per settimana */
export function ProPanoramica() {
  const { data: sett = [] } = useQuery({
    queryKey: ['mkt-ia-numeri'],
    queryFn: async () => { const { data, error } = await supabase.rpc('marketing_numeri_settimane', { p_settimane: 8 }); if (error) throw error; return data || [] },
  })
  const { data: contatti = [] } = useQuery({ queryKey: ['contatti-pro'], queryFn: async () => (await supabase.from('contatti_pro').select('*')).data || [] })
  const somma = k => sett.reduce((n, s) => n + (Number(s[k]) || 0), 0)
  const fonti = Object.entries(contatti.reduce((o, c) => ({ ...o, [c.fonte]: (o[c.fonte] || 0) + 1 }), {}))
  return (
    <div className="space-y-5">
      <PageHeader title="Risultati · professionisti" subtitle="Ultime 8 settimane: contatti, iscrizioni e abbonamenti deil pubblico generale" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Numero n={somma('contatti_professionisti')} label="Contatti nuovi" nota="hanno lasciato l'email o arrivano da una lista" />
        <Numero n={somma('iscrizioni_professionisti')} label="Candidature" />
        <Numero n={somma('abbonamenti_nuovi')} label="Abbonamenti nuovi" />
        <Numero n={contatti.filter(c => ['in_serie', 'nuovo'].includes(c.stato)).length} label="Ricevono le email" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card overflow-x-auto">
          <p className="px-4 pt-4 font-semibold text-gray-900">Settimana per settimana</p>
          <table className="mt-2 w-full text-sm">
            <thead className="border-b border-gray-100 text-left text-xs uppercase text-gray-500"><tr><th className="px-4 py-2">Settimana</th><th className="px-4 py-2 text-right">Contatti</th><th className="px-4 py-2 text-right">Candidature</th><th className="px-4 py-2 text-right">Abbonamenti</th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {sett.map(s => <tr key={s.settimana}><td className="px-4 py-2 text-gray-700">{dataIt(s.settimana)}</td><td className="px-4 py-2 text-right">{s.contatti_professionisti ?? 0}</td><td className="px-4 py-2 text-right">{s.iscrizioni_professionisti ?? 0}</td><td className="px-4 py-2 text-right">{s.abbonamenti_nuovi ?? 0}</td></tr>)}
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
