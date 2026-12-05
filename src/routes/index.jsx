import { lazy, Suspense } from 'react'
import { puo } from '@/lib/permessi'
import { createBrowserRouter, RouterProvider, Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import MfaGate from '@/components/MfaGate'
import SchedeMarketing from '@/components/admin/SchedeMarketing'
import LoginPage from '@/pages/auth/LoginPage'
import { SeAggiunta } from '@/lib/aggiunte'
import InCostruzione from '@/pages/dashboard/admin/InCostruzione'

const p = carica => { const C = lazy(carica); return function Pigro(props) { return <Suspense fallback={null}><C {...props} /></Suspense> } }
const AdminLayout = p(() => import('@/components/layout/AdminLayout'))
const AdminBlog = p(() => import('@/pages/dashboard/admin/AdminBlog'))
const AdminBlogEditor = p(() => import('@/pages/dashboard/admin/AdminBlogEditor'))
const AdminNewsletter = p(() => import('@/pages/dashboard/admin/AdminNewsletter'))
const AdminFrasi = p(() => import('@/pages/dashboard/admin/AdminFrasi'))
const MarketingConsole = p(() => import('@/pages/dashboard/admin/marketing/MarketingConsole'))
const MarketingIA = p(() => import('@/pages/dashboard/admin/marketing/MarketingIA'))
const MarketingInAttesa = p(() => import('@/pages/dashboard/admin/marketing/MarketingInAttesa'))
const MarketingSocial = p(() => import('@/pages/dashboard/admin/marketing/MarketingSocial'))
const MarketingEmail = p(() => import('@/pages/dashboard/admin/marketing/MarketingEmail'))
const MarketingEmailAutomatiche = p(() => import('@/pages/dashboard/admin/marketing/MarketingEmailAutomatiche'))
const MarketingRisorse = p(() => import('@/pages/dashboard/admin/marketing/MarketingRisorse'))
const MarketingRecensioni = p(() => import('@/pages/dashboard/admin/marketing/MarketingRecensioni'))
const MarketingGruppi = p(() => import('@/pages/dashboard/admin/marketing/MarketingGruppi'))
const MarketingPanoramica = p(() => import('@/pages/dashboard/admin/marketing/MarketingPanoramica'))
const MarketingStatistiche = p(() => import('@/pages/dashboard/admin/marketing/MarketingStatistiche'))
const MarketingChiPaga = p(() => import('@/pages/dashboard/admin/marketing/MarketingChiPaga'))
const MarketingGoogle = p(() => import('@/pages/dashboard/admin/marketing/MarketingGoogle'))
const MarketingOrari = p(() => import('@/pages/dashboard/admin/marketing/MarketingOrari'))
const MarketingImpostazioni = p(() => import('@/pages/dashboard/admin/marketing/MarketingImpostazioni'))
const MarketingFormati = p(() => import('@/pages/dashboard/admin/marketing/MarketingFormati'))
const MarketingIntelligenzaArtificiale = p(() => import('@/pages/dashboard/admin/marketing/MarketingIntelligenzaArtificiale'))
const DirettoreChat = p(() => import('@/pages/dashboard/admin/marketing/DirettoreChat'))
const PostBocciati = p(() => import('@/pages/dashboard/admin/marketing/PostBocciati'))
const EsperienzaTeam = p(() => import('@/pages/dashboard/admin/marketing/EsperienzaTeam'))
const LavoriIA = p(() => import('@/pages/dashboard/admin/marketing/LavoriIA'))
const MarketingDna = p(() => import('@/pages/dashboard/admin/marketing/MarketingDna'))
const MarketingCrm = p(() => import('@/pages/dashboard/admin/marketing/MarketingCrm'))
const MarketingCanali = p(() => import('@/pages/dashboard/admin/marketing/MarketingCanali'))
const MarketingCollegamenti = p(() => import('@/pages/dashboard/admin/marketing/MarketingCollegamenti'))
const MarketingPassaparola = p(() => import('@/pages/dashboard/admin/marketing/MarketingPassaparola'))
const MarketingPubblicita = p(() => import('@/pages/dashboard/admin/marketing/MarketingPubblicita'))
const MarketingTeam = p(() => import('@/pages/dashboard/admin/marketing/MarketingTeam'))
const MarketingGuida = p(() => import('@/pages/dashboard/admin/marketing/MarketingGuida'))
// Aggiunta «secondo pubblico»
const Sec = carica => p(() => import('@/pages/dashboard/admin/marketing/MarketingSecondoPubblico').then(m => ({ default: m[carica] })))
const PanoramicaSecondo = Sec('PanoramicaSecondo'), ContattiSecondo = Sec('ContattiSecondo'), NewsletterSecondo = Sec('NewsletterSecondo'), SerieSecondo = Sec('SerieSecondo')
// Le pagine di un'aggiunta si vedono solo se l'aggiunta è installata
const A = (nome, el) => <SeAggiunta nome={nome}>{el}</SeAggiunta>

function SoloStaff() {
  const { user, profile, loading } = useAuth()
  if (loading) return <div className="min-h-screen" />
  if (!user) return <Navigate to="/login" replace />
  if (!['admin', 'manager'].includes(profile?.role)) return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center"><div className="card p-8 max-w-md"><p className="font-semibold">Questo account non è nel team del marketing</p><p className="text-sm text-gray-500 mt-1">Chiedi a un amministratore di aggiungerti in Impostazioni → Ruoli e notifiche con questa email.</p></div></div>
  )
  return <MfaGate><Outlet /></MfaGate>
}

const S = (sezione, el) => <SchedeMarketing sezione={sezione}>{el}</SchedeMarketing>
const AdminPanoramica = p(() => import('@/pages/dashboard/admin/AdminPanoramica'))
const PaginaFlusso = p(() => import('@/pages/dashboard/admin/marketing/OrganigrammaFlusso').then(m => ({ default: m.PaginaFlusso })))
const PaginaPercorso = p(() => import('@/components/admin/PercorsoMarketing').then(m => ({ default: m.PaginaPercorso })))
const AdminAllarmi = p(() => import('@/pages/dashboard/admin/AdminAllarmi'))

// L'entrata del pannello: la Console per chi ha il permesso Marketing, altrimenti la prima pagina che si può aprire
function Ingresso() {
  const { profile } = useAuth()
  const dove = puo(profile, 'marketing') ? 'marketing/console' : puo(profile, 'impostazioni') ? 'marketing/impostazioni' : puo(profile, 'team') ? 'team' : 'marketing/console'
  return <Navigate to={`/dashboard/admin/${dove}`} replace />
}

// Pagine fuori dalle schede (editor, dettagli): solo con il permesso Marketing, anche scrivendo l'indirizzo
function SoloMarketing({ children }) {
  const { profile } = useAuth()
  if (puo(profile, 'marketing')) return children
  return <div className="card mx-auto mt-6 max-w-md p-8 text-center"><p className="font-semibold text-gray-900">Non hai accesso a questa pagina</p><p className="mt-1 text-sm text-gray-500">Chiedi a un amministratore il permesso «Marketing».</p></div>
}
const M = el => <SoloMarketing>{el}</SoloMarketing>
const C = (titolo, testo) => <InCostruzione titolo={titolo} testo={testo} />

const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/dashboard/admin" replace /> },
  { path: '/login', element: <LoginPage /> },
  { element: <SoloStaff />, children: [{
    path: '/dashboard/admin', element: <AdminLayout />, children: [
      // 1.5.0: si entra dalla Console; la vecchia Panoramica generale resta raggiungibile da qui
      { index: true, element: M(<AdminPanoramica />) },
      { path: 'console', element: <Ingresso /> },
      { path: 'panoramica', element: M(<AdminPanoramica />) },
      { path: 'allarmi', element: <AdminAllarmi /> },
      { path: 'newsletter', element: S('contenuti', <AdminNewsletter />) },
      { path: 'frasi', element: S('contenuti', <AdminFrasi />) },
      { path: 'team', element: S('impostazioni', <MarketingTeam />) },
      // Marketing (base)
      { path: 'marketing/console', element: S('console', <MarketingConsole />) },
      { path: 'marketing/percorso', element: S('console', <PaginaPercorso />) },
      { path: 'marketing/flusso', element: S('console', <PaginaFlusso />) },
      { path: 'marketing/guida', element: <MarketingGuida /> },
      // Direttore IA (2.0.0): chat, team, post bocciati, esperienza, regole e istruzioni, percorso, lavori
      { path: 'marketing/ia', element: S('agente', <DirettoreChat />) },
      { path: 'marketing/ia/team', element: S('agente', <MarketingIA pagina="agente" parte="team" />) },
      { path: 'marketing/ia/bocciati', element: S('agente', <PostBocciati />) },
      { path: 'marketing/ia/esperienza', element: S('agente', <EsperienzaTeam />) },
      { path: 'marketing/ia/regole', element: S('agente', <MarketingIA pagina="agente" parte="regole" />) },
      { path: 'marketing/ia/percorso', element: S('agente', <MarketingIA pagina="agente" parte="percorso" />) },
      { path: 'marketing/ia/lavori', element: S('agente', <LavoriIA />) },
      { path: 'marketing/dna', element: S('impostazioni', <MarketingDna />) },
      { path: 'marketing/crm', element: S('impostazioni', <MarketingCrm />) },
      { path: 'marketing/obiettivi', element: S('risultati', <MarketingIA pagina="obiettivi" />) },
      { path: 'marketing/calendario', element: S('calendario', <MarketingIA pagina="calendario" />) },
      { path: 'marketing/intelligenza-artificiale', element: S('impostazioni', <MarketingIntelligenzaArtificiale />) },
      { path: 'marketing/in-attesa', element: S('approvare', <MarketingInAttesa />) },
      { path: 'blog', element: S('contenuti', <AdminBlog />) },
      { path: 'blog/nuovo', element: M(<AdminBlogEditor />) },
      { path: 'blog/:id', element: M(<AdminBlogEditor />) },
      { path: 'marketing/social', element: S('contenuti', <MarketingSocial />) },
      { path: 'marketing/email', element: S('contenuti', <MarketingEmail />) },
      { path: 'marketing/email/:id', element: M(<MarketingEmail />) },
      { path: 'marketing/email-automatiche', element: S('impostazioni', <MarketingEmailAutomatiche />) },
      { path: 'marketing/risorse', element: S('contenuti', <MarketingRisorse />) },
      { path: 'marketing/gruppi', element: S('contenuti', <MarketingGruppi />) },
      { path: 'marketing', element: S('risultati', <MarketingPanoramica />) },
      { path: 'marketing/statistiche', element: S('risultati', <MarketingStatistiche />) },
      { path: 'marketing/chi-paga', element: S('risultati', <MarketingChiPaga />) },
      { path: 'marketing/google', element: S('risultati', <MarketingGoogle />) },
      { path: 'marketing/orari', element: S('risultati', <MarketingOrari />) },
      { path: 'marketing/impostazioni', element: S('impostazioni', <MarketingImpostazioni />) },
      { path: 'marketing/formati', element: S('impostazioni', <MarketingFormati />) },
      { path: 'marketing/canali', element: S('impostazioni', <MarketingCanali />) },
      { path: 'marketing/collegamenti', element: S('impostazioni', <MarketingCollegamenti />) },
      // Aggiunte facoltative
      { path: 'marketing/recensioni', element: A('recensioni', S('contenuti', <MarketingRecensioni />)) },
      { path: 'marketing/passaparola', element: S('impostazioni', <MarketingPassaparola />) },
      { path: 'marketing/pubblicita', element: A('pubblicita', S('contenuti', <MarketingPubblicita />)) },
      // indirizzo di prima della 1.5.0
      { path: 'marketing/ia-secondo', element: <Navigate to="/dashboard/admin/marketing/ia/regole?p=secondo" replace /> },
      { path: 'marketing/secondo', element: A('secondo_pubblico', S('risultati', <PanoramicaSecondo />)) },
      { path: 'marketing/secondo/contatti', element: A('secondo_pubblico', S('risultati', <ContattiSecondo />)) },
      { path: 'marketing/secondo/in-attesa', element: A('secondo_pubblico', S('approvare', <MarketingInAttesa />)) },
      { path: 'marketing/secondo/blog', element: A('secondo_pubblico', S('contenuti', <AdminBlog />)) },
      { path: 'marketing/secondo/social', element: A('secondo_pubblico', S('contenuti', <MarketingSocial />)) },
      { path: 'marketing/secondo/newsletter', element: A('secondo_pubblico', S('contenuti', <NewsletterSecondo />)) },
      { path: 'marketing/secondo/benvenuto', element: A('secondo_pubblico', S('contenuti', <SerieSecondo />)) },
      { path: 'marketing/secondo/gruppi', element: A('secondo_pubblico', S('contenuti', <MarketingGruppi />)) },
      { path: 'marketing/secondo/regole', element: A('secondo_pubblico', S('impostazioni', <MarketingImpostazioni />)) },
      { path: 'marketing/secondo/formati', element: A('secondo_pubblico', S('impostazioni', <MarketingFormati />)) },
      // Area privata Nocanty (fuori dal marketing)
      { path: 'messaggi', element: C('Messaggi dal sito') },
      { path: 'idee', element: C('Coaching', 'I progetti che le persone ti propongono dal sito, da valutare.') },
      { path: 'academy', element: C('Academy') },
      { path: 'contabilita', element: C('Incassi e pagamenti') },
      { path: 'ia', element: C('IA e crediti') },
      { path: 'knowledge-base', element: C('Knowledge Base') },
      { path: 'corsi', element: C('Corsi') },
      { path: 'videoconferenze', element: C('Videoconferenze') },
      { path: 'agenda', element: C('Agenda e prenotazioni') },
      { path: 'documenti', element: C('Documenti') },
      { path: '*', element: <Navigate to="/dashboard/admin" replace /> },
    ] }] },
  { path: '*', element: <Navigate to="/dashboard/admin" replace /> },
])

export default function Router() { return <RouterProvider router={router} /> }
