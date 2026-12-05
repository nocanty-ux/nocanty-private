import { useState } from 'react'
import { toast } from 'sonner'
import { Search, X, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'

/**
 * Finestra per scegliere la copertina tra le foto di Unsplash (gratuite, con citazione del fotografo).
 * Se l'articolo è già salvato, la foto va subito a tutte le sue lingue.
 */
export default function ScegliFotoUnsplash({ articoloId, postIds, suggerimento = '', onScelta, onChiudi }) {
  const [q, setQ] = useState(suggerimento)
  const [foto, setFoto] = useState([])
  const [carico, setCarico] = useState(false)
  const [scelgo, setScelgo] = useState(null)

  async function cerca(e) {
    e?.preventDefault()
    if (!q.trim()) return
    setCarico(true)
    const { data, error } = await supabase.functions.invoke('mkt-foto-copertina', { body: { azione: 'cerca', q } })
    setCarico(false)
    if (error || data?.errore) return toast.error(data?.errore || 'Ricerca non riuscita')
    setFoto(data.foto || [])
    if (!data.foto?.length) toast('Nessuna foto: prova parole in inglese (es. "office desk")')
  }

  async function scegli(f) {
    setScelgo(f.id)
    if (postIds?.length) {
      const { data, error } = await supabase.functions.invoke('mkt-foto-copertina', { body: { azione: 'scegli_post', post_ids: postIds, foto: f } })
      if (error || data?.errore) { setScelgo(null); return toast.error(data?.errore || 'Non riuscito') }
      onScelta?.(f); toast.success('Foto cambiata in tutte le lingue del post'); onChiudi(); return
    }
    if (articoloId) {
      const { data, error } = await supabase.functions.invoke('mkt-foto-copertina', { body: { azione: 'scegli', articolo_id: articoloId, foto: f } })
      if (error || data?.errore) { setScelgo(null); return toast.error(data?.errore || 'Non riuscito') }
    }
    onScelta({ url: f.url, credito: f.autore, credito_url: f.autore_url })
    toast.success(articoloId ? 'Copertina messa a tutte le lingue dell\'articolo' : 'Copertina scelta: salva l\'articolo')
    onChiudi()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onChiudi} />
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <p className="font-semibold text-gray-900">{postIds ? 'Cambia la foto del post' : 'Scegli una foto da Unsplash'}</p>
          <button onClick={onChiudi} className="p-1.5 rounded-md hover:bg-gray-100"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={cerca} className="flex gap-2 px-5 py-3">
          <input className="input text-sm flex-1" value={q} onChange={e => setQ(e.target.value)} placeholder='Parole in inglese, es. "people working together"' autoFocus />
          <button className="btn-primary text-sm inline-flex items-center gap-1.5" disabled={carico}>{carico ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}Cerca</button>
        </form>
        <div className="flex-1 overflow-y-auto px-5 pb-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {foto.map(f => (
            <button key={f.id} type="button" onClick={() => scegli(f)} disabled={!!scelgo}
              className="group relative overflow-hidden rounded-lg ring-1 ring-gray-200 hover:ring-2 hover:ring-rose-400 text-left">
              <img src={f.anteprima} alt={f.descrizione} className="aspect-[16/10] w-full object-cover" />
              <span className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent px-2 py-1.5 text-[11px] text-white">{f.autore}</span>
              {scelgo === f.id && <span className="absolute inset-0 bg-white/60 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin" /></span>}
            </button>
          ))}
          {!foto.length && !carico && <p className="col-span-full text-center text-sm text-gray-400 py-10">Scrivi cosa cerchi e premi Cerca</p>}
        </div>
        <p className="px-5 py-3 border-t border-gray-100 text-xs text-gray-500">{postIds ? 'Scegli una foto adatta al tema e al tono del post: il titolo e il logo restano.' : 'Foto gratuite di Unsplash. Sotto la copertina comparirà «Foto di … su Unsplash», come chiede la licenza.'}</p>
      </div>
    </div>
  )
}
