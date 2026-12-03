import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

/** Immagini di un post: si aprono a tutto schermo con un clic; il carosello mostra tutte le slide e si sfoglia con le frecce. */
export default function GalleriaPost({ immagini, piccola = false }) {
  const lista = (immagini || []).filter(Boolean)
  const [aperta, setAperta] = useState(null)
  useEffect(() => {
    if (aperta === null) return
    const tasto = e => {
      if (e.key === 'Escape') setAperta(null)
      if (e.key === 'ArrowRight') setAperta(i => Math.min(lista.length - 1, i + 1))
      if (e.key === 'ArrowLeft') setAperta(i => Math.max(0, i - 1))
    }
    window.addEventListener('keydown', tasto)
    return () => window.removeEventListener('keydown', tasto)
  }, [aperta, lista.length])
  if (!lista.length) return null
  return (
    <>
      {piccola ? (
        <button type="button" onClick={() => setAperta(0)} className="relative h-24 w-24 shrink-0" title="Apri l'immagine">
          <img src={lista[0]} alt="" className="h-24 w-24 rounded-lg object-cover ring-1 ring-gray-200" />
          {lista.length > 1 && <span className="absolute bottom-1 right-1 rounded-full bg-black/70 px-1.5 text-[10px] font-semibold text-white">1/{lista.length}</span>}
        </button>
      ) : lista.length === 1 ? (
        <button type="button" onClick={() => setAperta(0)} className="mt-3 block w-full" title="Apri l'immagine">
          <img src={lista[0]} alt="" className="w-full rounded-lg bg-gray-50 object-contain" />
        </button>
      ) : (
        <div className="mt-3">
          <div className="flex gap-2 overflow-x-auto pb-1 snap-x">
            {lista.map((u, i) => (
              <button key={i} type="button" onClick={() => setAperta(i)} className="relative shrink-0 snap-start" title={`Slide ${i + 1}`}>
                <img src={u} alt="" loading="lazy" className="h-40 w-32 rounded-lg object-cover ring-1 ring-gray-200" />
                <span className="absolute bottom-1 right-1 rounded-full bg-black/70 px-1.5 text-[10px] font-semibold text-white">{i + 1}/{lista.length}</span>
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-gray-500">Carosello di {lista.length} immagini: clicca per aprirle</p>
        </div>
      )}
      {aperta !== null && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4" onClick={() => setAperta(null)}>
          <button type="button" className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" onClick={() => setAperta(null)}><X className="w-5 h-5" /></button>
          {aperta > 0 && <button type="button" className="absolute left-4 rounded-full bg-white/10 p-3 text-white hover:bg-white/20" onClick={e => { e.stopPropagation(); setAperta(aperta - 1) }}><ChevronLeft className="w-6 h-6" /></button>}
          <img src={lista[aperta]} alt="" className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain" onClick={e => e.stopPropagation()} />
          {aperta < lista.length - 1 && <button type="button" className="absolute right-4 rounded-full bg-white/10 p-3 text-white hover:bg-white/20" onClick={e => { e.stopPropagation(); setAperta(aperta + 1) }}><ChevronRight className="w-6 h-6" /></button>}
          {lista.length > 1 && <p className="absolute bottom-4 text-sm text-white/80">{aperta + 1} / {lista.length}</p>}
        </div>
      )}
    </>
  )
}
