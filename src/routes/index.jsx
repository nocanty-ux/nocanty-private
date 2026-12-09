import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider, Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import MfaGate from '@/components/MfaGate'
import LoginPage from '@/pages/auth/LoginPage'
import InCostruzione from '@/pages/dashboard/admin/InCostruzione'

const p = carica => { const C = lazy(carica); return function Pigro(props) { return <Suspense fallback={null}><C {...props} /></Suspense> } }
const AdminLayout = p(() => import('@/components/layout/AdminLayout'))

function SoloStaff() {
  const { user, profile, loading } = useAuth()
  if (loading) return <div className="min-h-screen" />
  if (!user) return <Navigate to="/login" replace />
  if (!['admin', 'manager'].includes(profile?.role)) return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center"><div className="card p-8 max-w-md"><p className="font-semibold">Questo account non ha accesso all’area privata</p><p className="text-sm text-gray-500 mt-1">Chiedi a un amministratore di darti l’accesso.</p></div></div>
  )
  return <MfaGate><Outlet /></MfaGate>
}


const ConsoleSteadyPost = p(() => import('@/pages/dashboard/admin/ConsoleSteadyPost'))
const C = (titolo, testo) => <InCostruzione titolo={titolo} testo={testo} />

const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/dashboard/admin" replace /> },
  { path: '/login', element: <LoginPage /> },
  { element: <SoloStaff />, children: [{
    path: '/dashboard/admin', element: <AdminLayout />, children: [
      { index: true, element: C('Panoramica', 'Il cruscotto dell’area privata. Il marketing ora è in SteadyPost: lo colleghi dalla Console.') },
      // Marketing: tutto in SteadyPost (app.steadypost.ch). Qui resta solo il collegamento.
      { path: 'steadypost/console', element: <ConsoleSteadyPost nomeCrm="Nocanty" /> },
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
