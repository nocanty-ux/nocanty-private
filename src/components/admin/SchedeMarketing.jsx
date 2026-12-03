import { NavLink, Link, useLocation } from 'react-router-dom'
import { Heart, Briefcase } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

// Le pagine del marketing raggruppate in sezioni. Ogni sezione ha due pubblici: Imprenditori (nel codice «clienti»)
// e Academy (nel codice «professionisti», come nel kit Pilota),
// con le loro schede. Le pagine in comune (canali social, gruppi Telegram) compaiono in tutti e due (?p=pro).
const B = '/dashboard/admin'
const P = `${B}/marketing/pro`
export const SEZIONI_MARKETING = {
  contenuti: {
    clienti: [
      { to: `${B}/marketing/in-attesa`, label: 'Da approvare' },
      { to: `${B}/blog`, label: 'Articoli del blog' },
      { to: `${B}/marketing/social`, label: 'Post social' },
      { to: `${B}/marketing/email`, label: 'Newsletter' },
      { to: `${B}/marketing/email-automatiche`, label: 'Email automatiche' },
      { to: `${B}/marketing/risorse`, label: 'Storie, lettere, audio' },
      { to: `${B}/marketing/recensioni`, label: 'Recensioni' },
    ],
    professionisti: [
      { to: `${P}/in-attesa`, label: 'Da approvare' },
      { to: `${P}/blog`, label: 'Articoli del blog' },
      { to: `${P}/social`, label: 'Post social' },
      { to: `${P}/newsletter`, label: 'Newsletter' },
      { to: `${P}/benvenuto`, label: 'Email di benvenuto' },
    ],
  },
  gruppi: {
    clienti: [{ to: `${B}/marketing/gruppi`, label: 'Gruppi degli imprenditori' }],
    professionisti: [{ to: `${P}/gruppi`, label: 'Gruppi dell’Academy' }],
  },
  risultati: {
    clienti: [
      { to: `${B}/marketing`, label: 'Panoramica', end: true },
      { to: `${B}/marketing/statistiche`, label: 'Statistiche' },
      { to: `${B}/marketing/chi-paga`, label: 'Chi paga' },
      { to: `${B}/marketing/google`, label: 'Google' },
    ],
    professionisti: [
      { to: P, label: 'Panoramica', end: true },
      { to: `${P}/collega`, label: 'Invita un amico' },
      { to: `${P}/pubblicita`, label: 'Pubblicità' },
      { to: `${B}/marketing/google?p=pro`, label: 'Google' },
    ],
  },
  impostazioni: {
    clienti: [
      { to: `${B}/marketing/impostazioni`, label: 'Regole per i contenuti' },
      { to: `${B}/marketing/formati`, label: 'Formati dei post' },
      { to: `${B}/marketing/canali`, label: 'Canali social' },
      { to: `${B}/marketing/collegamenti`, label: 'Gruppi Telegram e altri' },
      { to: `${B}/marketing/passaparola`, label: 'Passaparola, recensioni, eventi' },
    ],
    professionisti: [
      { to: `${P}/regole`, label: 'Regole per i contenuti' },
      { to: `${P}/formati`, label: 'Formati dei post' },
      { to: `${B}/marketing/canali?p=pro`, label: 'Canali social' },
      { to: `${P}/premio`, label: 'Invita un amico' },
    ],
  },
}

/** Pubblico della pagina aperta: le pagine /marketing/pro/… e quelle in comune aperte con ?p=pro sono del’Academy */
export function usaPubblico() {
  const { pathname, search } = useLocation()
  return pathname.startsWith(P) || new URLSearchParams(search).get('p') === 'pro' ? 'professionisti' : 'clienti'
}

export default function SchedeMarketing({ sezione, children }) {
  const pubblico = usaPubblico()
  const { pathname, search } = useLocation()
  const schede = SEZIONI_MARKETING[sezione][pubblico]
  // Numerini sulle schede Imprenditori / Academy: cose da approvare o da fare in ciascuna
  const { data: contatori = {} } = useQuery({ queryKey: ['admin-contatori'], queryFn: async () => (await supabase.rpc('admin_contatori')).data || {}, refetchInterval: 60000 })
  const attiva = s => {
    const [p, q] = s.to.split('?')
    return (s.end ? pathname === p : pathname === p || pathname.startsWith(p + '/')) && (!q || search.includes(q))
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl bg-gray-100 p-1">
          {[['clienti', 'Imprenditori', Heart], ['professionisti', 'Academy', Briefcase]].map(([k, l, I]) => (
            <Link key={k} to={SEZIONI_MARKETING[sezione][k][0].to}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${pubblico === k ? (k === 'clienti' ? 'bg-white text-bordeaux-700 shadow-sm' : 'bg-white text-sky-700 shadow-sm') : 'text-gray-500 hover:text-gray-800'}`}>
              <I className="h-4 w-4" />{l}
              {contatori[`${sezione}_${k}`] > 0 && <span className="min-w-[1.25rem] rounded-full bg-bordeaux-700 px-1.5 py-0.5 text-center text-[11px] font-semibold leading-none text-white">{contatori[`${sezione}_${k}`]}</span>}
            </Link>
          ))}
        </div>
      </div>
      {schede.length > 1 && (
        <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-gray-200 px-1">
          {schede.map(s => (
            <NavLink key={s.to} to={s.to} end={s.end}
              className={() => `shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${attiva(s) ? (pubblico === 'clienti' ? 'border-bordeaux-700 text-bordeaux-700' : 'border-sky-700 text-sky-700') : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
              {s.label}
            </NavLink>
          ))}
        </nav>
      )}
      {children}
    </div>
  )
}
