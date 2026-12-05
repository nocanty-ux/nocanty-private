import { Link } from 'react-router-dom'
import { ArrowDown, Check } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useAutomatico } from '@/components/admin/InterruttoreSteadyPost'
import { supabase } from '@/lib/supabase'

// Lo schema del marketing in 6 passi (1.5.0), con accesi i riquadri della strada scelta con l'interruttore del menu:
// Automatico (verde) o Manuale (ruggine). I passi in comune sono sempre accesi; quelli dell'altra strada restano spenti.
const B = '/dashboard/admin'
const COLORI = {
  comune: 'border-gray-300 bg-stone-100 text-gray-800',
  auto: 'border-emerald-400 bg-emerald-50 text-emerald-900',
  manuale: 'border-orange-300 bg-orange-50 text-orange-900',
}

function Casella({ titolo, sotto, tipo, acceso, to, conta }) {
  return (
    <Link to={to} className={`relative block rounded-lg border px-4 py-3 text-center transition ${acceso ? `${COLORI[tipo]} shadow-sm hover:shadow` : 'border-dashed border-gray-200 bg-white text-gray-300'}`}>
      {acceso && tipo !== 'comune' && <Check className="absolute right-1.5 top-1.5 h-3.5 w-3.5" />}
      <p className="text-sm font-semibold leading-tight">{titolo}{conta > 0 && acceso && <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-[11px] text-white">{conta}</span>}</p>
      <p className={`text-xs ${acceso ? 'opacity-80' : ''}`}>{sotto}</p>
    </Link>
  )
}

const Giu = () => <div className="flex justify-center text-gray-300"><ArrowDown className="h-5 w-5" /></div>

export default function PercorsoMarketing({ daApprovare = 0 }) {
  const { data: automatico = false, isLoading } = useAutomatico()
  if (isLoading) return null
  const a = automatico, m = !automatico
  return (
    <div className="card p-5">
      <p className="mb-4 text-center text-sm text-gray-500">
        Strada attiva: <span className={a ? 'font-semibold text-emerald-700' : 'font-semibold text-orange-700'}>{a ? 'Automatico' : 'Manuale'}</span> · si cambia con l'interruttore nel menu, accanto a «Marketing SteadyPost»
      </p>
      <div className="mx-auto max-w-2xl space-y-2">
        <div className="mx-auto max-w-sm"><Casella titolo="Impostazioni" sotto="Basi, canali, IA, ruoli" tipo="comune" acceso to={`${B}/marketing/impostazioni`} /></div>
        <Giu />
        <div className="mx-auto max-w-sm"><Casella titolo="Obiettivi e priorità" sotto="Più limiti di spesa" tipo="comune" acceso to={`${B}/marketing/obiettivi`} /></div>
        <Giu />
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Casella titolo="Automatico" sotto="Il direttore e il team preparano" tipo="auto" acceso={a} to={`${B}/marketing/ia`} />
            <Giu />
            <Casella titolo="Da approvare" sotto="Post, email, frasi e altro" tipo="auto" acceso={a} to={`${B}/marketing/in-attesa`} conta={daApprovare} />
          </div>
          <div className="space-y-2">
            <Casella titolo="Manuale" sotto="Crei tu nel calendario" tipo="manuale" acceso={m} to={`${B}/marketing/calendario`} />
            <Giu />
            <Casella titolo="Aiuto IA su richiesta" sotto="Solo quando lo chiedi" tipo="manuale" acceso={m} to={`${B}/marketing/calendario`} />
          </div>
        </div>
        <Giu />
        <div className="mx-auto max-w-sm"><Casella titolo="Pubblicazione automatica" sotto="Calendario unico, all'orario" tipo="comune" acceso to={`${B}/marketing/calendario`} /></div>
        <Giu />
        <div className="mx-auto max-w-sm"><Casella titolo="Obiettivi e risultati" sotto="Confronto ogni settimana" tipo="comune" acceso to={`${B}/marketing/obiettivi`} /></div>
        <Giu />
        <div className="grid grid-cols-2 gap-4">
          <Casella titolo="Il direttore cambia strategia" sotto="Impara e verifica" tipo="auto" acceso={a} to={`${B}/marketing/ia/percorso`} />
          <Casella titolo="Numeri e consigli" sotto="Invita all'automatico" tipo="manuale" acceso={m} to={`${B}/marketing/obiettivi`} />
        </div>
        {a && <p className="pt-1 text-xs text-gray-400">↻ la settimana dopo il giro ricomincia dalla riunione del team</p>}
      </div>
    </div>
  )
}

/** Pagina «Console → Dove sei nel percorso»: lo schema, con il numerino dei contenuti da approvare. */
export function PaginaPercorso() {
  const { data: c = {} } = useQuery({ queryKey: ['admin-contatori'], queryFn: async () => (await supabase.rpc('mkt_contatori')).data || {}, refetchInterval: 60000 })
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dove sei nel percorso</h1>
        <p className="text-sm text-gray-500">I 6 passi del marketing. Accesi i riquadri della strada che hai scelto; un clic apre la pagina di quel passo.</p>
      </div>
      <PercorsoMarketing daApprovare={Number(c.contenuti || 0)} />
    </div>
  )
}
