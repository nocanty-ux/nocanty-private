import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Zap, Pencil, Send, RotateCcw, Save, ChevronUp, Users, Briefcase, Heart, ShieldCheck, Download, Mail, Gift } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { useLingueAttive, etichettaLunga, lp } from '@/lib/lingue'

const GRUPPI = [
  ['principale', 'Al pubblico Imprenditori', Heart], ['tutti', 'Al pubblico Imprenditori e al pubblico Academy', Users],
  ['newsletter', 'A tutti gli iscritti alla newsletter', Mail],
  ['contatti', 'A chi chiede una guida gratuita (senza account)', Download],
  ['serie', "Serie di newsletter per chi ha lasciato l'email (portano all'iscrizione)", Send],
  ['dopo', 'Passaparola e recensioni (aggiunte)', Gift],
  ['secondo', 'Al pubblico Academy', Briefcase],
  ['serie_secondo', 'Academy: benvenuto e invito personale (a chi non è ancora iscritto, solo con consenso)', Briefcase],
  ['staff', 'Allo staff', ShieldCheck],
]
const VAR = { nome: 'nome di chi riceve', con: "l'altra persona", quando: 'data e ora', prodotto: 'cosa ha comprato', titolo: 'titolo', fino: 'data di scadenza', importo: 'importo', guida: 'titolo della guida', estratto: "riassunto dell'articolo", sconto: 'percentuale di sconto', voto: 'stelle', messaggio: "il messaggio scritto nell'invito", mesi: 'mesi gratis' }
const ESEMPIO = { nome: 'Marco', con: 'Antonio Nocera', quando: 'venerdì 11 dicembre, 10:30', prodotto: 'Prodotto di esempio', titolo: 'Titolo di esempio', fino: '28 dicembre 2026', importo: '49,00 EUR', guida: 'Guida di esempio', estratto: 'Estratto di esempio.', sconto: '10%', voto: '5', messaggio: 'Ciao, mi piacerebbe presentarti Nocanty.', mesi: '1' }
const riempi = t => (t || '').replace(/\{([a-z_]+)\}/g, (_, k) => ESEMPIO[k] ?? '')

function Interruttore({ acceso, onChange, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={acceso} disabled={disabled} onClick={() => onChange(!acceso)}
      className={`relative h-3.5 w-8 shrink-0 rounded-full transition-colors ${acceso ? 'bg-emerald-500' : 'bg-gray-300'} disabled:opacity-50`}>
      <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white shadow transition-all ${acceso ? 'left-5' : 'left-0.5'}`} />
    </button>
  )
}

function Anteprima({ t }) {
  return (
    <div className="rounded-2xl bg-brand-50 p-4">
      <div className="rounded-xl bg-white p-5 shadow-sm">
        <p className="mb-3 border-b border-gray-100 pb-3 text-sm"><span className="text-gray-400">Oggetto: </span><span className="font-semibold text-gray-900">{riempi(t.oggetto) || '—'}</span></p>
        <img src="/logo.png" alt="" className="mb-3 h-9" />
        <div className="space-y-3 text-[14px] leading-relaxed text-gray-800">
          {riempi(t.testo).split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
        </div>
        {t.pulsante && <span className="mt-4 inline-block rounded-full bg-[#14100e] px-5 py-2.5 text-sm font-bold text-white">{riempi(t.pulsante)}</span>}
      </div>
      <p className="mt-2 text-center text-[11px] text-gray-400">Anteprima con dati di esempio</p>
    </div>
  )
}

function Editor({ m, chiudi }) {
  const LINGUE = useLingueAttive().map(l => [l, etichettaLunga(l)])
  const qc = useQueryClient()
  const [lingua, setLingua] = useState(() => (LINGUE.some(([l]) => l === lp()) ? lp() : LINGUE[0][0]))
  const [testi, setTesti] = useState(() => Object.fromEntries(LINGUE.map(([l]) => [l, { ...(m.testi?.[l] || m.testi_suggeriti[l] || {}) }])))
  // Una lingua attivata dopo l'apertura (o non ancora letta) non ha testi qui: si parte dal suggerito invece di rompere la pagina
  const t = testi[lingua] || { ...(m.testi?.[lingua] || m.testi_suggeriti?.[lingua] || {}) }
  const cambia = (k, v) => setTesti({ ...testi, [lingua]: { ...t, [k]: v } })
  const suggerito = testi && JSON.stringify(testi) === JSON.stringify(Object.fromEntries(LINGUE.map(([l]) => [l, { ...m.testi_suggeriti[l] }])))

  const salva = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('mkt_email_automatiche').update({ testi: suggerito ? null : testi, updated_at: new Date().toISOString() }).eq('evento', m.evento); if (error) throw error },
    onSuccess: () => { toast.success('Testo salvato'); qc.invalidateQueries({ queryKey: ['email-automatiche'] }); chiudi() },
    onError: e => toast.error(e.message),
  })
  const prova = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('mkt-invia-email', { body: { azione: 'prova_automatica', evento: m.evento, lingua, testi } })
      if (error) { let msg = error.message; try { msg = (await error.context?.json())?.errore || msg } catch { /* */ } throw new Error(msg) }
      if (data?.errore) throw new Error(data.errore)
      return data
    },
    onSuccess: d => toast.success(`Prova mandata a ${d.a}`),
    onError: e => toast.error(e.message),
  })

  return (
    <div className="border-t border-gray-100 bg-gray-50/60 p-5">
      <div className="mb-4 flex flex-wrap gap-1.5">
        {LINGUE.map(([l, nome]) => <button key={l} onClick={() => setLingua(l)} className={`rounded-full border px-3 py-1 text-sm ${lingua === l ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700'}`}>{nome}</button>)}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <label className="block text-sm"><span className="mb-1 block text-gray-600">Oggetto</span><input className="input" value={t.oggetto || ''} onChange={e => cambia('oggetto', e.target.value)} /></label>
          <label className="block text-sm"><span className="mb-1 block text-gray-600">Testo <span className="text-gray-400">(una riga vuota = nuovo paragrafo)</span></span>
            <textarea className="input min-h-[220px] font-[inherit] leading-relaxed" value={t.testo || ''} onChange={e => cambia('testo', e.target.value)} /></label>
          <label className="block text-sm"><span className="mb-1 block text-gray-600">Testo del pulsante</span><input className="input" value={t.pulsante || ''} onChange={e => cambia('pulsante', e.target.value)} /></label>
          <div className="rounded-xl bg-white p-3 text-xs text-gray-500">
            <p className="mb-1.5 font-medium text-gray-700">Puoi usare (si riempiono da sole):</p>
            <div className="flex flex-wrap gap-1.5">{m.variabili.map(v => <button key={v} type="button" onClick={() => cambia('testo', (t.testo || '') + `{${v}}`)} title="Aggiungi al testo" className="rounded-md bg-brand-50 px-2 py-0.5 font-mono text-brand-700 hover:bg-brand-100">{`{${v}}`}<span className="ml-1 font-sans text-gray-400">{VAR[v]}</span></button>)}</div>
          </div>
        </div>
        <Anteprima t={t} />
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <button onClick={() => setTesti(Object.fromEntries(LINGUE.map(([l]) => [l, { ...m.testi_suggeriti[l] }])))} disabled={suggerito} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 disabled:opacity-40"><RotateCcw className="w-4 h-4" />Rimetti il testo suggerito</button>
        <div className="flex gap-2">
          <button onClick={() => prova.mutate()} disabled={prova.isPending} className="btn-secondary inline-flex items-center gap-1.5 text-sm"><Send className="w-4 h-4" />{prova.isPending ? 'Invio…' : 'Mandami una prova'}</button>
          <button onClick={() => salva.mutate()} disabled={salva.isPending} className="btn-primary inline-flex items-center gap-1.5 text-sm"><Save className="w-4 h-4" />Salva</button>
        </div>
      </div>
    </div>
  )
}

/** Marketing → Email automatiche: per ogni evento del sito un interruttore e il testo in ogni lingua attiva */
export default function MarketingEmailAutomatiche() {
  const qc = useQueryClient()
  const [aperta, setAperta] = useState(null)
  const { data: lista = [], isLoading } = useQuery({ queryKey: ['email-automatiche'], queryFn: async () => {
    const { data, error } = await supabase.from('mkt_email_automatiche').select('*').order('ordine'); if (error) throw error; return data } })
  const accendi = useMutation({
    mutationFn: async ({ evento, attiva }) => { const { error } = await supabase.from('mkt_email_automatiche').update({ attiva }).eq('evento', evento); if (error) throw error; return attiva },
    onMutate: ({ evento, attiva }) => qc.setQueryData(['email-automatiche'], v => v?.map(x => x.evento === evento ? { ...x, attiva } : x)),
    onSuccess: a => toast.success(a ? 'Email accesa' : 'Email spenta: non parte più'),
    onError: e => { toast.error(e.message); qc.invalidateQueries({ queryKey: ['email-automatiche'] }) },
  })
  const accese = lista.filter(x => x.attiva).length

  return (
    <div className="space-y-6">
      <PageHeader title="Email automatiche" subtitle="Le email che il sito manda da solo quando succede qualcosa. Accendi quelle che vuoi e cambia il testo se serve: parte nella lingua di chi la riceve." />
      <div className="card flex items-center gap-3 p-4 text-sm text-gray-600">
        <Zap className="w-5 h-5 text-amber-500" />
        <span><b className="text-gray-900">{accese}</b> accese su {lista.length}. Quando un'email è spenta non parte; gli avvisi allo staff restano comunque nei segnali in alto a destra.</span>
      </div>
      {isLoading && <div className="card p-8 text-center text-sm text-gray-400">Carico…</div>}
      {GRUPPI.map(([g, titolo, Icona]) => {
        const voci = lista.filter(x => x.gruppo === g)
        if (!voci.length) return null
        return (
          <section key={g} className="space-y-2">
            <h2 className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-gray-500"><Icona className="w-4 h-4" />{titolo}</h2>
            <div className="card divide-y divide-gray-100 overflow-hidden">
              {voci.map(m => (
                <div key={m.evento}>
                  <div className="flex items-center gap-4 px-5 py-4">
                    <Interruttore acceso={m.attiva} onChange={v => accendi.mutate({ evento: m.evento, attiva: v })} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-medium ${m.attiva ? 'text-gray-900' : 'text-gray-500'}`}>{m.titolo}</span>
                        {m.testi && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">Testo modificato</span>}
                      </div>
                      <p className="text-xs text-gray-400">{m.quando}</p>
                      <p className="mt-0.5 truncate text-xs text-gray-500">«{(m.testi?.[lp()] || m.testi_suggeriti?.[lp()] || {}).oggetto || '—'}»</p>
                    </div>
                    <button onClick={() => setAperta(aperta === m.evento ? null : m.evento)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
                      {aperta === m.evento ? <><ChevronUp className="w-4 h-4" />Chiudi</> : <><Pencil className="w-4 h-4" />Apri</>}
                    </button>
                  </div>
                  {aperta === m.evento && <Editor m={m} chiudi={() => setAperta(null)} />}
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
