import { useEffect, useRef, useState } from 'react'
import { perCampo, daCampo, fusoDiverso, etichettaFuso } from '@/lib/fuso'
import ScegliFotoUnsplash from '@/components/ScegliFotoUnsplash'
import { useNavigate, useParams, Link, useSearchParams } from 'react-router-dom'
import {
    ArrowLeft,
    Bold,
    Italic,
    Heading2,
    Heading3,
    List,
    Quote,
    Link2,
    Save,
    Eye,
    Trash2,
    Loader2,
    Send,
    CheckCircle2,
    AlertCircle,
    Image as ImageIcon,
    Upload,
    X,
} from 'lucide-react'
import DOMPurify from 'dompurify'
import { STATI_MKT, LINGUE_CONTENUTI } from '@/lib/marketing'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'
import { useLingueAttive, lp } from '@/lib/lingue'
import { useAggiunte } from '@/lib/aggiunte'

/**
 * AdminBlogEditor — editor articolo (nuovo o modifica).
 * Path: src/pages/dashboard/admin/AdminBlogEditor.jsx
 * Rotte: /dashboard/admin/blog/nuovo  e  /dashboard/admin/blog/:id
 *
 * Upload immagini: cartella `mkt_risorse` dello storage del modulo (la crea base.sql).
 *  - Copertine: prefisso `blog/copertine/`
 *  - Immagini inline nel contenuto: prefisso `blog/inline/`
 */
export default function AdminBlogEditor() {
    const lingueAttive = useLingueAttive()
    const { id } = useParams()
    const navigate = useNavigate()
    const { profile } = useAuth()
    const isNew = !id

    // Form state
    const [titolo, setTitolo] = useState('')
    const [slug, setSlug] = useState('')
    const [slugManuale, setSlugManuale] = useState(false)
    const [estratto, setEstratto] = useState('')
    const [contenuto, setContenuto] = useState('')
    const [copertinaUrl, setCopertinaUrl] = useState('')
    const [credito, setCredito] = useState({ nome: null, url: null })
    const [fotoAperta, setFotoAperta] = useState(false)
    const [autoreNome, setAutoreNome] = useState('')
    const [autoreAvatarUrl, setAutoreAvatarUrl] = useState('')
    const [stato, setStato] = useState('bozza')
    const [lingua, setLinguaArt] = useState(lp())
    const [cerca] = useSearchParams()
    const [pubblico, setPubblico] = useState(cerca.get('pubblico') === 'secondo' ? 'secondo' : 'principale')
    const [versioni, setVersioni] = useState([])
    const conSecondo = (useAggiunte() || []).includes('secondo_pubblico')
    // Lista degli articoli del pubblico dell'articolo (il secondo pubblico ha la sua)
    const lista = pubblico === 'secondo' ? '/dashboard/admin/marketing/secondo/blog' : '/dashboard/admin/blog'
    // datetime-local vuole «YYYY-MM-DDTHH:mm»: qui è l'ora del cliente (Europe/Zurich), non quella del computer
    const [uscita, setUscita] = useState('')

    // UI state
    const [loading, setLoading] = useState(!isNew)
    const [salvataggio, setSalvataggio] = useState(false)
    const [feedback, setFeedback] = useState(null)
    const [anteprima, setAnteprima] = useState(false)
    const [uploadCopertina, setUploadCopertina] = useState(false)
    const [uploadInline, setUploadInline] = useState(false)

    const contenutoRef = useRef(null)
    const fileCopertinaRef = useRef(null)
    const fileInlineRef = useRef(null)

    // Carica articolo esistente
    useEffect(() => {
        if (isNew) {
            if (profile?.full_name) setAutoreNome(profile.full_name)
            else if (profile?.nome) setAutoreNome(profile.nome)
            if (profile?.avatar_url) setAutoreAvatarUrl(profile.avatar_url)
            return
        }
        ; (async () => {
            const { data, error } = await supabase
                .from('mkt_articoli_blog')
                .select('*')
                .eq('id', id)
                .single()
            if (error) {
                setFeedback({ type: 'error', message: error.message })
                setLoading(false)
                return
            }
            setTitolo(data.titolo || '')
            setSlug(data.slug || '')
            setSlugManuale(true)
            setEstratto(data.estratto || '')
            setContenuto(data.contenuto || '')
            setCopertinaUrl(data.copertina_url || '')
            setCredito({ nome: data.copertina_credito || null, url: data.copertina_credito_url || null })
            setAutoreNome(data.autore_nome || '')
            setAutoreAvatarUrl(data.autore_avatar_url || '')
            setStato(data.stato || 'bozza')
            setLinguaArt(data.lingua || lp())
            setPubblico(data.pubblico || 'principale')
            if (data.programmato_il) {
                setUscita(perCampo(data.programmato_il))
            }
            if (data.gruppo_id) {
                const { data: v } = await supabase.from('mkt_articoli_blog').select('id, lingua, stato')
                    .eq('gruppo_id', data.gruppo_id).neq('id', data.id)
                setVersioni(v || [])
            }
            setLoading(false)
        })()
    }, [id, isNew, profile])

    // Articolo nuovo: le lingue attive arrivano dopo il primo render; se quella scelta non è attiva si usa la principale
    useEffect(() => {
        if (isNew && !lingueAttive.includes(lingua)) setLinguaArt(lingueAttive[0])
    }, [isNew, lingueAttive.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!slugManuale) {
            setSlug(generaSlug(titolo))
        }
    }, [titolo, slugManuale])

    // ─────────────────────────────────────────
    // UPLOAD su Supabase Storage
    // ─────────────────────────────────────────
    async function uploadImmagine(file, prefisso) {
        if (!file) return null
        if (!file.type.startsWith('image/')) {
            setFeedback({ type: 'error', message: 'Il file deve essere un\'immagine.' })
            return null
        }
        if (file.size > 5 * 1024 * 1024) {
            setFeedback({ type: 'error', message: 'L\'immagine non può superare i 5MB.' })
            return null
        }

        // Nome file: timestamp + nome sanitizzato
        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
        const nomeBase = file.name
            .replace(/\.[^.]+$/, '')
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '-')
            .replace(/-+/g, '-')
            .slice(0, 40)
        const path = `${prefisso}/${Date.now()}-${nomeBase}.${ext}`

        const { error: uploadError } = await supabase.storage
            .from('mkt_risorse')
            .upload(path, file, {
                cacheControl: '3600',
                upsert: false,
            })

        if (uploadError) {
            setFeedback({
                type: 'error',
                message: 'Errore upload: ' + uploadError.message,
            })
            return null
        }

        const { data: { publicUrl } } = supabase.storage
            .from('mkt_risorse')
            .getPublicUrl(path)

        return publicUrl
    }

    async function handleUploadCopertina(e) {
        const file = e.target.files?.[0]
        if (!file) return
        setUploadCopertina(true)
        const url = await uploadImmagine(file, 'blog/copertine')
        setUploadCopertina(false)
        if (url) {
            setCopertinaUrl(url)
            setCredito({ nome: null, url: null })
            setFeedback({ type: 'success', message: 'Copertina caricata!' })
        }
        if (fileCopertinaRef.current) fileCopertinaRef.current.value = ''
    }

    async function handleUploadInline(e) {
        const file = e.target.files?.[0]
        if (!file) return
        setUploadInline(true)
        const url = await uploadImmagine(file, 'blog/inline')
        setUploadInline(false)
        if (url) {
            // Inserisci <img> al cursore
            const ta = contenutoRef.current
            if (!ta) return
            const start = ta.selectionStart
            const before = contenuto.substring(0, start)
            const after = contenuto.substring(start)
            const tag = `\n<img src="${url}" alt="" />\n`
            setContenuto(before + tag + after)
            setFeedback({ type: 'success', message: 'Immagine inserita!' })
            setTimeout(() => {
                ta.focus()
                ta.setSelectionRange(start + tag.length, start + tag.length)
            }, 0)
        }
        if (fileInlineRef.current) fileInlineRef.current.value = ''
    }

    // ─────────────────────────────────────────
    // SALVA / ELIMINA
    // ─────────────────────────────────────────
    async function salva(nuovoStato) {
        if (!titolo.trim()) {
            setFeedback({ type: 'error', message: 'Il titolo è obbligatorio.' })
            return
        }
        // Slug vuoto (per esempio titolo in cirillico, arabo o cinese): lo crea il database dall'id dell'articolo

        setSalvataggio(true)
        setFeedback(null)

        // «Pubblica» con una data futura = programmato: esce da solo a quell'ora
        const dataUscita = uscita ? new Date(daCampo(uscita)) : null
        let statoFinale = nuovoStato || stato
        if (statoFinale === 'pubblicato' && dataUscita && dataUscita > new Date() && stato !== 'pubblicato') statoFinale = 'programmato'
        const articolo = {
            titolo: titolo.trim(),
            slug: generaSlug(slug),
            estratto: estratto.trim() || null,
            contenuto: contenuto.trim() || null,
            copertina_url: copertinaUrl.trim() || null,
            copertina_credito: copertinaUrl.trim() ? credito.nome : null,
            copertina_credito_url: copertinaUrl.trim() ? credito.url : null,
            autore_id: profile?.id || null,
            autore_nome: autoreNome.trim() || null,
            autore_avatar_url: autoreAvatarUrl.trim() || null,
            stato: statoFinale,
            lingua,
            pubblico,
            programmato_il: dataUscita ? dataUscita.toISOString() : null,
            pubblicato_il:
                statoFinale === 'pubblicato' ? new Date().toISOString() : null,
        }

        if (!isNew) {
            articolo.id = id
            if (stato === 'pubblicato' && statoFinale === 'pubblicato') {
                delete articolo.pubblicato_il
            }
        }

        const { data, error } = await supabase
            .from('mkt_articoli_blog')
            .upsert(articolo)
            .select()
            .single()

        setSalvataggio(false)

        if (error) {
            setFeedback({ type: 'error', message: error.message })
            return
        }

        setStato(statoFinale)
        setFeedback({
            type: 'success',
            message:
                statoFinale === 'pubblicato'
                    ? 'Articolo pubblicato! Il sito si aggiorna in pochi minuti.'
                    : statoFinale === 'programmato'
                        ? `Programmato: esce il ${dataUscita.toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' })}.`
                        : 'Salvato.',
        })

        if (isNew) {
            navigate(`/dashboard/admin/blog/${data.id}`, { replace: true })
        }
    }

    async function elimina() {
        if (!window.confirm(`Eliminare definitivamente "${titolo}"?`)) return
        const { error } = await supabase
            .from('mkt_articoli_blog')
            .delete()
            .eq('id', id)
        if (error) {
            setFeedback({ type: 'error', message: error.message })
            return
        }
        navigate(lista)
    }

    // Toolbar HTML
    function applyTag(tagOpen, tagClose) {
        const ta = contenutoRef.current
        if (!ta) return
        const start = ta.selectionStart
        const end = ta.selectionEnd
        const before = contenuto.substring(0, start)
        const selected = contenuto.substring(start, end)
        const after = contenuto.substring(end)
        const newValue = before + tagOpen + selected + tagClose + after
        setContenuto(newValue)
        setTimeout(() => {
            ta.focus()
            ta.setSelectionRange(
                start + tagOpen.length,
                start + tagOpen.length + selected.length
            )
        }, 0)
    }

    function inserisciLista() {
        applyTag('<ul>\n  <li>', '</li>\n</ul>')
    }

    function inserisciLink() {
        const url = window.prompt('Inserisci URL:', 'https://')
        if (!url) return
        applyTag(`<a href="${url}" target="_blank" rel="noopener">`, '</a>')
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center gap-3 p-12 text-gray-500">
                <Loader2 className="animate-spin" size={18} />
                <span className="text-sm">Caricamento articolo…</span>
            </div>
        )
    }

    return (
        <div className="p-6 md:p-8">
            {/* Top bar */}
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                    <Link
                        to={lista}
                        className="btn-ghost"
                        title="Torna alla lista"
                    >
                        <ArrowLeft size={16} />
                    </Link>
                    <div>
                        <h1>{isNew ? 'Nuovo articolo' : 'Modifica articolo'}</h1>
                        {!isNew && (
                            <p className="mt-1 text-xs text-gray-500">
                                <span className={STATI_MKT[stato]?.badge || 'badge-gray'}>{STATI_MKT[stato]?.label || stato}</span>
                                {versioni.length > 0 && (
                                    <span className="ml-2">Altre lingue:{' '}
                                        {versioni.map(v => (
                                            <Link key={v.id} to={`/dashboard/admin/blog/${v.id}`} className="ml-1 underline" style={{ color: '#834520' }}>{LINGUE_CONTENUTI[v.lingua]}</Link>
                                        ))}
                                    </span>
                                )}
                            </p>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {!isNew && stato === 'pubblicato' && slug && (
                        <a
                            href={`https://www.nocanty.com${lingua === lp() ? '' : '/' + lingua}/blog/${slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-secondary"
                        >
                            <Eye size={15} className="mr-1.5" />
                            Vedi pubblico
                        </a>
                    )}
                    <button
                        onClick={() => setAnteprima((v) => !v)}
                        className="btn-secondary"
                        type="button"
                    >
                        <Eye size={15} className="mr-1.5" />
                        {anteprima ? 'Modifica' : 'Anteprima'}
                    </button>
                    <button
                        onClick={() => salva(['pubblicato', 'programmato'].includes(stato) ? stato : stato === 'da_approvare' ? 'da_approvare' : 'bozza')}
                        disabled={salvataggio}
                        className="btn-secondary"
                        type="button"
                    >
                        {salvataggio ? (
                            <Loader2 size={15} className="mr-1.5 animate-spin" />
                        ) : (
                            <Save size={15} className="mr-1.5" />
                        )}
                        Salva
                    </button>
                    <button
                        onClick={() => salva('pubblicato')}
                        disabled={salvataggio}
                        className="btn-primary"
                        type="button"
                    >
                        {salvataggio ? (
                            <Loader2 size={15} className="mr-1.5 animate-spin" />
                        ) : (
                            <Send size={15} className="mr-1.5" />
                        )}
                        {uscita && new Date(daCampo(uscita)) > new Date() && stato !== 'pubblicato' ? 'Approva e programma' : 'Pubblica ora'}
                    </button>
                    {!isNew && (
                        <button
                            onClick={elimina}
                            className="btn-danger"
                            type="button"
                            title="Elimina articolo"
                        >
                            <Trash2 size={15} />
                        </button>
                    )}
                </div>
            </div>

            {/* Feedback */}
            {feedback && (
                <div
                    className={`mb-6 flex items-start gap-3 rounded-md p-4 text-sm ${feedback.type === 'success'
                            ? 'bg-green-50 text-green-800 ring-1 ring-green-200'
                            : 'bg-red-50 text-red-800 ring-1 ring-red-200'
                        }`}
                >
                    {feedback.type === 'success' ? (
                        <CheckCircle2 size={18} className="flex-shrink-0" />
                    ) : (
                        <AlertCircle size={18} className="flex-shrink-0" />
                    )}
                    <span className="flex-1">{feedback.message}</span>
                    <button
                        onClick={() => setFeedback(null)}
                        className="opacity-60 hover:opacity-100"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* Layout 2 colonne */}
            <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
                {/* Colonna principale */}
                <div className="space-y-5">
                    {anteprima ? (
                        <Anteprima
                            titolo={titolo}
                            estratto={estratto}
                            contenuto={contenuto}
                            copertinaUrl={copertinaUrl}
                            autoreNome={autoreNome}
                            autoreAvatarUrl={autoreAvatarUrl}
                        />
                    ) : (
                        <>
                            {/* Titolo */}
                            <div>
                                <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">
                                    Titolo
                                </label>
                                <input
                                    type="text"
                                    value={titolo}
                                    onChange={(e) => setTitolo(e.target.value)}
                                    placeholder="Es. Come capire se la tua idea ha un mercato"
                                    className="input mt-2 text-lg"
                                />
                            </div>

                            {/* Estratto */}
                            <div>
                                <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">
                                    Estratto
                                    <span className="ml-1 font-normal normal-case text-gray-400">
                                        (anteprima nella lista blog, max 250 caratteri)
                                    </span>
                                </label>
                                <textarea
                                    value={estratto}
                                    onChange={(e) => setEstratto(e.target.value)}
                                    maxLength={250}
                                    rows={3}
                                    placeholder="Una frase che invogli alla lettura."
                                    className="input mt-2 resize-none"
                                />
                                <div className="mt-1 text-right text-xs text-gray-400">
                                    {estratto.length} / 250
                                </div>
                            </div>

                            {/* Contenuto */}
                            <div>
                                <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">
                                    Contenuto (HTML)
                                </label>

                                {/* Toolbar */}
                                <div
                                    className="mt-2 flex flex-wrap items-center gap-1 rounded-t-md border border-b-0 bg-gray-50 p-2"
                                    style={{ borderColor: '#8345204d' }}
                                >
                                    <ToolbarBtn
                                        title="Titolo H2"
                                        onClick={() => applyTag('<h2>', '</h2>')}
                                    >
                                        <Heading2 size={14} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        title="Titolo H3"
                                        onClick={() => applyTag('<h3>', '</h3>')}
                                    >
                                        <Heading3 size={14} />
                                    </ToolbarBtn>
                                    <Sep />
                                    <ToolbarBtn
                                        title="Grassetto"
                                        onClick={() => applyTag('<strong>', '</strong>')}
                                    >
                                        <Bold size={14} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        title="Corsivo"
                                        onClick={() => applyTag('<em>', '</em>')}
                                    >
                                        <Italic size={14} />
                                    </ToolbarBtn>
                                    <Sep />
                                    <ToolbarBtn title="Lista" onClick={inserisciLista}>
                                        <List size={14} />
                                    </ToolbarBtn>
                                    <ToolbarBtn
                                        title="Citazione"
                                        onClick={() => applyTag('<blockquote>', '</blockquote>')}
                                    >
                                        <Quote size={14} />
                                    </ToolbarBtn>
                                    <ToolbarBtn title="Link" onClick={inserisciLink}>
                                        <Link2 size={14} />
                                    </ToolbarBtn>
                                    <Sep />
                                    <ToolbarBtn
                                        title="Carica immagine"
                                        onClick={() => fileInlineRef.current?.click()}
                                        disabled={uploadInline}
                                    >
                                        {uploadInline ? (
                                            <Loader2 size={14} className="animate-spin" />
                                        ) : (
                                            <ImageIcon size={14} />
                                        )}
                                    </ToolbarBtn>
                                    <input
                                        ref={fileInlineRef}
                                        type="file"
                                        accept="image/*"
                                        onChange={handleUploadInline}
                                        className="hidden"
                                    />
                                    <Sep />
                                    <ToolbarBtn
                                        title="Paragrafo"
                                        onClick={() => applyTag('<p>', '</p>')}
                                    >
                                        P
                                    </ToolbarBtn>
                                </div>

                                <textarea
                                    ref={contenutoRef}
                                    value={contenuto}
                                    onChange={(e) => setContenuto(e.target.value)}
                                    rows={20}
                                    placeholder={`Scrivi qui il contenuto in HTML.\n\nEsempio:\n<p>Primo paragrafo...</p>\n<h2>Un sottotitolo</h2>\n<p>Testo...</p>`}
                                    className="input rounded-t-none font-mono text-sm leading-relaxed"
                                    style={{ minHeight: 480 }}
                                />
                                <p className="mt-2 text-xs text-gray-500">
                                    Tag supportati: <code>p</code>, <code>h2</code>,{' '}
                                    <code>h3</code>, <code>strong</code>, <code>em</code>,{' '}
                                    <code>ul/ol/li</code>, <code>blockquote</code>, <code>a</code>
                                    , <code>img</code>.
                                </p>
                            </div>
                        </>
                    )}
                </div>

                {/* Sidebar destra */}
                <aside className="space-y-5">
                    {/* Lingua e uscita */}
                    <div className="card p-5 space-y-3">
                        <div>
                            <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">Lingua</label>
                            <select className="input mt-2 text-sm" value={lingua} onChange={e => setLinguaArt(e.target.value)}>
                                {lingueAttive.map(k => <option key={k} value={k}>{LINGUE_CONTENUTI[k]}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">Data e ora di uscita</label>
                            <p className="mt-1 text-xs text-gray-500">Vuoto = esce quando premi «Pubblica ora».</p>
                            <input type="datetime-local" className="input mt-2 text-sm" value={uscita} onChange={e => setUscita(e.target.value)} />
                            {fusoDiverso && <p className="mt-1 text-[11px] text-gray-400">{etichettaFuso}</p>}
                        </div>
                    </div>
                    {/* Slug */}
                    <div className="card p-5">
                        <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">
                            URL (slug)
                        </label>
                        <p className="mt-1 text-xs text-gray-500">
                            Generato dal titolo. Modificabile.
                        </p>
                        <input
                            type="text"
                            value={slug}
                            onChange={(e) => {
                                setSlug(e.target.value)
                                setSlugManuale(true)
                            }}
                            placeholder="titolo-dell-articolo"
                            className="input mt-3 font-mono text-sm"
                        />
                        {slug && (
                            <p className="mt-2 break-all text-xs text-gray-500">
                                /blog/<span className="font-mono">{slug}</span>
                            </p>
                        )}
                    </div>

                    {/* Copertina con upload */}
                    <div className="card p-5">
                        <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">
                            Copertina
                        </label>

                        {/* Anteprima */}
                        {copertinaUrl && (
                            <div className="relative mt-3 overflow-hidden rounded-md ring-1 ring-gray-200">
                                <img
                                    src={copertinaUrl}
                                    alt="anteprima copertina"
                                    className="h-32 w-full object-cover"
                                    onError={(e) => {
                                        e.target.style.display = 'none'
                                    }}
                                />
                                <button
                                    onClick={() => { setCopertinaUrl(''); setCredito({ nome: null, url: null }) }}
                                    className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80"
                                    title="Rimuovi copertina"
                                    type="button"
                                >
                                    <X size={14} />
                                </button>
                            </div>
                        )}

                        {credito.nome && <p className="mt-1.5 text-[11px] text-gray-500">Foto di {credito.nome} su Unsplash</p>}

                        <button type="button" onClick={() => setFotoAperta(true)} className="btn-primary mt-3 w-full justify-center">
                            <ImageIcon size={14} className="mr-1.5" />Scegli foto da Unsplash
                        </button>
                        {fotoAperta && (
                            <ScegliFotoUnsplash articoloId={isNew ? null : id} suggerimento=""
                                onScelta={f => { setCopertinaUrl(f.url); setCredito({ nome: f.credito, url: f.credito_url }) }}
                                onChiudi={() => setFotoAperta(false)} />
                        )}

                        {/* Upload */}
                        <button
                            onClick={() => fileCopertinaRef.current?.click()}
                            disabled={uploadCopertina}
                            className="btn-secondary mt-3 w-full justify-center"
                            type="button"
                        >
                            {uploadCopertina ? (
                                <>
                                    <Loader2 size={14} className="mr-1.5 animate-spin" />
                                    Caricamento…
                                </>
                            ) : (
                                <>
                                    <Upload size={14} className="mr-1.5" />
                                    {copertinaUrl ? 'Sostituisci' : 'Carica immagine'}
                                </>
                            )}
                        </button>
                        <input
                            ref={fileCopertinaRef}
                            type="file"
                            accept="image/*"
                            onChange={handleUploadCopertina}
                            className="hidden"
                        />

                        {/* URL manuale */}
                        <details className="mt-3">
                            <summary className="cursor-pointer text-xs text-gray-500 hover:text-gray-700">
                                …oppure incolla un URL
                            </summary>
                            <input
                                type="url"
                                value={copertinaUrl}
                                onChange={(e) => { setCopertinaUrl(e.target.value); setCredito({ nome: null, url: null }) }}
                                placeholder="https://…"
                                className="input mt-2 text-sm"
                            />
                        </details>

                        <p className="mt-3 text-xs text-gray-500">
                            Max 5MB. Formati: JPG, PNG, WebP, GIF.
                        </p>
                    </div>

                    {/* Pubblico (solo con l'aggiunta «secondo pubblico») */}
                    {(conSecondo || pubblico === 'secondo') && <div className="card p-5">
                        <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">Per chi è</label>
                        <select value={pubblico} onChange={e => setPubblico(e.target.value)} className="input mt-2 text-sm">
                            <option value="principale">Imprenditori</option>
                            <option value="secondo">Academy</option>
                        </select>
                    </div>}

                    {/* Autore */}
                    <div className="card p-5">
                        <label className="block text-xs font-medium uppercase tracking-wider text-gray-600">
                            Autore
                        </label>
                        <input
                            type="text"
                            value={autoreNome}
                            onChange={(e) => setAutoreNome(e.target.value)}
                            placeholder="Nome visibile"
                            className="input mt-2 text-sm"
                        />
                        <input
                            type="url"
                            value={autoreAvatarUrl}
                            onChange={(e) => setAutoreAvatarUrl(e.target.value)}
                            placeholder="URL foto autore (opzionale)"
                            className="input mt-2 text-sm"
                        />
                        {autoreAvatarUrl && (
                            <div className="mt-3 flex items-center gap-2">
                                <img
                                    src={autoreAvatarUrl}
                                    alt={autoreNome}
                                    className="h-10 w-10 rounded-full object-cover ring-1 ring-gray-200"
                                    onError={(e) => {
                                        e.target.style.display = 'none'
                                    }}
                                />
                                <span className="text-sm text-gray-700">{autoreNome}</span>
                            </div>
                        )}
                    </div>
                </aside>
            </div>
        </div>
    )
}

// ──────────────────────────────────────
function Anteprima({
    titolo,
    estratto,
    contenuto,
    copertinaUrl,
    autoreNome,
    autoreAvatarUrl,
}) {
    return (
        <div className="card p-8">
            <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
                Anteprima
            </p>
            <h1 className="mt-4 text-3xl font-light leading-tight md:text-4xl">
                {titolo || <span className="text-gray-300">Senza titolo</span>}
            </h1>
            {estratto && (
                <p
                    className="mt-4 text-lg italic text-gray-600"
                    style={{ fontFamily: 'Georgia, serif' }}
                >
                    {estratto}
                </p>
            )}
            {autoreNome && (
                <div className="mt-5 flex items-center gap-2">
                    {autoreAvatarUrl && (
                        <img
                            src={autoreAvatarUrl}
                            alt={autoreNome}
                            className="h-8 w-8 rounded-full object-cover"
                        />
                    )}
                    <span className="text-sm text-gray-600">{autoreNome}</span>
                </div>
            )}
            {copertinaUrl && (
                <img
                    src={copertinaUrl}
                    alt=""
                    className="mt-6 w-full rounded-2xl object-cover"
                    style={{ maxHeight: 400 }}
                />
            )}
            <div
                className="blog-content mt-8"
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(contenuto || '', { ADD_ATTR: ['target'] }) }}
            />
            {!contenuto && (
                <p className="mt-8 text-sm text-gray-300">Nessun contenuto.</p>
            )}
        </div>
    )
}

function ToolbarBtn({ children, onClick, title, disabled }) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={title}
            disabled={disabled}
            className="grid h-7 w-7 place-items-center rounded text-gray-700 transition-colors hover:bg-white hover:text-gray-900 disabled:opacity-50"
        >
            {children}
        </button>
    )
}

function Sep() {
    return <span className="mx-1 h-4 w-px bg-gray-300" />
}

function generaSlug(titolo) {
    return (titolo || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
}