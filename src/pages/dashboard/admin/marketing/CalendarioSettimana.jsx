import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { FUSO, parti } from '@/lib/fuso'
import LogoSocial, { nomeDove } from '@/components/admin/LogoSocial'

// Il calendario unico (Calendario del menu e Piano della settimana): settimana o mese.
// Vista calendario: i contenuti veri della settimana (post, articoli, newsletter)
// nel loro giorno e orario, nel fuso del cliente, colorati per stato. Si sfoglia con ‹ ›.
// Clic su un contenuto: il perché (dal piano dell'IA, se c'è) e «Apri» per approvarlo o spostarlo.

const B = '/dashboard/admin'
const GIORNI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
const STATO = {
  da_approvare: { nome: 'da approvare', classe: 'bg-amber-50 text-amber-800 border-amber-200' },
  bozza: { nome: 'da approvare', classe: 'bg-amber-50 text-amber-800 border-amber-200' },
  approvato: { nome: 'approvato', classe: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  uscito: { nome: 'già uscito', classe: 'bg-gray-50 text-gray-500 border-gray-200' },
  errore: { nome: 'errore', classe: 'bg-red-50 text-red-700 border-red-200' },
}
const statoDi = s => ({
  da_approvare: 'da_approvare', bozza: 'bozza', programmato: 'approvato', programmata: 'approvato', in_invio: 'approvato',
  pubblicato: 'uscito', inviata: 'uscito', errore: 'errore',
})[s] || 'da_approvare'

const z = n => String(n).padStart(2, '0')
// Giorno «AAAA-MM-GG» nel fuso del cliente
const giornoDi = iso => { const p = parti(iso); return `${p.anno}-${z(p.mese)}-${z(p.giorno)}` }
const oraDi = iso => { const p = parti(iso); return `${z(p.ora)}:${z(p.minuti)}` }
// Lunedì (AAAA-MM-GG) della settimana di oggi, nel fuso del cliente
const lunediDiOggi = () => { const p = parti(); const d = new Date(Date.UTC(p.anno, p.mese - 1, p.giorno)); d.setUTCDate(d.getUTCDate() - (p.settimana - 1)); return d.toISOString().slice(0, 10) }
const piuGiorni = (g, n) => { const d = new Date(g + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const etichetta = g => new Date(g + 'T12:00:00Z').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' })

// I contenuti tra il giorno «primo» e «ultimo» (AAAA-MM-GG, nel fuso del cliente) per un pubblico, o per tutti e due («tutti»)
async function fetchPeriodo(pubblico, primo, ultimo) {
  // si chiede un giorno in più per parte e poi si tiene solo il periodo nel fuso del cliente
  const da = new Date(piuGiorni(primo, -1) + 'T00:00:00Z').toISOString()
  const a = new Date(piuGiorni(ultimo, 2) + 'T00:00:00Z').toISOString()
  const dest = pubblico === 'secondo' ? ['secondo', 'contatti_secondo', 'tutti'] : pubblico === 'tutti' ? ['principale', 'secondo', 'contatti_secondo', 'tutti'] : ['principale', 'tutti']
  const conPubblico = q => (pubblico === 'tutti' ? q : q.eq('pubblico', pubblico))
  const [p, ar, n] = await Promise.all([
    conPubblico(supabase.from('mkt_post_social').select('id, canale, lingua, stato, programmato_il, testo, pubblico')).neq('stato', 'scartato').gte('programmato_il', da).lt('programmato_il', a).limit(2000),
    conPubblico(supabase.from('mkt_articoli_blog').select('id, titolo, lingua, stato, programmato_il, pubblico')).neq('stato', 'scartato').gte('programmato_il', da).lt('programmato_il', a).limit(1000),
    supabase.from('mkt_campagne_email').select('id, titolo, stato, programmata_il, destinatari').in('destinatari', dest).neq('stato', 'scartata').gte('programmata_il', da).lt('programmata_il', a).limit(500),
  ])
  for (const r of [p, ar, n]) if (r.error) throw r.error
  const pre = x => ((x === 'secondo' || x === 'contatti_secondo') ? '/secondo' : '')
  return [
    ...(p.data || []).map(x => ({ id: x.id, dove: x.canale, quando: x.programmato_il, titolo: (x.testo || '').split('\n')[0].slice(0, 80), lingua: x.lingua, stato: x.stato, pubblico: x.pubblico, apri: `${B}/marketing${pre(x.pubblico)}/social` })),
    ...(ar.data || []).map(x => ({ id: x.id, dove: 'blog', quando: x.programmato_il, titolo: x.titolo, lingua: x.lingua, stato: x.stato, pubblico: x.pubblico, apri: `${B}/blog/${x.id}` })),
    ...(n.data || []).map(x => ({ id: x.id, dove: 'newsletter', quando: x.programmata_il, titolo: x.titolo, stato: x.stato, pubblico: x.destinatari === 'contatti_secondo' ? 'secondo' : 'principale', apri: pre(x.destinatari) ? `${B}/marketing/secondo/newsletter` : `${B}/marketing/email/${x.id}` })),
  ]
}

export default function CalendarioSettimana({ pubblico, settimanaPiano, voci = [] }) {
  const base = settimanaPiano || lunediDiOggi()
  // Settimana (con i contenuti uno per uno) o Mese (una griglia: un clic su un giorno apre la sua settimana); si ricorda la scelta
  const [vista, setVistaStato] = useState(() => { try { return localStorage.getItem('mkt-calendario-vista') || 'settimana' } catch { return 'settimana' } })
  const setVista = x => { setVistaStato(x); try { localStorage.setItem('mkt-calendario-vista', x) } catch { /* vale per questa visita */ } }
  const [spostamento, setSpostamento] = useState(0)
  const [mese, setMese] = useState(0)
  const [scelto, setScelto] = useState(null)
  const lunedi = piuGiorni(base, spostamento * 7)
  const giorni = Array.from({ length: 7 }, (_, i) => piuGiorni(lunedi, i))
  // Il mese: dal lunedì della settimana del primo giorno alla domenica della settimana dell'ultimo
  const oggiP = parti()
  const primoMese = (() => { const d = new Date(Date.UTC(oggiP.anno, oggiP.mese - 1 + mese, 1)); return d.toISOString().slice(0, 10) })()
  const ultimoMese = (() => { const d = new Date(Date.UTC(oggiP.anno, oggiP.mese + mese, 0)); return d.toISOString().slice(0, 10) })()
  const dowDi = g => (new Date(g + 'T12:00:00Z').getUTCDay() + 6) % 7
  const inizioGriglia = piuGiorni(primoMese, -dowDi(primoMese))
  const fineGriglia = piuGiorni(ultimoMese, 6 - dowDi(ultimoMese))
  const celle = []
  for (let g = inizioGriglia; g <= fineGriglia; g = piuGiorni(g, 1)) celle.push(g)
  const [primo, ultimo] = vista === 'mese' ? [inizioGriglia, fineGriglia] : [giorni[0], giorni[6]]
  const { data: tutti = [], isLoading } = useQuery({ queryKey: ['mkt-calendario', pubblico, primo, ultimo], queryFn: () => fetchPeriodo(pubblico, primo, ultimo) })
  const perGiorno = {}
  for (const x of tutti) (perGiorno[giornoDi(x.quando)] ||= []).push(x)
  for (const g of Object.keys(perGiorno)) perGiorno[g].sort((a, b) => a.quando.localeCompare(b.quando))
  // Il perché arriva dal piano dell'IA: stesso giorno e stesso posto (social, blog o newsletter), l'orario più vicino
  const doveVoce = v => v.canale || (v.tipo === 'newsletter' ? 'newsletter' : 'blog')
  const perche = x => voci.filter(v => v.quando && doveVoce(v) === x.dove && giornoDi(v.quando) === giornoDi(x.quando))
    .sort((a, b) => Math.abs(new Date(a.quando) - new Date(x.quando)) - Math.abs(new Date(b.quando) - new Date(x.quando)))[0]?.motivo
  const sel = tutti.find(x => x.id === scelto)
  const oggi = giornoDi(new Date().toISOString())
  const conTutti = pubblico === 'tutti'
  const nomeMese = new Date(primoMese + 'T12:00:00Z').toLocaleDateString('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const apriSettimana = g => { setSpostamento(Math.round((new Date(piuGiorni(g, -dowDi(g)) + 'T12:00:00Z') - new Date(base + 'T12:00:00Z')) / (7 * 864e5))); setVista('settimana') }

  const Elemento = ({ x }) => {
    const s = STATO[statoDi(x.stato)]
    return (
      <button type="button" onClick={() => setScelto(x.id === scelto ? null : x.id)}
        className={`rounded-md border px-1.5 py-1 text-left text-[11px] leading-snug ${s.classe} ${x.id === scelto ? 'ring-2 ring-gray-400' : ''}`}>
        <span className="flex items-center gap-1"><LogoSocial dove={x.dove} /><span className="font-semibold">{oraDi(x.quando)}</span>{x.lingua && <span className="uppercase opacity-60">{x.lingua}</span>}
          {conTutti && <span className={`ml-auto rounded px-1 text-[10px] ${x.pubblico === 'secondo' ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-800'}`}>{x.pubblico === 'secondo' ? '2' : '1'}</span>}</span>
        <span className="mt-0.5 line-clamp-2 block">{x.titolo}</span>
      </button>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => { vista === 'mese' ? setMese(m => m - 1) : setSpostamento(s => s - 1); setScelto(null) }} className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Prima"><ChevronLeft className="h-4 w-4" /></button>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <p className="text-sm text-gray-700 first-letter:uppercase">
            {vista === 'mese' ? nomeMese : `${etichetta(giorni[0])} – ${etichetta(giorni[6])}`}
            {(vista === 'mese' ? mese : spostamento) !== 0 && <button type="button" onClick={() => { setSpostamento(0); setMese(0); setScelto(null) }} className="ml-2 text-xs text-gray-500 underline">{vista === 'mese' ? 'torna a questo mese' : settimanaPiano ? 'torna alla settimana del piano' : 'torna a questa settimana'}</button>}
          </p>
          <div className="inline-flex rounded-lg border border-gray-200 p-0.5">
            {[['settimana', 'Settimana'], ['mese', 'Mese']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setVista(k)} className={`rounded-md px-2.5 py-0.5 text-xs ${vista === k ? 'bg-gray-100 font-medium text-gray-900' : 'text-gray-500'}`}>{l}</button>
            ))}
          </div>
        </div>
        <button type="button" onClick={() => { vista === 'mese' ? setMese(m => m + 1) : setSpostamento(s => s + 1); setScelto(null) }} className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100" aria-label="Dopo"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="overflow-x-auto">
        {vista === 'settimana' ? (
          <div className="grid min-w-[720px] grid-cols-7 gap-1.5">
            {giorni.map((g, i) => (
              <div key={g} className="min-w-0">
                <p className={`border-b border-gray-100 pb-1 text-xs ${g === oggi ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>{GIORNI[i]} {etichetta(g)}</p>
                <div className="flex min-h-[140px] flex-col gap-1.5 pt-1.5">
                  {(perGiorno[g] || []).map(x => <Elemento key={x.dove + x.id} x={x} />)}
                  {!isLoading && !(perGiorno[g] || []).length && <span className="text-[11px] text-gray-300">—</span>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid min-w-[720px] grid-cols-7 gap-1">
            {GIORNI.map(n => <p key={n} className="pb-1 text-center text-xs text-gray-500">{n}</p>)}
            {celle.map(g => {
              const lista = perGiorno[g] || []
              const fuori = g < primoMese || g > ultimoMese
              return (
                <button key={g} type="button" onClick={() => apriSettimana(g)} title="Apri la settimana"
                  className={`min-h-[84px] rounded-md border p-1.5 text-left align-top hover:border-gray-400 ${fuori ? 'border-gray-100 bg-gray-50/50 opacity-50' : 'border-gray-200 bg-white'} ${g === oggi ? 'ring-2 ring-gray-900/20' : ''}`}>
                  <span className={`text-xs ${g === oggi ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>{Number(g.slice(8))}</span>
                  <span className="mt-1 flex flex-wrap gap-0.5">
                    {lista.slice(0, 6).map(x => <span key={x.dove + x.id} className={`rounded ${statoDi(x.stato) === 'da_approvare' || statoDi(x.stato) === 'bozza' ? 'ring-2 ring-amber-300' : statoDi(x.stato) === 'errore' ? 'ring-2 ring-red-300' : ''}`}><LogoSocial dove={x.dove} /></span>)}
                    {lista.length > 6 && <span className="text-[10px] text-gray-500">+{lista.length - 6}</span>}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-gray-500">
        {['da_approvare', 'approvato', 'uscito', 'errore'].map(k => <span key={k} className="inline-flex items-center gap-1"><span className={`h-3 w-3 rounded border ${STATO[k].classe}`} />{STATO[k].nome}</span>)}
        {conTutti && <span className="inline-flex items-center gap-1"><span className="rounded bg-rose-100 px-1 text-[10px] text-rose-800">1</span>{'Imprenditori'}<span className="ml-1 rounded bg-sky-100 px-1 text-[10px] text-sky-800">2</span>{'Academy'}</span>}
        <span className="ml-auto">{FUSO.split('/').pop().replace(/_/g, ' ')}</span>
      </div>
      {vista === 'settimana' && (
        <div className="border-t border-gray-100 pt-3 text-sm">
          {!sel && <p className="text-gray-500">Clicca un contenuto: vedi perché è lì e lo apri per approvarlo o spostarlo.</p>}
          {sel && (
            <div className="flex flex-wrap items-start gap-3">
              <LogoSocial dove={sel.dove} grande />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-gray-900">{nomeDove(sel.dove)} · {etichetta(giornoDi(sel.quando))} {oraDi(sel.quando)} · {STATO[statoDi(sel.stato)].nome}</p>
                <p className="text-gray-700">{sel.titolo}</p>
                {perche(sel) && <p className="mt-1 text-gray-500">Perché: {perche(sel)}</p>}
              </div>
              <Link to={statoDi(sel.stato) === 'da_approvare' ? `${B}/marketing${sel.pubblico === 'secondo' ? '/secondo' : ''}/in-attesa` : sel.apri} className="btn-secondary text-sm">Apri</Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
