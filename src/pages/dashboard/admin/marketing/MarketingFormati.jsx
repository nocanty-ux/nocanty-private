import GalleriaPost from '@/components/admin/GalleriaPost'
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Upload, Trash2, ImageIcon } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { usaPubblico } from '@/components/admin/SchedeMarketing'

// I 4 modelli grafici (api/slide.js): l'IA li alterna secondo le percentuali di ogni social
export const STILI_GRAFICI = [
  { id: 'foto', label: 'Foto simbolica + frase', spiega: 'Una foto vera scelta sul tema, con una frase in italiano sopra' },
  { id: 'olga', label: 'Antonio + frase', spiega: 'Una foto di Antonio con un suo pensiero' },
  { id: 'carosello', label: 'Carosello', spiega: '5–7 slide di consigli, la prima con foto' },
  { id: 'citazione', label: 'Frase su sfondo scuro', spiega: 'Una frase grande sui colori Nocanty' },
]
const SOCIAL = [
  { id: 'facebook', label: 'Facebook', formati: ['191x100', '1x1', '4x5'] },
  { id: 'instagram', label: 'Instagram', formati: ['4x5', '1x1', '9x16'] },
  { id: 'tiktok', label: 'TikTok', formati: ['9x16'] },
  { id: 'linkedin', label: 'LinkedIn', formati: ['191x100', '1x1', '4x5'] },
]
const NOMI_FORMATO = { '191x100': 'Orizzontale 1200×628', '1x1': 'Quadrato 1080×1080', '4x5': 'Verticale 1080×1350', '9x16': 'Storia 1080×1920' }
const EMOJI = [['nessuna', 'Nessuna'], ['poche', 'Poche (1–2)'], ['si', 'Sì, dove servono']]

export const FORMATI_DEFAULT = {
  facebook: { formato: '191x100', stili: { foto: 60, olga: 0, carosello: 20, citazione: 20 }, max_caratteri: 600, hashtag_n: 3, hashtag_fissi: '#nocanty #imprenditori', invito: 'Leggi di più su www.nocanty.com', emoji: 'poche', pro: 0 },
  instagram: { formato: '4x5', stili: { foto: 50, olga: 0, carosello: 30, citazione: 20 }, max_caratteri: 900, hashtag_n: 8, hashtag_fissi: '#nocanty #imprenditori', invito: 'Link in bio.', emoji: 'poche', pro: 0 },
  tiktok: { formato: '9x16', stili: { foto: 40, olga: 0, carosello: 60, citazione: 0 }, max_caratteri: 300, hashtag_n: 4, hashtag_fissi: '#nocanty', invito: 'Link in bio.', emoji: 'poche', pro: 0 },
  linkedin: { formato: '191x100', stili: { foto: 60, olga: 0, carosello: 20, citazione: 20 }, max_caratteri: 1300, hashtag_n: 3, hashtag_fissi: '#imprenditorialità #nocanty', invito: 'Approfondisci su www.nocanty.com', emoji: 'nessuna', pro: 30 },
}
export const FORMATI_DEFAULT_PRO = {
  facebook: { formato: '191x100', stili: { foto: 60, olga: 0, carosello: 20, citazione: 20 }, max_caratteri: 700, hashtag_n: 3, hashtag_fissi: '#nocantyacademy', invito: "Scopri l'Academy: www.nocanty.com/academy", emoji: 'poche' },
  instagram: { formato: '4x5', stili: { foto: 50, olga: 0, carosello: 30, citazione: 20 }, max_caratteri: 900, hashtag_n: 8, hashtag_fissi: '#nocantyacademy', invito: 'Link in bio.', emoji: 'poche' },
  tiktok: { formato: '9x16', stili: { foto: 40, olga: 0, carosello: 60, citazione: 0 }, max_caratteri: 300, hashtag_n: 4, hashtag_fissi: '#nocantyacademy', invito: 'Link in bio.', emoji: 'poche' },
  linkedin: { formato: '191x100', stili: { foto: 60, olga: 0, carosello: 20, citazione: 20 }, max_caratteri: 1300, hashtag_n: 3, hashtag_fissi: '#nocantyacademy #formazione', invito: "Scopri l'Academy su www.nocanty.com/academy", emoji: 'nessuna' },
}
const ESEMPI = {
  foto: 'stile=foto&foto=https%3A%2F%2Fimages.unsplash.com%2Fphoto-1500530855697-b586d89ba3ee%3Fw%3D1080%26h%3D1350%26fit%3Dcrop&titolo=Il%20mercato%20viene%20prima%20dell%27idea',
  olga: 'stile=olga&titolo=Non%20devi%20decidere%20tutto%20oggi.%20Devi%20solo%20fare%20il%20primo%20passo.',
  carosello: [
    'stile=foto&n=1&tot=4&foto=https%3A%2F%2Fimages.unsplash.com%2Fphoto-1469474968028-56623f02e42e%3Fw%3D1080%26h%3D1350%26fit%3Dcrop&titolo=3%20domande%20prima%20di%20aprire',
    'stile=testo&n=2&tot=4&titolo=1.%20Chi%20ha%20il%20problema%3F&testo=Scrivi%20tre%20posti%20dove%20queste%20persone%20spendono%20gi%C3%A0%20soldi%20per%20risolverlo.',
    'stile=testo&n=3&tot=4&titolo=2.%20Quanto%20costa%20trovarli%3F&testo=Se%20un%20cliente%20costa%20pi%C3%B9%20di%20quello%20che%20ti%20lascia%2C%20rivedi%20l%27idea%20adesso.',
    'stile=testo&n=4&tot=4&titolo=3.%20Qualcuno%20ha%20gi%C3%A0%20detto%20s%C3%AC%3F&testo=Prima%20di%20aprire%2C%20vendi%20a%20cinque%20persone.%20Se%20nessuno%20compra%2C%20hai%20risparmiato.',
  ],
  citazione: 'stile=citazione&titolo=Un%27idea%20che%20regge%20si%20vede%20prima%20di%20spendere.',
}

/** Impostazioni marketing → Formati dei post: come deve essere fatto ogni post, social per social. L'IA lo rilegge ogni venerdì. */
export default function MarketingFormati() {
  const pro = usaPubblico() === 'professionisti'
  const CHIAVE = pro ? 'formati_post_pro' : 'formati_post'
  const qc = useQueryClient()
  const { data } = useQuery({
    queryKey: ['formati-post', CHIAVE],
    queryFn: async () => {
      const { data } = await supabase.from('impostazioni_sito').select('valore').eq('chiave', CHIAVE).maybeSingle()
      try { return JSON.parse(data?.valore || '{}') } catch { return {} }
    },
  })
  const { data: fotoAntonio = [] } = useQuery({
    queryKey: ['foto-olga'],
    queryFn: async () => (await supabase.storage.from('risorse').list('olga', { sortBy: { column: 'created_at', order: 'desc' } })).data?.filter(f => f.name !== '.emptyFolderPlaceholder') || [],
  })
  const DEF = pro ? FORMATI_DEFAULT_PRO : FORMATI_DEFAULT
  const [f, setF] = useState(DEF)
  const [carico, setCarico] = useState(false)
  useEffect(() => { if (data) setF(Object.fromEntries(SOCIAL.map(s => [s.id, { ...DEF[s.id], ...(data[s.id] || {}), stili: { ...DEF[s.id].stili, ...(data[s.id]?.stili || {}) } }]))) }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  const cambia = (s, k, v) => setF(x => ({ ...x, [s]: { ...x[s], [k]: v } }))
  const cambiaStile = (s, k, v) => setF(x => ({ ...x, [s]: { ...x[s], stili: { ...x[s].stili, [k]: Math.max(0, Math.min(100, Number(v) || 0)) } } }))
  const totale = s => Object.values(f[s].stili).reduce((a, b) => a + b, 0)
  const urlFoto = nome => supabase.storage.from('risorse').getPublicUrl(`olga/${nome}`).data.publicUrl

  const salva = async () => {
    const sbagliato = SOCIAL.find(s => totale(s.id) !== 100)
    if (sbagliato) return toast.error(`${sbagliato.label}: le percentuali dei modelli devono fare 100`)
    const { error } = await supabase.from('impostazioni_sito').upsert({ chiave: CHIAVE, valore: JSON.stringify(f), aggiornato_il: new Date().toISOString() })
    if (error) return toast.error(error.message)
    toast.success('Salvato: l\'IA lo userà lunedì'); qc.invalidateQueries({ queryKey: ['formati-post', CHIAVE] })
  }
  const caricaFoto = async e => {
    const files = [...(e.target.files || [])]; if (!files.length) return
    setCarico(true)
    for (const file of files) {
      const { error } = await supabase.storage.from('risorse').upload(`olga/${Date.now()}-${file.name.replace(/[^a-z0-9.]+/gi, '-')}`, file, { contentType: file.type })
      if (error) toast.error(error.message)
    }
    setCarico(false); e.target.value = ''; qc.invalidateQueries({ queryKey: ['foto-olga'] })
  }
  const togliFoto = async nome => {
    const { error } = await supabase.storage.from('risorse').remove([`olga/${nome}`])
    if (error) return toast.error(error.message)
    qc.invalidateQueries({ queryKey: ['foto-olga'] })
  }

  return (
    <div className="space-y-5">
      <PageHeader title={pro ? 'Formati dei post · Academy' : 'Formati dei post'} subtitle={pro ? "Come devono essere fatti i post per l’Academy, social per social. L'IA li rilegge ogni venerdì." : "Come deve essere fatto ogni post, social per social. L'IA rilegge queste regole ogni venerdì quando prepara la settimana."} action={<button onClick={salva} className="btn-primary">Salva</button>} />

      <div className="card p-6">
        <h2 className="font-semibold text-gray-900">I 4 modelli grafici</h2>
        <p className="mt-1 text-sm text-gray-600">Ogni immagine dei post nasce da uno di questi modelli, con i colori e il logo del sito. Per ogni social scegli quanto usarli.</p>
        <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
          {STILI_GRAFICI.map(st => (
            <figure key={st.id} className="space-y-2">
              <GalleriaPost piccola={false} immagini={(Array.isArray(ESEMPI[st.id]) ? ESEMPI[st.id] : [ESEMPI[st.id]]).map(q => `/api/slide?formato=4x5&${q}`)} />
              <figcaption><p className="text-sm font-medium text-gray-900">{st.label}</p><p className="text-xs text-gray-500">{st.spiega}</p></figcaption>
            </figure>
          ))}
        </div>
      </div>

      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-gray-900">Foto di Antonio</h2>
            <p className="mt-1 text-sm text-gray-600">Le usa il modello «Antonio + frase». Meglio foto verticali, luminose, con il viso ben visibile. Più foto ci sono, meno si ripetono.</p>
          </div>
          <label className="btn-secondary inline-flex cursor-pointer items-center gap-2 text-sm"><Upload className="h-4 w-4" />{carico ? 'Carico…' : 'Carica foto'}<input type="file" accept="image/*" multiple className="hidden" onChange={caricaFoto} /></label>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {fotoAntonio.length === 0 && <p className="flex items-center gap-2 text-sm text-gray-500"><ImageIcon className="h-4 w-4" />Nessuna foto caricata: finché è vuoto si usa la foto di Antonio del sito.</p>}
          {fotoAntonio.map(x => (
            <div key={x.name} className="group relative">
              <img src={urlFoto(x.name)} alt="" className="h-28 w-24 rounded-lg border border-gray-200 object-cover" />
              <button onClick={() => togliFoto(x.name)} title="Togli" className="absolute right-1 top-1 hidden rounded bg-white/90 p-1 text-red-600 group-hover:block"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {SOCIAL.map(s => {
          const v = f[s.id]; const tot = totale(s.id)
          return (
            <div key={s.id} className="card space-y-4 p-6">
              <h2 className="font-semibold text-gray-900">{s.label}</h2>
              <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Formato dell'immagine</span>
                <select value={v.formato} onChange={e => cambia(s.id, 'formato', e.target.value)} className="input w-full">{s.formati.map(x => <option key={x} value={x}>{NOMI_FORMATO[x]}</option>)}</select>
              </label>
              <div>
                <p className="mb-1 flex items-center justify-between text-sm font-medium text-gray-700">Modelli grafici <span className={`text-xs ${tot === 100 ? 'text-emerald-600' : 'text-red-600'}`}>totale {tot}%</span></p>
                <div className="grid grid-cols-2 gap-2">
                  {STILI_GRAFICI.map(st => (
                    <label key={st.id} className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700">{st.label}
                      <span className="flex items-center gap-1"><input type="number" min={0} max={100} step={5} value={v.stili[st.id]} onChange={e => cambiaStile(s.id, st.id, e.target.value)} className="w-14 rounded border border-gray-200 px-1 py-0.5 text-right" />%</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Testo massimo (caratteri)</span><input type="number" min={80} max={3000} value={v.max_caratteri} onChange={e => cambia(s.id, 'max_caratteri', Number(e.target.value))} className="input w-full" /></label>
                <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Emoji</span><select value={v.emoji} onChange={e => cambia(s.id, 'emoji', e.target.value)} className="input w-full">{EMOJI.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Quanti hashtag</span><input type="number" min={0} max={30} value={v.hashtag_n} onChange={e => cambia(s.id, 'hashtag_n', Number(e.target.value))} className="input w-full" /></label>
              </div>
              <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Hashtag sempre presenti</span><input value={v.hashtag_fissi} onChange={e => cambia(s.id, 'hashtag_fissi', e.target.value)} className="input w-full" placeholder="#divorziofacile" /></label>
              <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Invito finale</span><input value={v.invito} onChange={e => cambia(s.id, 'invito', e.target.value)} className="input w-full" /></label>
            </div>
          )
        })}
      </div>
      <button onClick={salva} className="btn-primary">Salva</button>
    </div>
  )
}
