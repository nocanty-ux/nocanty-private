import { NavLink, Link, useLocation } from 'react-router-dom'
import { Heart, Briefcase, Layers } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAggiunte } from '@/lib/aggiunte'
import { useAuth } from '@/context/AuthContext'
import { puo } from '@/lib/permessi'

// Le voci del menu «Marketing SteadyPost» e le loro schede (1.5.0: il percorso in 6 passi).
// Il pubblico principale (Imprenditori, nel codice «principale») c'è sempre; il secondo (Academy, «secondo»)
// solo con l'aggiunta «secondo pubblico»: allora in alto c'è il selettore del pubblico (e «Tutti» dove ha senso vederli insieme).
// Le pagine di un'aggiunta hanno «aggiunta»; quelle con «permesso» si vedono solo con quel permesso.
// Le pagine in comune si aprono con ?p=secondo (o ?p=tutti); quelle solo del secondo pubblico stanno sotto /marketing/secondo.
const B = '/dashboard/admin'
const P = `${B}/marketing/secondo`
export const SEZIONI_MARKETING = {
  // Console: il riepilogo subito; lo schema del percorso e il flusso del marketing in schede a parte
  console: {
    principale: [
      { to: `${B}/marketing/console`, label: 'Riepilogo', comune: true },
      { to: `${B}/marketing/percorso`, label: 'Dove sei nel percorso', comune: true },
      { to: `${B}/marketing/flusso`, label: 'Flusso del marketing', comune: true },
    ],
  },
  risultati: {
    principale: [
      { to: `${B}/marketing/obiettivi`, label: 'Obiettivi e limiti' },
      { to: `${B}/marketing`, label: 'Panoramica', end: true },
      { to: `${B}/marketing/statistiche`, label: 'Statistiche' },
      { to: `${B}/marketing/orari`, label: 'Cosa funziona' },
      { to: `${B}/marketing/chi-paga`, label: 'Chi paga' },
      { to: `${B}/marketing/google`, label: 'Google' },
    ],
    secondo: [
      { to: `${B}/marketing/obiettivi?p=secondo`, label: 'Obiettivi e limiti' },
      { to: P, label: 'Panoramica', end: true },
      { to: `${P}/contatti`, label: 'Contatti' },
      { to: `${B}/marketing/orari?p=secondo`, label: 'Cosa funziona' },
      { to: `${B}/marketing/google?p=secondo`, label: 'Google' },
    ],
  },
  calendario: {
    principale: [{ to: `${B}/marketing/calendario`, label: 'Calendario' }],
    secondo: [{ to: `${B}/marketing/calendario?p=secondo`, label: 'Calendario' }],
    tutti: [{ to: `${B}/marketing/calendario?p=tutti`, label: 'Calendario' }],
  },
  approvare: {
    principale: [{ to: `${B}/marketing/in-attesa`, label: 'Da approvare' }],
    secondo: [{ to: `${P}/in-attesa`, label: 'Da approvare' }],
    tutti: [{ to: `${B}/marketing/in-attesa?p=tutti`, label: 'Da approvare' }],
  },
  contenuti: {
    principale: [
      { to: `${B}/marketing/social`, label: 'Post social' },
      { to: `${B}/blog`, label: 'Articoli del blog' },
      { to: `${B}/marketing/email`, label: 'Newsletter' },
      { to: `${B}/marketing/gruppi`, label: 'Gruppi e post per i gruppi' },
      { to: `${B}/frasi`, label: 'Frasi del giorno' },
      { to: `${B}/newsletter`, label: 'Iscritti' },
      { to: `${B}/marketing/risorse`, label: 'Storie, lettere, audio' },
      { to: `${B}/marketing/recensioni`, label: 'Recensioni', aggiunta: 'recensioni' },
      { to: `${B}/marketing/pubblicita`, label: 'Campagne', aggiunta: 'pubblicita', permesso: 'impostazioni' },
    ],
    secondo: [
      { to: `${P}/social`, label: 'Post social' },
      { to: `${P}/blog`, label: 'Articoli del blog' },
      { to: `${P}/newsletter`, label: 'Newsletter' },
      { to: `${P}/gruppi`, label: 'Gruppi e post per i gruppi' },
      { to: `${P}/benvenuto`, label: 'Email di benvenuto' },
    ],
  },
  // Direttore IA: le schede comuni valgono per tutti e due i pubblici; regole e percorso sono del pubblico scelto
  agente: {
    principale: [
      { to: `${B}/marketing/ia`, label: 'Chat', end: true, comune: true },
      { to: `${B}/marketing/ia/team`, label: 'Il team', comune: true },
      { to: `${B}/marketing/ia/bocciati`, label: 'Post bocciati', comune: true },
      { to: `${B}/marketing/ia/esperienza`, label: 'Esperienza', comune: true },
      { to: `${B}/marketing/ia/regole`, label: 'Regole e istruzioni' },
      { to: `${B}/marketing/ia/percorso`, label: 'Percorso' },
      { to: `${B}/marketing/ia/lavori`, label: 'Lavori', comune: true },
    ],
    secondo: [
      { to: `${B}/marketing/ia/regole?p=secondo`, label: 'Regole e istruzioni' },
      { to: `${B}/marketing/ia/percorso?p=secondo`, label: 'Percorso' },
    ],
  },
  impostazioni: {
    principale: [
      { to: `${B}/marketing/impostazioni`, label: 'Basi', permesso: 'impostazioni' },
      { to: `${B}/marketing/dna`, label: 'DNA aziendale', comune: true, permesso: 'impostazioni' },
      { to: `${B}/marketing/formati`, label: 'Formati dei post', permesso: 'impostazioni' },
      { to: `${B}/marketing/canali`, label: 'Canali social', permesso: 'impostazioni' },
      { to: `${B}/marketing/collegamenti`, label: 'Gruppi Telegram e altri', comune: true, permesso: 'impostazioni' },
      { to: `${B}/marketing/intelligenza-artificiale`, label: 'Intelligenza artificiale', comune: true, permesso: 'impostazioni' },
      { to: `${B}/marketing/email-automatiche`, label: 'Email automatiche', permesso: 'marketing' },
      { to: `${B}/team`, label: 'Ruoli e notifiche', comune: true, permesso: 'team' },
      { to: `${B}/marketing/crm`, label: 'Collegamento CRM', comune: true, permesso: 'impostazioni' },
      { to: `${B}/marketing/passaparola`, label: 'Passaparola e recensioni', comune: true, aggiunta: ['passaparola', 'recensioni'], permesso: 'impostazioni' },
    ],
    secondo: [
      { to: `${P}/regole`, label: 'Basi', permesso: 'impostazioni' },
      { to: `${P}/formati`, label: 'Formati dei post', permesso: 'impostazioni' },
      { to: `${B}/marketing/canali?p=secondo`, label: 'Canali social', permesso: 'impostazioni' },
    ],
  },
}
// Numerini sul selettore del pubblico: da quale contatore leggono (mkt_contatori)
const CONTATORE = { approvare: 'contenuti', contenuti: 'gruppi' }

/** Hook (nome con «use», regola di React): pubblico della pagina aperta. Le pagine /marketing/secondo/… e quelle aperte con
 * ?p=secondo sono del pubblico Academy; ?p=tutti mostra tutti e due (solo dove la pagina lo prevede). */
export function usePubblico() {
  const { pathname, search } = useLocation()
  const p = new URLSearchParams(search).get('p')
  return pathname.startsWith(P) || p === 'secondo' ? 'secondo' : p === 'tutti' ? 'tutti' : 'principale'
}

export default function SchedeMarketing({ sezione, children }) {
  const pubblicoUrl = usePubblico()
  const { pathname, search } = useLocation()
  const { profile } = useAuth()
  const aggiunte = useAggiunte() || []
  const conSecondo = aggiunte.includes('secondo_pubblico')
  const S = SEZIONI_MARKETING[sezione]
  // «Tutti» solo dove la sezione lo prevede; senza secondo pubblico si è sempre sul principale
  const pubblico = !conSecondo ? 'principale' : pubblicoUrl === 'tutti' && !S.tutti ? 'principale' : pubblicoUrl
  const visibile = s => (!s.aggiunta || [].concat(s.aggiunta).some(a => aggiunte.includes(a))) && (!s.permesso || puo(profile, s.permesso))
  const schede = (S[pubblico] || S.principale).filter(visibile)
  const { data: contatori = {} } = useQuery({ queryKey: ['admin-contatori'], queryFn: async () => (await supabase.rpc('mkt_contatori')).data || {}, refetchInterval: 60000 })
  const attiva = s => {
    const [p, q] = s.to.split('?')
    return (s.end ? pathname === p : pathname === p || pathname.startsWith(p + '/')) && (!q || search.includes(q))
  }
  const tutteLeSchede = Object.values(S).flat()
  // fuori da Impostazioni tutte le sezioni sono del marketing: senza quel permesso non si aprono nemmeno scrivendo l'indirizzo
  const vietata = (sezione !== 'impostazioni' && !puo(profile, 'marketing') ? 'marketing' : null)
    || tutteLeSchede.find(s => s.permesso && attiva(s) && !puo(profile, s.permesso))?.permesso || null
  const SCELTE = [['principale', 'Imprenditori', Heart], ['secondo', 'Academy', Briefcase], ...(S.tutti ? [['tutti', 'Tutti', Layers]] : [])]
  const coloreAttiva = pubblico === 'secondo' ? 'border-sky-700 text-sky-700' : 'border-bordeaux-700 text-bordeaux-700'
  return (
    <div className="space-y-5">
      {/* Le schede «comune» valgono per tutti e due i pubblici: lì il selettore non serve */}
      {conSecondo && !schede.some(x => x.comune && attiva(x)) && (
        <div className="inline-flex rounded-xl bg-gray-100 p-1">
          {SCELTE.map(([k, l, I]) => {
            const n = CONTATORE[sezione] ? contatori[`${CONTATORE[sezione]}_${k}`] ?? (k === 'tutti' ? contatori[CONTATORE[sezione]] : 0) : 0
            const prima = (S[k] || []).filter(visibile)[0]
            if (!prima) return null
            return (
              <Link key={k} to={prima.to}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${pubblico === k ? `bg-white shadow-sm ${k === 'secondo' ? 'text-sky-700' : k === 'tutti' ? 'text-gray-900' : 'text-bordeaux-700'}` : 'text-gray-500 hover:text-gray-800'}`}>
                <I className="h-4 w-4" />{l}
                {n > 0 && <span className="min-w-[1.25rem] rounded-full bg-bordeaux-700 px-1.5 py-0.5 text-center text-[11px] font-semibold leading-none text-white">{n}</span>}
              </Link>
            )
          })}
        </div>
      )}
      {schede.length > 1 && (
        <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-gray-200 px-1">
          {schede.map(s => (
            <NavLink key={s.to} to={s.to} end={s.end}
              className={() => `shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${attiva(s) ? coloreAttiva : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
              {s.label}
            </NavLink>
          ))}
        </nav>
      )}
      {/* Una scheda senza permesso non si apre nemmeno scrivendo l'indirizzo (i dati li protegge comunque il database) */}
      {vietata ? <div className="card mx-auto mt-6 max-w-md p-8 text-center"><p className="font-semibold text-gray-900">Non hai accesso a questa scheda</p><p className="mt-1 text-sm text-gray-500">Chiedi a un amministratore il permesso «{vietata === 'impostazioni' ? 'Impostazioni e collegamenti' : vietata === 'team' ? 'Team' : 'Marketing'}».</p></div> : children}
    </div>
  )
}
