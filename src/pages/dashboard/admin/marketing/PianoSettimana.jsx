import { useEffect, useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAggiunte } from '@/lib/aggiunte'

const GIORNI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica']
const COLONNE = [
  { id: 'blog', label: 'Blog', unita: ['articolo', 'articoli'] },
  { id: 'newsletter', label: 'Newsletter', unita: ['email', 'email'] },
  { id: 'facebook', label: 'Facebook', unita: ['post', 'post'] },
  { id: 'instagram', label: 'Instagram', unita: ['post', 'post'] },
  { id: 'tiktok', label: 'TikTok', unita: ['post', 'post'] },
  { id: 'linkedin', label: 'LinkedIn', unita: ['post', 'post'] },
  { id: 'telegram', label: 'Telegram', unita: ['post', 'post'] },
]
const vuoto = () => Object.fromEntries(COLONNE.map(c => [c.id, {}]))
// Ogni orario è «HH:MM» (pubblico principale) oppure «HH:MM|pro» (secondo pubblico)
const ora = x => x.split('|')[0]
const diPro = x => x.endsWith('|pro')
const conPubblico = (o, pro) => (pro ? `${o}|pro` : o)

/** Calendario unico delle uscite: per ogni giorno e canale gli orari, ognuno con il suo pubblico (Imprenditori o Academy).
 *  In Manuale gli orari sono tuoi (e li usa «Crea i post di questa settimana»); il pubblico con l'IA accesa usa solo gli orari liberi. */
export default function PianoSettimana({ evidenzia }) {
  // Senza l'aggiunta «secondo pubblico» c'è un solo pubblico: niente 1/2 e niente testi sull'altro pubblico
  const conSecondo = (useAggiunte() || []).includes('secondo_pubblico')
  const { data, refetch } = useQuery({
    queryKey: ['mkt-piano-settimana'],
    queryFn: async () => {
      const { data } = await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'piano_settimana').maybeSingle()
      try { return { ...vuoto(), ...JSON.parse(data?.valore || '{}') } } catch { return vuoto() }
    },
  })
  // Distanza minima tra i due pubblici: è quella di Impostazioni marketing → Ritmo e regole (la usano anche il database e mkt-bozze)
  const { data: distanzaOre = 2 } = useQuery({
    queryKey: ['mkt-distanza-pubblici'],
    queryFn: async () => {
      const { data } = await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'regole_due_pubblici').maybeSingle()
      try { const n = Number(JSON.parse(data?.valore || '{}').distanza_ore ?? 2); return Number.isFinite(n) ? Math.max(0, n) : 2 } catch { return 2 }
    },
  })
  const [piano, setPiano] = useState(vuoto())
  useEffect(() => { if (data) setPiano(data) }, [data])

  const orari = (c, g) => piano[c]?.[g] || []
  // Imprenditori e Academy a meno della distanza minima nello stesso giorno (qualsiasi canale): da evitare
  const minuti = x => { const [h, m] = ora(x).split(':').map(Number); return h * 60 + (m || 0) }
  const SOCIAL = ['facebook', 'instagram', 'tiktok', 'linkedin', 'telegram']
  const conflitto = (c, g, o) => SOCIAL.includes(c) && o && ora(o) && COLONNE.filter(c2 => SOCIAL.includes(c2.id)).some(c2 => orari(c2.id, g).some(x => x && ora(x) && diPro(x) !== diPro(o) && Math.abs(minuti(x) - minuti(o)) < distanzaOre * 60))
  const stessoSocial = (c, g, o) => SOCIAL.includes(c) && o && orari(c, g).some(x => x !== o && diPro(x) !== diPro(o))
  const nConflitti = GIORNI.reduce((n, _, i) => n + COLONNE.reduce((m, c) => m + orari(c.id, String(i + 1)).filter(o => conflitto(c.id, String(i + 1), o)).length, 0), 0)
  const imposta = (c, g, lista) => setPiano(p => ({ ...p, [c]: { ...p[c], [g]: lista } }))
  const totale = (c, pro) => Object.values(piano[c] || {}).reduce((n, l) => n + l.filter(x => x && diPro(x) === pro).length, 0)

  const salva = useMutation({
    mutationFn: async () => {
      // Tolgo caselle vuote, ordino gli orari, elimino i giorni senza orari
      const pulito = Object.fromEntries(COLONNE.map(c => [c.id, Object.fromEntries(
        Object.entries(piano[c.id] || {}).map(([g, l]) => [g, [...new Set(l.filter(x => x && ora(x)))].sort()]).filter(([, l]) => l.length)
      )]))
      const { error } = await supabase.from('mkt_impostazioni').upsert({ chiave: 'piano_settimana', valore: JSON.stringify(pulito), aggiornato_il: new Date().toISOString() })
      if (error) throw error
    },
    onSuccess: () => { toast.success('Piano salvato'); refetch() },
    onError: e => toast.error(e.message),
  })

  const totali = id => conSecondo ? <><span className="text-bordeaux-700">1: {totale(id, false)}</span> · <span className="text-sky-700">2: {totale(id, true)}</span></> : <span className="text-bordeaux-700">{totale(id, false)}</span>
  const cella = (c, g, riga = false) => (
    <div className={riga ? 'flex flex-wrap items-center gap-1.5' : 'flex flex-col items-center gap-1'}>
      {orari(c, g).map((o, k) => (
        <div key={k} className={`flex items-center gap-0.5 ${evidenzia && (diPro(o) !== (evidenzia === 'secondo')) ? 'opacity-40' : ''}`}>
          {conSecondo && <button type="button" title={diPro(o) ? 'Academy (clicca per Imprenditori)' : 'Imprenditori (clicca per Academy)'}
            onClick={() => imposta(c, g, orari(c, g).map((x, j) => j === k ? conPubblico(ora(x), !diPro(x)) : x))}
            className={`h-6 w-5 shrink-0 rounded text-[11px] font-bold ${diPro(o) ? 'bg-sky-100 text-sky-700' : 'bg-rose-100 text-bordeaux-700'}`}>{diPro(o) ? '2' : '1'}</button>}
          <input type="time" value={ora(o)} title={conflitto(c, g, o) ? `Meno di ${distanzaOre} ore da un orario dell'altro pubblico` : stessoSocial(c, g, o) ? 'Stesso social e stesso giorno dell\'altro pubblico: meglio un altro giorno' : undefined}
            className={`input !w-[4.6rem] !py-0.5 !px-1 !text-xs ${conflitto(c, g, o) ? '!border-red-500 !ring-1 !ring-red-300' : stessoSocial(c, g, o) ? '!border-amber-400' : ''}`}
            onChange={e => imposta(c, g, orari(c, g).map((x, j) => j === k ? conPubblico(e.target.value, diPro(x)) : x))} />
          <button type="button" title="Togli" className="text-gray-400 hover:text-red-600"
            onClick={() => imposta(c, g, orari(c, g).filter((_, j) => j !== k))}><X className="w-3 h-3" /></button>
        </div>
      ))}
      <button type="button" title="Aggiungi orario" className="text-bordeaux-700 hover:bg-rose-50 rounded p-0.5"
        onClick={() => imposta(c, g, [...orari(c, g), conPubblico('19:00', evidenzia === 'secondo')])}><Plus className="w-3.5 h-3.5" /></button>
    </div>
  )

  return (
    <div className="card p-5 space-y-3 min-w-0">
      <div>
        <label className="block text-sm font-semibold text-gray-900">Calendario unico delle uscite</label>
        {conSecondo
          ? <p className="text-xs text-gray-500">Uno solo per Imprenditori e Academy, così due contenuti non escono insieme sullo stesso social. Per ogni orario scegli il pubblico: <span className="font-semibold text-bordeaux-700">1</span> Imprenditori, <span className="font-semibold text-sky-700">2</span> Academy (clicca il numero per cambiarlo). In Manuale gli orari sono tuoi: «Crea i post di questa settimana» scrive un post per ogni orario e un contenuto approvato in ritardo passa al primo orario libero. Se per un pubblico decide l'IA, usa solo gli orari liberi. È lo stesso calendario per Imprenditori e Academy.</p>
          : <p className="text-xs text-gray-500">Per ogni social e giorno gli orari di uscita. In Manuale gli orari sono tuoi: «Crea i post di questa settimana» scrive un post per ogni orario e un contenuto approvato in ritardo passa al primo orario libero. In Automatico l'IA usa solo gli orari liberi.</p>}
      </div>
      {/* Computer: social in righe, giorni in colonne (scorre solo dentro la tabella se serve) */}
      <div className="hidden md:block overflow-x-auto -mx-1 px-1">
        <table className="w-full table-fixed text-sm min-w-[860px]">
          <colgroup><col className="w-28" />{GIORNI.map(g => <col key={g} />)}<col className="w-20" /></colgroup>
          <thead>
            <tr className="text-xs text-gray-500">
              <th className="text-left py-2 pr-2">Canale</th>
              {GIORNI.map(nome => <th key={nome} className="py-2 px-1 font-medium">{nome}</th>)}
              <th className="py-2 pl-2 text-right font-medium">Settimana</th>
            </tr>
          </thead>
          <tbody>
            {COLONNE.map(c => (
              <tr key={c.id} className="border-t border-gray-100">
                <td className="py-2 pr-2 font-medium text-gray-800 truncate">{c.label}</td>
                {GIORNI.map((_, i) => <td key={i} className="py-1.5 px-1 align-top">{cella(c.id, String(i + 1))}</td>)}
                <td className="py-2 pl-2 text-right text-xs font-semibold whitespace-nowrap">{totali(c.id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Telefono: un riquadro per social, giorni uno sotto l'altro */}
      <div className="md:hidden space-y-3">
        {COLONNE.map(c => (
          <div key={c.id} className="rounded-lg border border-gray-100 p-3">
            <div className="flex items-center justify-between mb-2"><p className="font-medium text-gray-900">{c.label}</p><span className="text-xs font-semibold">{totali(c.id)}</span></div>
            {GIORNI.map((nome, i) => (
              <div key={nome} className="flex items-start gap-2 py-1 border-t border-gray-50 first:border-0">
                <span className="w-20 shrink-0 pt-1.5 text-xs text-gray-500">{nome}</span>
                <div className="flex-1">{cella(c.id, String(i + 1), true)}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
      {nConflitti > 0 && <p className="text-xs text-red-600">In rosso: post per Imprenditori e Academy a meno di {distanzaOre} ore nello stesso giorno. Spostane uno: l'IA non li userebbe insieme. In giallo: stesso social e stesso giorno, meglio evitarlo.</p>}
      <button onClick={() => salva.mutate()} disabled={salva.isPending || !data || nConflitti > 0} className="btn-primary">Salva piano</button>
    </div>
  )
}
