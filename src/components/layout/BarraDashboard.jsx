import { useEffect } from 'react'
import { Menu } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import MenuAccount from '@/components/MenuAccount'
import AiutoPagina from '@/components/AiutoPagina'
import AvvisiAdmin, { StrisciaUrgenti } from '@/components/AvvisiAdmin'
import { applicaTema, togliTema } from '@/lib/tema'

/** Barra in alto nelle dashboard: menu (solo telefono), titolo, lingua, notifiche e menu del profilo. */
export default function BarraDashboard({ titolo, onMenu }) {
  const { profile } = useAuth()
  const staff = ['admin', 'manager'].includes(profile?.role)
  // Tema chiaro/scuro solo nelle aree riservate: uscendo, il sito pubblico torna chiaro
  useEffect(() => {
    applicaTema()
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    const cambia = () => applicaTema()
    mq?.addEventListener?.('change', cambia)
    return () => { mq?.removeEventListener?.('change', cambia); togliTema() }
  }, [])
  return (
    <>
    <header className="flex items-center justify-between gap-3 px-4 lg:px-6 h-14 bg-white border-b border-gray-200 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <button onClick={onMenu} className="lg:hidden p-2 rounded-md hover:bg-gray-100"><Menu className="w-5 h-5" /></button>
        <span className="lg:hidden font-semibold text-sm truncate">{titolo}</span>
      </div>
      <div className="flex items-center gap-1">
        {staff && <AiutoPagina />}
        {staff && <AvvisiAdmin />}
        <MenuAccount />
      </div>
    </header>
    {/* Striscia rossa delle cose urgenti (entro 24 ore e guasti), solo per lo staff */}
    {staff && <StrisciaUrgenti />}
    </>
  )
}
