import { CATALOGO_LINGUE, etichettaLunga } from '@/lib/lingue'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2, X, Save, Headphones, Quote, Mail, Eye, EyeOff, ImagePlus, ExternalLink, BookOpen } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'

const TIPI = { testimonianza: ['Testimonianze', Quote], lettera: ['Lettere', Mail], audiolibro: ['Audiolibri', Headphones] }
const LINGUE = { ...Object.fromEntries(Object.keys(CATALOGO_LINGUE).map(l => [l, etichettaLunga(l)])), tutte: '🌍 Tutte le lingue' }
const vuota = tipo => ({ tipo, lingua: 'it', titolo: '', autore: '', testo: '', copertina_url: '', link: '', durata: '', consenso: false, pubblicato: false, ordine: 0 })
const AIUTO = {
  testimonianza: { autore: 'Chi la racconta (es. «Anna, 38 anni, Milano» o «Testimonianza anonima»)', testo: 'La storia, con le sue parole' },
  lettera: { autore: 'Firma (es. «Antonio»)', testo: 'Il testo della lettera' },
  audiolibro: { autore: 'Autore o voce', testo: 'Descrizione breve' },
}

/** Marketing → Risorse: testimonianze, lettere e audiolibri della sezione pubblica «Risorse». I libri restano in Prodotti. */
export default function MarketingRisorse() {
  const { pathname } = useLocation()
  const base = pathname.startsWith('/dashboard/manager') ? '/dashboard/manager' : '/dashboard/admin'
  const qc = useQueryClient()
  const [tipo, setTipo] = useState('testimonianza')
  const [form, setForm] = useState(null)
  const { data: voci = [], isLoading } = useQuery({ queryKey: ['admin-risorse'], queryFn: async () => {
    const { data, error } = await supabase.from('risorse').select('*').order('tipo').order('ordine').order('created_at', { ascending: false }); if (error) throw error; return data } })
  const aggiorna = () => { qc.invalidateQueries({ queryKey: ['admin-risorse'] }); qc.invalidateQueries({ queryKey: ['risorse'] }) }

  const salva = useMutation({
    mutationFn: async f => {
      if (!f.titolo.trim()) throw new Error('Manca il titolo')
      if (f.tipo === 'testimonianza' && f.pubblicato && !f.consenso) throw new Error('Per pubblicare una testimonianza serve il consenso della persona')
      let copertina = f.copertina_url || null
      if (f.file) {
        const percorso = `${f.tipo}/${crypto.randomUUID()}-${f.file.name.replace(/[^\w.-]+/g, '_')}`
        const { error: e } = await supabase.storage.from('risorse').upload(percorso, f.file); if (e) throw e
        copertina = supabase.storage.from('risorse').getPublicUrl(percorso).data.publicUrl
      }
      const riga = { tipo: f.tipo, lingua: f.lingua, titolo: f.titolo.trim(), autore: f.autore?.trim() || null, testo: f.testo?.trim() || null, copertina_url: copertina,
        link: f.link?.trim() || null, durata: f.durata?.trim() || null, consenso: !!f.consenso, pubblicato: !!f.pubblicato, ordine: Number(f.ordine) || 0, updated_at: new Date().toISOString() }
      const { error } = f.id ? await supabase.from('risorse').update(riga).eq('id', f.id) : await supabase.from('risorse').insert(riga)
      if (error) throw error
    },
    onSuccess: () => { toast.success('Salvato'); setForm(null); aggiorna() },
    onError: e => toast.error(e.message),
  })
  const pubblica = useMutation({
    mutationFn: async v => {
      if (v.tipo === 'testimonianza' && !v.pubblicato && !v.consenso) throw new Error('Prima segna che la persona ha dato il consenso')
      const { error } = await supabase.from('risorse').update({ pubblicato: !v.pubblicato }).eq('id', v.id); if (error) throw error; return !v.pubblicato
    },
    onSuccess: p => { toast.success(p ? 'Pubblicato sul sito' : 'Tolto dal sito'); aggiorna() },
    onError: e => toast.error(e.message),
  })
  const elimina = useMutation({
    mutationFn: async v => { const { error } = await supabase.from('risorse').delete().eq('id', v.id); if (error) throw error },
    onSuccess: () => { toast.success('Eliminato'); aggiorna() },
    onError: e => toast.error(e.message),
  })

  const lista = voci.filter(v => v.tipo === tipo)
  const [Nome] = TIPI[tipo]
  return (
    <div className="space-y-6">
      <PageHeader title="Risorse" subtitle="Testimonianze, lettere e audiolibri della sezione «Risorse» del sito. Gli articoli sono nel Blog, i libri in Prodotti."
        action={<button onClick={() => setForm(vuota(tipo))} className="btn-primary inline-flex items-center gap-2 text-sm"><Plus className="w-4 h-4" />Aggiungi</button>} />

      <div className="flex flex-wrap items-center gap-2">
        {Object.entries(TIPI).map(([k, [l, I]]) => (
          <button key={k} onClick={() => setTipo(k)} className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm ${tipo === k ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700'}`}>
            <I className="w-4 h-4" />{l}<span className="opacity-60">{voci.filter(v => v.tipo === k).length}</span>
          </button>
        ))}
        <span className="mx-2 h-5 w-px bg-gray-200" />
        <Link to={`${base}/blog`} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900"><BookOpen className="w-4 h-4" />Articoli</Link>
        <Link to={`${base}/prodotti`} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900"><BookOpen className="w-4 h-4" />Libri</Link>
        <a href="/risorse" target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900">Vedi sul sito<ExternalLink className="w-3.5 h-3.5" /></a>
      </div>

      <div className="card divide-y divide-gray-100 overflow-hidden">
        {isLoading && <p className="p-6 text-sm text-gray-400">Carico…</p>}
        {!isLoading && !lista.length && <div className="p-10 text-center text-sm text-gray-400">Nessuna voce in «{Nome}». La scheda compare sul sito appena ne pubblichi una.<br /><button onClick={() => setForm(vuota(tipo))} className="mt-3 font-medium text-brand-600 hover:underline">Aggiungi la prima</button></div>}
        {lista.map(v => (
          <div key={v.id} className="flex items-center gap-4 px-5 py-4">
            {v.copertina_url ? <img src={v.copertina_url} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-gray-100">{(() => { const I = TIPI[v.tipo][1]; return <I className="w-5 h-5 text-gray-400" /> })()}</div>}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-gray-900">{v.titolo}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${v.pubblicato ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{v.pubblicato ? 'Sul sito' : 'Bozza'}</span>
                <span className="text-xs text-gray-400">{LINGUE[v.lingua]}</span>
                {v.tipo === 'testimonianza' && !v.consenso && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">Manca il consenso</span>}
              </div>
              <p className="truncate text-xs text-gray-500">{v.autore ? v.autore + ' · ' : ''}{(v.testo || '').slice(0, 140)}</p>
            </div>
            <button onClick={() => pubblica.mutate(v)} title={v.pubblicato ? 'Togli dal sito' : 'Pubblica'} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100">{v.pubblicato ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
            <button onClick={() => setForm({ ...vuota(v.tipo), ...v, autore: v.autore || '', testo: v.testo || '', link: v.link || '', durata: v.durata || '', copertina_url: v.copertina_url || '' })} title="Modifica" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"><Pencil className="w-4 h-4" /></button>
            <button onClick={() => confirm(`Eliminare «${v.titolo}»?`) && elimina.mutate(v)} title="Elimina" className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </div>

      {form && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 md:items-center" onClick={() => setForm(null)}>
          <form onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); salva.mutate(form) }} className="w-full max-w-2xl space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between"><h3 className="text-lg font-semibold text-gray-900">{form.id ? 'Modifica' : 'Nuova'} · {TIPI[form.tipo][0].toLowerCase().replace(/e$/, 'a').replace(/i$/, 'o')}</h3><button type="button" onClick={() => setForm(null)} className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm sm:col-span-2"><span className="mb-1 block text-gray-600">Titolo</span><input className="input" value={form.titolo} onChange={e => setForm({ ...form, titolo: e.target.value })} placeholder={form.tipo === 'testimonianza' ? 'Es. «Ho ritrovato la forza di ricominciare»' : form.tipo === 'lettera' ? 'Es. «A te che stai pensando di andartene»' : 'Titolo dell\'audiolibro'} /></label>
              <label className="block text-sm"><span className="mb-1 block text-gray-600">{AIUTO[form.tipo].autore}</span><input className="input" value={form.autore} onChange={e => setForm({ ...form, autore: e.target.value })} /></label>
              <label className="block text-sm"><span className="mb-1 block text-gray-600">Lingua</span><select className="input" value={form.lingua} onChange={e => setForm({ ...form, lingua: e.target.value })}>{Object.entries(LINGUE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label className="block text-sm sm:col-span-2"><span className="mb-1 block text-gray-600">{AIUTO[form.tipo].testo} <span className="text-gray-400">(una riga vuota = nuovo paragrafo)</span></span><textarea className="input min-h-[200px] leading-relaxed" value={form.testo} onChange={e => setForm({ ...form, testo: e.target.value })} /></label>
              {form.tipo === 'audiolibro' && <>
                <label className="block text-sm"><span className="mb-1 block text-gray-600">Link per ascoltarlo</span><input className="input" value={form.link} onChange={e => setForm({ ...form, link: e.target.value })} placeholder="https://…" /></label>
                <label className="block text-sm"><span className="mb-1 block text-gray-600">Durata</span><input className="input" value={form.durata} onChange={e => setForm({ ...form, durata: e.target.value })} placeholder="Es. 4 ore 20 min" /></label>
              </>}
              {form.tipo !== 'lettera' && (
                <label className="block text-sm sm:col-span-2"><span className="mb-1 flex items-center gap-1.5 text-gray-600"><ImagePlus className="w-4 h-4" />{form.tipo === 'audiolibro' ? 'Copertina' : 'Foto (facoltativa)'}{form.copertina_url && ' — già presente, caricane un\'altra per cambiarla'}</span><input type="file" accept="image/*" onChange={e => setForm({ ...form, file: e.target.files?.[0] })} className="text-sm" /></label>
              )}
              <label className="block text-sm"><span className="mb-1 block text-gray-600">Ordine (più basso = prima)</span><input type="number" className="input" value={form.ordine} onChange={e => setForm({ ...form, ordine: e.target.value })} /></label>
            </div>
            {form.tipo === 'testimonianza' && (
              <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><input type="checkbox" className="mt-0.5" checked={form.consenso} onChange={e => setForm({ ...form, consenso: e.target.checked })} />La persona ha dato il consenso scritto alla pubblicazione della sua storia (anche in forma anonima). Senza consenso la testimonianza non può andare sul sito.</label>
            )}
            <label className="flex items-center gap-2 text-sm font-medium text-gray-800"><input type="checkbox" checked={form.pubblicato} onChange={e => setForm({ ...form, pubblicato: e.target.checked })} />Pubblica sul sito</label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setForm(null)} className="btn-secondary">Annulla</button>
              <button disabled={salva.isPending} className="btn-primary inline-flex items-center gap-1.5"><Save className="w-4 h-4" />{salva.isPending ? 'Salvo…' : 'Salva'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
