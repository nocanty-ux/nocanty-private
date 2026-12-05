import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, CheckCircle2, Circle, ChevronDown, ArrowRight, Lightbulb, Search, Download } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { useAutomatico } from '@/components/admin/InterruttoreSteadyPost'
import { capitoliVisibili } from '@/lib/guida'
import { useAggiunte } from '@/lib/aggiunte'
import PercorsoMarketing from '@/components/admin/PercorsoMarketing'

// Guida interattiva di Marketing SteadyPost: un consiglio sul momento, la lista «Prima di partire»
// che si spunta da sola guardando lo stato vero, e tutti i capitoli (src/lib/guida.js) con immagini e «Portami lì».
// Il «?» in alto in ogni pagina apre qui il capitolo giusto (#capitolo). «Scarica PDF» stampa la guida intera.

// Un paragrafo; le righe che cominciano con «• » sono punti di un elenco
const Paragrafo = ({ t }) => t.startsWith('• ')
  ? <p className="flex gap-2"><span className="text-gray-400">•</span><span>{t.slice(2)}</span></p>
  : <p>{t}</p>
const B = '/dashboard/admin'

async function impostazione(chiave) {
  const { data } = await supabase.from('mkt_impostazioni').select('valore').eq('chiave', chiave).maybeSingle()
  return (data?.valore || '').trim()
}

async function leggiStato() {
  const conta = async (q) => { const { count } = await q; return count || 0 }
  const [social, linee, vietate, mittente, piani, usciti, contatori] = await Promise.all([
    conta(supabase.from('mkt_canali_social').select('canale', { count: 'exact', head: true }).eq('collegato', true).eq('pubblico', 'principale')),
    impostazione('linee_editoriali'),
    impostazione('parole_vietate'),
    impostazione('email_mittente_newsletter'),
    conta(supabase.from('mkt_ia_lavori').select('id', { count: 'exact', head: true }).eq('stato', 'fatto')),
    conta(supabase.from('mkt_post_social').select('id', { count: 'exact', head: true }).in('stato', ['programmato', 'pubblicato'])),
    supabase.rpc('mkt_contatori').then(r => r.data || {}),
  ])
  return { social, linee: linee.length > 20, vietate: vietate.length > 0, mittente: mittente.includes('@'), piani, usciti, contatori }
}

export default function MarketingGuida() {
  const { data: s } = useQuery({ queryKey: ['mkt-guida-stato'], queryFn: leggiStato, refetchInterval: 60000 })
  const { data: automatico = false } = useAutomatico()
  const { hash } = useLocation()
  const aggiunte = useAggiunte()
  const CAPITOLI = capitoliVisibili(aggiunte)
  const [aperto, setAperto] = useState(hash ? hash.slice(1) : 'come')
  const [cerca, setCerca] = useState('')
  const [stampa, setStampa] = useState(false)
  // Arrivo dal «?» di una pagina: apre e mostra quel capitolo
  useEffect(() => {
    if (!hash) return
    setAperto(hash.slice(1))
    setTimeout(() => document.getElementById('cap-' + hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
  }, [hash])
  // «Scarica PDF»: apre tutti i capitoli e chiede al browser di stamparli (Salva come PDF); stampa solo la guida
  useEffect(() => {
    if (!stampa) return
    const fine = () => { document.body.classList.remove('stampa-guida'); setStampa(false) }
    document.body.classList.add('stampa-guida')
    window.addEventListener('afterprint', fine, { once: true })
    const t = setTimeout(() => window.print(), 300)
    return () => { clearTimeout(t); window.removeEventListener('afterprint', fine) }
  }, [stampa])

  const lista = s ? [
    { fatto: s.social > 0, testo: 'Collega almeno un social', vai: '/marketing/canali' },
    { fatto: s.linee, testo: "Scrivi le linee editoriali (di cosa parlare e come)", vai: '/marketing/impostazioni' },
    { fatto: s.vietate, testo: "Metti le parole vietate", vai: '/marketing/impostazioni' },
    { fatto: s.mittente, testo: "Imposta l'email da cui partono le newsletter", vai: '/marketing/impostazioni' },
    // in Manuale l'IA non prepara la settimana: la voce non c'è
    ...(automatico ? [{ fatto: s.piani > 0, testo: "Fai preparare all'IA la prima settimana", vai: '/marketing/ia' }] : []),
    { fatto: s.usciti > 0, testo: 'Approva il primo contenuto', vai: '/marketing/in-attesa' },
    { fatto: (s.contatori.allarmi || 0) === 0, testo: 'Nessun guasto negli Allarmi', vai: '/allarmi' },
  ] : []
  const fatti = lista.filter(x => x.fatto).length

  const consiglio = !s ? null
    : s.contatori.allarmi > 0 ? { testo: `C'è ${s.contatori.allarmi === 1 ? 'un guasto' : s.contatori.allarmi + ' guasti'}: guarda negli Allarmi cosa fare.`, vai: ['Apri Allarmi', '/allarmi'], colore: 'red' }
    : s.social === 0 ? { testo: 'Per cominciare collega il primo social: ci vuole un minuto.', vai: ['Collega un social', '/marketing/canali'], colore: 'amber' }
    : s.contatori.contenuti > 0 ? { testo: `Hai ${s.contatori.contenuti} ${s.contatori.contenuti === 1 ? 'contenuto' : 'contenuti'} da approvare prima che arrivi la loro ora.`, vai: ['Vai a Da approvare', '/marketing/in-attesa'], colore: 'amber' }
    : automatico ? { testo: "Sei in Automatico: l'IA prepara la settimana da sola. Tu controlla Da approvare un paio di volte a settimana.", vai: ['Piano della settimana', '/marketing/ia'], colore: 'green' }
    : { testo: 'Sei in Manuale: prepari tu i contenuti. In Cosa funziona trovi gli orari e i formati che rendono di più.', vai: ['Cosa funziona', '/marketing/orari'], colore: 'green' }
  const COLORI = { red: 'border-red-200 bg-red-50 text-red-800', amber: 'border-amber-200 bg-amber-50 text-amber-900', green: 'border-emerald-200 bg-emerald-50 text-emerald-900' }

  const q = cerca.trim().toLowerCase()
  const capitoli = q ? CAPITOLI.filter(c => (c.titolo + ' ' + c.testo.join(' ')).toLowerCase().includes(q)) : CAPITOLI

  return (
    <div id="guida-stampabile" className="space-y-5 max-w-3xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Guida" subtitle="Come usare Marketing SteadyPost, menu per menu. Ogni capitolo ha il pulsante per andare dritto alla pagina giusta; il «?» in alto in ogni pagina apre il suo capitolo." />
        <button type="button" onClick={() => setStampa(true)} className="btn-secondary text-sm inline-flex items-center gap-1.5 stampa-no"><Download className="h-4 w-4" />Scarica PDF</button>
      </div>

      {consiglio && (
        <div className={`stampa-no flex flex-wrap items-center gap-3 rounded-xl border p-4 ${COLORI[consiglio.colore]}`}>
          <Lightbulb className="h-5 w-5 shrink-0" />
          <p className="flex-1 min-w-[200px] text-sm font-medium">{consiglio.testo}</p>
          <Link to={B + consiglio.vai[1]} className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-1">{consiglio.vai[0]} <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
      )}

      <div className="card p-5 stampa-no">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold text-gray-900">Prima di partire</p>
          <span className="text-xs text-gray-500">{fatti} di {lista.length} fatti</span>
        </div>
        <div className="mt-2 h-1.5 w-full rounded-full bg-gray-100"><div className="h-1.5 rounded-full bg-emerald-500 transition-all" style={{ width: lista.length ? `${(fatti / lista.length) * 100}%` : 0 }} /></div>
        <ul className="mt-4 space-y-2">
          {lista.map(x => (
            <li key={x.testo} className="flex items-center gap-3 text-sm">
              {x.fatto ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" /> : <Circle className="h-5 w-5 shrink-0 text-gray-300" />}
              <span className={`flex-1 ${x.fatto ? 'text-gray-400 line-through' : 'text-gray-800'}`}>{x.testo}</span>
              {!x.fatto && <Link to={B + x.vai} className="text-xs font-medium text-bordeaux-700 hover:underline inline-flex items-center gap-1">Portami lì <ArrowRight className="h-3 w-3" /></Link>}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-gray-400">Si spunta da sola guardando come è impostato SteadyPost.</p>
      </div>

      <div className="relative stampa-no">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input value={cerca} onChange={e => setCerca(e.target.value)} placeholder="Cerca nella guida (es. approvare, Instagram, orari)" className="input pl-9 w-full" />
      </div>

      <div className="space-y-2">
        {capitoli.map(c => {
          const open = q || stampa ? true : aperto === c.id
          return (
            <div key={c.id} id={'cap-' + c.id} className="card overflow-hidden scroll-mt-4 break-inside-avoid">
              <button type="button" onClick={() => setAperto(open ? null : c.id)} className="flex w-full items-center gap-3 px-5 py-4 text-left">
                <BookOpen className="h-4 w-4 shrink-0 text-gray-400" />
                <span className="flex-1 font-medium text-gray-900">{c.titolo}</span>
                <ChevronDown className={`h-4 w-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
              </button>
              {open && (
                <div className="border-t border-gray-100 px-5 py-4">
                  <div className="space-y-2 text-sm text-gray-700">{c.testo.map((t, i) => <Paragrafo key={i} t={t} />)}</div>
                  {/* «In due minuti»: lo schema del percorso, acceso come la strada scelta (lo stesso di Console → Dove sei nel percorso) */}
                  {c.id === 'come' ? <div className="mt-4"><PercorsoMarketing /></div> : c.immagine && <img src={`/guida/${c.immagine}.webp`} alt="" loading="lazy" className="mt-4 w-full rounded-lg border border-gray-100" />}
                  <div className="mt-4 flex flex-wrap gap-2 stampa-no">
                    {c.vai.map(([etichetta, percorso]) => (
                      <Link key={percorso + etichetta} to={B + percorso} className="btn-secondary text-xs px-3 py-1.5 inline-flex items-center gap-1">Portami lì: {etichetta} <ArrowRight className="h-3 w-3" /></Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
        {capitoli.length === 0 && <div className="card p-6 text-center text-sm text-gray-500">Nessun capitolo parla di «{cerca}».</div>}
      </div>
    </div>
  )
}
