import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider, Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import MfaGate from '@/components/MfaGate'
import SchedeMarketing from '@/components/admin/SchedeMarketing'
import LoginPage from '@/pages/auth/LoginPage'
import InCostruzione from '@/pages/dashboard/admin/InCostruzione'

const p = carica => { const C = lazy(carica); return function Pigro(props) { return <Suspense fallback={null}><C {...props} /></Suspense> } }
const AdminLayout = p(() => import('@/components/layout/AdminLayout'))
const AdminBlog = p(() => import('@/pages/dashboard/admin/AdminBlog'))
const AdminBlogEditor = p(() => import('@/pages/dashboard/admin/AdminBlogEditor'))
const AdminNewsletter = p(() => import('@/pages/dashboard/admin/AdminNewsletter'))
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
const MarketingImpostazioni = p(() => import('@/pages/dashboard/admin/marketing/MarketingImpostazioni'))
const MarketingFormati = p(() => import('@/pages/dashboard/admin/marketing/MarketingFormati'))
const MarketingCanali = p(() => import('@/pages/dashboard/admin/marketing/MarketingCanali'))
const MarketingCollegamenti = p(() => import('@/pages/dashboard/admin/marketing/MarketingCollegamenti'))
const MarketingPassaparola = p(() => import('@/pages/dashboard/admin/marketing/MarketingPassaparola'))
const Pro = carica => p(() => import('@/pages/dashboard/admin/marketing/MarketingProfessionisti').then(m => ({ default: m[carica] })))
const ProPanoramica = Pro('ProPanoramica'), ProCollega = Pro('ProCollega'), ProPubblicita = Pro('ProPubblicita'), ProNewsletter = Pro('ProNewsletter'), ProSerie = Pro('ProSerie')

function SoloStaff() {
  const { user, profile, loading } = useAuth()
  if (loading) return <div className="min-h-screen" />
  if (!user) return <Navigate to="/login" replace />
  if (!['admin', 'manager'].includes(profile?.role)) return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center"><div className="card p-8 max-w-md"><p className="font-semibold">Account senza accesso all’area privata</p><p className="text-sm text-gray-500 mt-1">Chiedi all’amministratore di darti un ruolo.</p></div></div>
  )
  return <MfaGate><Outlet /></MfaGate>
}

const S = (sezione, el) => <SchedeMarketing sezione={sezione}>{el}</SchedeMarketing>
const AdminPanoramica = p(() => import('@/pages/dashboard/admin/AdminPanoramica'))
const AdminAllarmi = p(() => import('@/pages/dashboard/admin/AdminAllarmi'))
const C = (titolo, testo) => <InCostruzione titolo={titolo} testo={testo} />

const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/dashboard/admin" replace /> },
  { path: '/login', element: <LoginPage /> },
  { element: <SoloStaff />, children: [{
    path: '/dashboard/admin', element: <AdminLayout />, children: [
      { index: true, element: <AdminPanoramica /> },
      // Persone
      { path: 'allarmi', element: <AdminAllarmi /> },
      { path: 'newsletter', element: <AdminNewsletter /> },
      { path: 'messaggi', element: C('Messaggi dal sito') },
      { path: 'idee', element: C('Coaching', 'I progetti che le persone ti propongono dal sito, da valutare.') },
      { path: 'academy', element: C('Academy') },
      // Amministrazione
      { path: 'contabilita', element: C('Incassi e pagamenti') },
      // Marketing (kit Pilota)
      { path: 'marketing/console', element: <MarketingConsole /> },
      { path: 'marketing/ia', element: <MarketingIA /> },
      { path: 'marketing/ia-pro', element: <MarketingIA pubblico="professionisti" /> },
      { path: 'marketing/in-attesa', element: S('contenuti', <MarketingInAttesa />) },
      { path: 'blog', element: S('contenuti', <AdminBlog />) },
      { path: 'blog/nuovo', element: <AdminBlogEditor /> },
      { path: 'blog/:id', element: <AdminBlogEditor /> },
      { path: 'marketing/social', element: S('contenuti', <MarketingSocial />) },
      { path: 'marketing/email', element: S('contenuti', <MarketingEmail />) },
      { path: 'marketing/email/:id', element: <MarketingEmail /> },
      { path: 'marketing/email-automatiche', element: S('contenuti', <MarketingEmailAutomatiche />) },
      { path: 'marketing/risorse', element: S('contenuti', <MarketingRisorse />) },
      { path: 'marketing/recensioni', element: S('contenuti', <MarketingRecensioni />) },
      { path: 'marketing/gruppi', element: S('gruppi', <MarketingGruppi />) },
      { path: 'marketing', element: S('risultati', <MarketingPanoramica />) },
      { path: 'marketing/statistiche', element: S('risultati', <MarketingStatistiche />) },
      { path: 'marketing/chi-paga', element: S('risultati', <MarketingChiPaga />) },
      { path: 'marketing/google', element: S('risultati', <MarketingGoogle />) },
      { path: 'marketing/impostazioni', element: S('impostazioni', <MarketingImpostazioni />) },
      { path: 'marketing/formati', element: S('impostazioni', <MarketingFormati />) },
      { path: 'marketing/canali', element: S('impostazioni', <MarketingCanali />) },
      { path: 'marketing/collegamenti', element: S('impostazioni', <MarketingCollegamenti />) },
      { path: 'marketing/passaparola', element: S('impostazioni', <MarketingPassaparola />) },
      { path: 'marketing/pro', element: S('risultati', <ProPanoramica />) },
      { path: 'marketing/pro/collega', element: S('risultati', <ProCollega />) },
      { path: 'marketing/pro/pubblicita', element: S('risultati', <ProPubblicita />) },
      { path: 'marketing/pro/in-attesa', element: S('contenuti', <MarketingInAttesa />) },
      { path: 'marketing/pro/blog', element: S('contenuti', <AdminBlog />) },
      { path: 'marketing/pro/social', element: S('contenuti', <MarketingSocial />) },
      { path: 'marketing/pro/newsletter', element: S('contenuti', <ProNewsletter />) },
      { path: 'marketing/pro/benvenuto', element: S('contenuti', <ProSerie />) },
      { path: 'marketing/pro/gruppi', element: S('gruppi', <MarketingGruppi />) },
      { path: 'marketing/pro/regole', element: S('impostazioni', <MarketingImpostazioni />) },
      { path: 'marketing/pro/formati', element: S('impostazioni', <MarketingFormati />) },
      { path: 'marketing/pro/premio', element: S('impostazioni', <ProCollega soloPremio />) },
      // IA
      { path: 'ia', element: C('IA e crediti') },
      { path: 'knowledge-base', element: C('Knowledge Base') },
      // Prodotti
      { path: 'corsi', element: C('Corsi') },
      { path: 'videoconferenze', element: C('Videoconferenze') },
      // Sito e lavoro
      { path: 'agenda', element: C('Agenda e prenotazioni') },
      { path: 'documenti', element: C('Documenti') },
      { path: 'team', element: C('Team e ruoli') },
      { path: '*', element: <Navigate to="/dashboard/admin" replace /> },
    ] }] },
  { path: '*', element: <Navigate to="/dashboard/admin" replace /> },
])

export default function Router() { return <RouterProvider router={router} /> }
