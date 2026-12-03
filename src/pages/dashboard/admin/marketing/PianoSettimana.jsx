import { useEffect, useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'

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
// Ogni orario è «HH:MM» (clienti) oppure «HH:MM|pro» (professionisti)
const ora = x => x.split('|')[0]
const diPro = x => x.endsWith('|pro')
const conPubblico = (o, pro) => (pro ? `${o}|pro` : o)

/** Calendario unico delle uscite: per ogni giorno e canale gli orari, ognuno con il suo pubblico (Imprenditori o Academy).
 *  Lo segue il compito del lunedì per il pubblico che ha l'IA spenta; quello con l'IA accesa usa gli orari liberi. */
export default function PianoSettimana({ evidenzia }) {
  const { data, refetch } = useQuery({
    queryKey: ['mkt-piano-settimana'],
    queryFn: async () => {
      const { data } = await supabase.from('impostazioni_sito').select('valore').eq('chiave', 'piano_settimana').maybeSingle()
      try { return { ...vuoto(), ...JSON.parse(data?.valore || '{}') } } catch { return vuoto() }
    },
  })
  const [piano, setPiano] = useState(vuoto())
  useEffect(() => { if (data) setPiano(data) }, [data])

  const orari = (c, g) => piano[c]?.[g] || []
  // Imprenditori e professionisti a meno di 2 ore nello stesso giorno (qualsiasi canale): da evitare
  const minuti = x => { const [h, m] = ora(x).split(':').map(Number); return h * 60 + (m || 0) }
  const SOCIAL = ['facebook', 'instagram', 'tiktok', 'linkedin', 'telegram']
  const conflitto = (c, g, o) => SOCIAL.includes(c) && o && ora(o) && COLONNE.filter(c2 => SOCIAL.includes(c2.id)).some(c2 => orari(c2.id, g).some(x => x && ora(x) && diPro(x) !== diPro(o) && Math.abs(minuti(x) - minuti(o)) < 120))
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
      const { error } = await supabase.from('impostazioni_sito').upsert({ chiave: 'piano_settimana', valore: JSON.stringify(pulito), aggiornato_il: new Date().toISOString() })
      if (error) throw error
    },
    onSuccess: () => { toast.success('Piano salvato'); refetch() },
    onError: e => toast.error(e.message),
  })

  return (
    <div className="card p-5 space-y-3">
      <div>
        <label className="block text-sm font-semibold text-gray-900">Calendario unico delle uscite</label>
        <p className="text-xs text-gray-500">Uno solo per imprenditori e Academy, così due contenuti non escono insieme sullo stesso social. Per ogni orario scegli il pubblico: <span className="font-semibold text-bordeaux-700">I</span> imprenditori, <span className="font-semibold text-sky-700">A</span> Academy (clicca la lettera per cambiarlo). Ogni venerdì l'IA scrive un contenuto per ogni orario; se per un pubblico decide l'IA, usa solo gli orari liberi. È lo stesso calendario in Marketing automatico IA e Academy IA.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-gray-500">
              <th className="text-left py-2 pr-3">Canale</th>
              {GIORNI.map(nome => <th key={nome} className="py-2 px-1">{nome}</th>)}
              <th className="py-2 pl-2 text-right">Settimana</th>
            </tr>
          </thead>
          <tbody>
            {COLONNE.map(c => {
              const nc = totale(c.id, false), np = totale(c.id, true)
              return (
                <tr key={c.id} className="border-t border-gray-100">
                  <td className="py-2 pr-3 font-medium text-gray-800 whitespace-nowrap">{c.label}</td>
                  {GIORNI.map((_, i) => {
                    const g = String(i + 1)
                    return (
                      <td key={g} className="py-1.5 px-1 text-center align-top">
                        {orari(c.id, g).map((o, k) => (
                          <div key={k} className={`my-0.5 flex items-center justify-center gap-0.5 ${evidenzia && (diPro(o) !== (evidenzia === 'professionisti')) ? 'opacity-40' : ''}`}>
                            <button type="button" title={diPro(o) ? 'Academy (clicca per Imprenditori)' : 'Imprenditori (clicca per Academy)'}
                              onClick={() => imposta(c.id, g, orari(c.id, g).map((x, j) => j === k ? conPubblico(ora(x), !diPro(x)) : x))}
                              className={`h-6 w-6 shrink-0 rounded text-[11px] font-bold ${diPro(o) ? 'bg-sky-100 text-sky-700' : 'bg-rose-100 text-bordeaux-700'}`}>{diPro(o) ? 'A' : 'I'}</button>
                            <input type="time" value={ora(o)} title={conflitto(c.id, g, o) ? 'Meno di 2 ore da un orario dell\'altro pubblico' : stessoSocial(c.id, g, o) ? 'Stesso social e stesso giorno dell\'altro pubblico: meglio un altro giorno' : undefined}
                              className={`input !w-[5.6rem] !py-1 !px-1 text-sm ${conflitto(c.id, g, o) ? '!border-red-500 !ring-1 !ring-red-300' : stessoSocial(c.id, g, o) ? '!border-amber-400' : ''}`}
                              onChange={e => imposta(c.id, g, orari(c.id, g).map((x, j) => j === k ? conPubblico(e.target.value, diPro(x)) : x))} />
                            <button type="button" title="Togli" className="text-gray-400 hover:text-red-600"
                              onClick={() => imposta(c.id, g, orari(c.id, g).filter((_, j) => j !== k))}><X className="w-3.5 h-3.5" /></button>
                          </div>
                        ))}
                        <button type="button" title="Aggiungi orario" className="text-bordeaux-700 hover:bg-rose-50 rounded p-0.5"
                          onClick={() => imposta(c.id, g, [...orari(c.id, g), conPubblico('19:00', evidenzia === 'professionisti')])}><Plus className="w-3.5 h-3.5" /></button>
                      </td>
                    )
                  })}
                  <td className="py-2 pl-2 text-right text-xs font-semibold whitespace-nowrap"><span className="text-bordeaux-700">I {nc}</span> · <span className="text-sky-700">A {np}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {nConflitti > 0 && <p className="text-xs text-red-600">In rosso: post per imprenditori e Academy a meno di 2 ore nello stesso giorno. Spostane uno: l'IA non li userebbe insieme. In giallo: stesso social e stesso giorno, meglio evitarlo.</p>}
      <button onClick={() => salva.mutate()} disabled={salva.isPending || !data || nConflitti > 0} className="btn-primary">Salva piano</button>
    </div>
  )
}
