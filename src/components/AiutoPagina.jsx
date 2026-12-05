import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { HelpCircle, ArrowRight, X } from 'lucide-react'
import { capitoloDellaPagina } from '@/lib/guida'
import { useAggiunte } from '@/lib/aggiunte'

const B = '/dashboard/admin'

/** Il «?» in alto: spiega la pagina in cui sei con il suo capitolo della Guida. */
export default function AiutoPagina() {
  const { pathname } = useLocation()
  const aggiunte = useAggiunte()
  const [aperto, setAperto] = useState(false)
  const box = useRef(null)
  const relativo = pathname.startsWith(B) ? pathname.slice(B.length) : pathname
  const c = capitoloDellaPagina(relativo, aggiunte)
  useEffect(() => { setAperto(false) }, [pathname])
  useEffect(() => {
    if (!aperto) return
    const fuori = e => { if (box.current && !box.current.contains(e.target)) setAperto(false) }
    document.addEventListener('mousedown', fuori)
    return () => document.removeEventListener('mousedown', fuori)
  }, [aperto])
  if (!c || c.id === 'come') return null
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setAperto(x => !x)} title="Come si usa questa pagina" aria-label="Come si usa questa pagina"
        className="p-2 rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-800"><HelpCircle className="w-5 h-5" /></button>
      {aperto && (
        <div className="absolute right-0 top-11 z-50 w-80 max-w-[90vw] rounded-xl border border-gray-200 bg-white p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold text-gray-900">{c.titolo}</p>
            <button type="button" onClick={() => setAperto(false)} className="text-gray-400 hover:text-gray-700" aria-label="Chiudi"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto text-sm text-gray-600">
            {c.testo.slice(0, 4).map((t, i) => <p key={i}>{t}</p>)}
          </div>
          <Link to={`${B}/marketing/guida#${c.id}`} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
            Apri il capitolo nella Guida <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  )
}
