import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Megaphone, Target, AlertTriangle, ChevronRight, UserPlus, Briefcase, Mail, Download, Euro, Trophy, Star, Gift, CalendarDays } from 'lucide-react'
import { supabase } from '@/lib/supabase'

/**
 * Avvisi dello staff, in alto a destra:
 *  - obiettivo verde: le cose belle (iscritte, professionisti, newsletter, guide, pagamenti, traguardi)
 *  - triangolo giallo: le cose da fare entro 48 ore; spariscono da sole quando sono fatte
 *  - megafono rosso: le cose da fare entro 24 ore e i guasti (e una striscia rossa in cima alla pagina)
 */
export function useAvvisi() {
  return useQuery({
    queryKey: ['admin-avvisi'],
    queryFn: async () => { const { data, error } = await supabase.rpc('admin_avvisi'); if (error) throw error; return data || {} },
    refetchInterval: 60000,
  })
}
const quando = iso => {
  if (!iso) return ''
  const d = new Date(iso), min = Math.round((Date.now() - d) / 60000)
  if (min >= 0 && min < 60) return min <= 1 ? 'adesso' : `${min} min fa`
  if (min >= 60 && min < 1440) return `${Math.round(min / 60)} h fa`
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
}
const ICONE = { iscritta: UserPlus, professionista: Briefcase, newsletter: Mail, guida: Download, pagamento: Euro, traguardo: Trophy, recensione: Star, passaparola: Gift, eventi: CalendarDays }

function Tendina({ icona: Icona, colore, sfondo, n, etichetta, titolo, vuoto, voci, alApri, mostraQuando = true }) { // eslint-disable-line react/prop-types
  const [aperto, setAperto] = useState(false)
  const rif = useRef(null)
  const navigate = useNavigate()
  useEffect(() => {
    const chiudi = e => { if (rif.current && !rif.current.contains(e.target)) setAperto(false) }
    document.addEventListener('mousedown', chiudi)
    return () => document.removeEventListener('mousedown', chiudi)
  }, [])
  return (
    <div className="relative" ref={rif}>
      <button type="button" aria-label={etichetta} title={etichetta} onClick={() => { setAperto(a => !a); if (!aperto) alApri?.() }}
        className="relative rounded-md p-2 hover:bg-gray-100">
        <Icona className="h-5 w-5" style={{ color: n ? colore : '#4b5563' }} />
        {n > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full px-1 text-center text-[11px] font-semibold leading-[18px] text-white" style={{ backgroundColor: sfondo }}>{n > 99 ? '99+' : n}</span>}
      </button>
      {aperto && (
        <div className="absolute right-0 z-50 mt-2 w-96 max-w-[90vw] rounded-xl border border-gray-200 bg-white shadow-lg">
          <p className="border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-900">{titolo}</p>
          <div className="max-h-[60vh] overflow-y-auto py-1">
            {!voci.length && <p className="px-4 py-6 text-center text-sm text-gray-400">{vuoto}</p>}
            {voci.map((v, i) => {
              const I = ICONE[v.tipo] || Icona
              return (
                <button key={i} onClick={() => { setAperto(false); if (v.link) navigate(v.link) }} className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-gray-50">
                  <I className="mt-0.5 h-4 w-4 shrink-0" style={{ color: colore }} />
                  <span className="flex-1 text-sm text-gray-800">{v.testo}{mostraQuando && v.quando && <span className="block text-xs text-gray-400">{quando(v.quando)}</span>}</span>
                  <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-gray-300" />
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export default function AvvisiAdmin() {
  const { data = {} } = useAvvisi()
  const [viste, setViste] = useState(() => { try { return Number(localStorage.getItem('df-novita-viste') || 0) } catch { return 0 } })
  const novita = data.novita || [], urgenti = data.urgenti || [], daFare = data.da_fare || []
  const nuove = novita.filter(v => new Date(v.quando).getTime() > viste).length
  const vistoOra = () => { const t = Date.now(); setViste(t); try { localStorage.setItem('df-novita-viste', String(t)) } catch { /* facoltativo */ } }
  return (
    <div className="flex items-center gap-2.5">
      <Tendina icona={Target} colore="#15803d" sfondo="#16a34a" n={nuove} etichetta="Traguardi raggiunti" titolo="Traguardi raggiunti e novità (ultimi 30 giorni)" vuoto="Ancora niente: arriveranno!" voci={novita} alApri={vistoOra} />
      <Tendina icona={AlertTriangle} colore="#ca8a04" sfondo="#eab308" n={daFare.length} etichetta="Da fare entro 48 ore" titolo="Da fare entro 48 ore" vuoto="Niente in scadenza nelle prossime 48 ore." voci={daFare} mostraQuando={false} />
      <Tendina icona={Megaphone} colore="#dc2626" sfondo="#dc2626" n={urgenti.length} etichetta="Da fare entro 24 ore" titolo="Urgenti: da fare entro 24 ore" vuoto="Niente di urgente." voci={urgenti} mostraQuando={false} />
    </div>
  )
}

/** Striscia rossa in cima alle pagine dello staff: una riga sola che scorre (si ferma passandoci sopra). */
export function StrisciaUrgenti() {
  const { data = {} } = useAvvisi()
  const navigate = useNavigate()
  const urgenti = data.urgenti || []
  if (!urgenti.length) return null
  const voci = urgenti.map((u, i) => (
    <button key={i} onClick={() => navigate(u.link)} className="shrink-0 px-6 underline-offset-2 hover:underline">• {u.testo}</button>
  ))
  return (
    <div className="flex items-center border-b border-red-300 bg-red-50 text-sm text-red-900">
      <span className="z-10 inline-flex shrink-0 items-center gap-1.5 bg-red-50 py-2 pl-4 pr-2 font-semibold lg:pl-6"><Megaphone className="h-4 w-4 text-red-600" />{urgenti.length === 1 ? '1 cosa urgente' : `${urgenti.length} cose urgenti`}</span>
      <div className="striscia-scorre relative flex-1 overflow-hidden whitespace-nowrap py-2">
        <div className="striscia-nastro inline-flex" style={{ animationDuration: `${Math.max(12, urgenti.length * 9)}s` }}>{voci}{voci}</div>
      </div>
    </div>
  )
}
