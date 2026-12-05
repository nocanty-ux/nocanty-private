import { usePubblico } from '@/components/admin/SchedeMarketing'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
    Plus,
    Edit3,
    Trash2,
    ExternalLink,
    Loader2,
    Search,
    Calendar,
} from 'lucide-react'
import { STATI_MKT, LINGUE_CONTENUTI } from '@/lib/marketing'
import { supabase } from '@/lib/supabase' // ⚠️ ADATTARE: se nel tuo progetto il client supabase è in un path diverso, modifica questa riga
import { lp } from '@/lib/lingue'

// Indirizzo pubblico di un articolo sul sito (come nelle email e nei post: lingua principale senza prefisso)
const SITO = 'https://www.nocanty.com'
const linkPubblico = a => `${SITO}${(a.lingua || lp()) === lp() ? '' : '/' + a.lingua}/blog/${a.slug}`

/**
 * AdminBlog — lista articoli per area admin.
 * Path: src/pages/dashboard/admin/AdminBlog.jsx
 * Rotta: /dashboard/admin/blog
 *
 * Usa le classi CSS esistenti del backend (.card, .btn-primary, .badge-*, .input)
 * per coerenza visiva con le altre pagine admin.
 */
export default function AdminBlog() {
    const pubblico = usePubblico()
    const [articoli, setArticoli] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const [filtroStato, setFiltroStato] = useState('tutti')
    const [ricerca, setRicerca] = useState('')

    async function caricaArticoli() {
        setLoading(true)
        setError(null)
        const { data, error } = await supabase
            .from('mkt_articoli_blog')
            .select('*')
            .eq('pubblico', pubblico) // filtro nel database: Supabase restituisce al massimo 1000 righe
            .order('updated_at', { ascending: false })
        if (error) setError(error.message)
        else setArticoli(data || [])
        setLoading(false)
    }

    useEffect(() => {
        caricaArticoli()
    }, [pubblico]) // eslint-disable-line react-hooks/exhaustive-deps

    async function eliminaArticolo(id, titolo) {
        if (!window.confirm(`Eliminare definitivamente "${titolo}"?`)) return
        const { error } = await supabase.from('mkt_articoli_blog').delete().eq('id', id)
        if (error) {
            alert('Errore eliminazione: ' + error.message)
            return
        }
        caricaArticoli()
    }

    // Filtri
    const articoliFiltrati = articoli.filter((a) => {
        const matchStato = filtroStato === 'tutti' || a.stato === filtroStato
        const matchRicerca =
            !ricerca ||
            a.titolo?.toLowerCase().includes(ricerca.toLowerCase()) ||
            a.estratto?.toLowerCase().includes(ricerca.toLowerCase())
        return matchStato && matchRicerca
    })

    return (
        <div className="space-y-6 p-6 md:p-8">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1>Blog</h1>
                    <p className="mt-1 text-sm text-gray-600">
                        Gestisci gli articoli del blog pubblico.
                    </p>
                </div>
                <Link to={`/dashboard/admin/blog/nuovo${pubblico === 'secondo' ? '?pubblico=secondo' : ''}`} className="btn-primary">
                    <Plus size={16} className="mr-1.5" />
                    Nuovo articolo
                </Link>
            </div>

            {/* Filtri */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                    <Search
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                        type="text"
                        placeholder="Cerca per titolo o estratto…"
                        value={ricerca}
                        onChange={(e) => setRicerca(e.target.value)}
                        className="input pl-9"
                    />
                </div>
                <div className="flex gap-2">
                    {[
                        { v: 'tutti', label: 'Tutti' },
                        { v: 'da_approvare', label: 'Da approvare' },
                        { v: 'programmato', label: 'Programmati' },
                        { v: 'pubblicato', label: 'Pubblicati' },
                        { v: 'bozza', label: 'Bozze' },
                    ].map((f) => (
                        <button
                            key={f.v}
                            onClick={() => setFiltroStato(f.v)}
                            className={
                                filtroStato === f.v ? 'btn-primary' : 'btn-secondary'
                            }
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Stati */}
            {loading && (
                <div className="card flex items-center justify-center gap-3 p-12 text-gray-500">
                    <Loader2 className="animate-spin" size={18} />
                    <span className="text-sm">Caricamento articoli…</span>
                </div>
            )}

            {error && (
                <div className="card border-red-200 bg-red-50 p-6">
                    <p className="text-sm font-medium text-red-800">Errore</p>
                    <p className="mt-1 text-sm text-red-700">{error}</p>
                </div>
            )}

            {!loading && !error && articoliFiltrati.length === 0 && (
                <div className="card flex flex-col items-center gap-3 p-12 text-center">
                    <p className="text-base font-medium text-gray-900">
                        {articoli.length === 0
                            ? 'Nessun articolo, ancora.'
                            : 'Nessun articolo trovato con questi filtri.'}
                    </p>
                    {articoli.length === 0 && (
                        <Link to={`/dashboard/admin/blog/nuovo${pubblico === 'secondo' ? '?pubblico=secondo' : ''}`} className="btn-primary mt-2">
                            <Plus size={16} className="mr-1.5" />
                            Crea il primo articolo
                        </Link>
                    )}
                </div>
            )}

            {/* Tabella */}
            {!loading && !error && articoliFiltrati.length > 0 && (
                <div className="card overflow-hidden p-0">
                    <table className="w-full">
                        <thead className="border-b border-gray-200 bg-gray-50/50">
                            <tr className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                                <th className="px-5 py-3">Titolo</th>
                                <th className="px-5 py-3">Stato</th>
                                <th className="px-5 py-3">Aggiornato</th>
                                <th className="px-5 py-3 text-right">Azioni</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {articoliFiltrati.map((a) => (
                                <tr
                                    key={a.id}
                                    className="transition-colors hover:bg-gray-50/40"
                                >
                                    <td className="px-5 py-4">
                                        <div className="font-medium text-gray-900"><span className="mr-1.5 text-xs text-gray-400">{LINGUE_CONTENUTI[a.lingua || lp()]}</span>{a.titolo}</div>
                                        {a.estratto && (
                                            <div className="mt-1 line-clamp-1 text-xs text-gray-500">
                                                {a.estratto}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-5 py-4">
                                        <span className={STATI_MKT[a.stato]?.badge || 'badge-gray'}>{STATI_MKT[a.stato]?.label || a.stato}</span>
                                        {a.stato === 'programmato' && a.programmato_il && (
                                            <div className="mt-1 text-[11px] text-gray-500">esce {formattaData(a.programmato_il)}</div>
                                        )}
                                    </td>
                                    <td className="px-5 py-4 text-xs text-gray-500">
                                        <Calendar
                                            size={12}
                                            className="mr-1 inline-block align-text-bottom"
                                        />
                                        {formattaData(a.updated_at)}
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="flex items-center justify-end gap-1">
                                            {a.stato === 'pubblicato' && a.slug && (
                                                <a
                                                    href={linkPubblico(a)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="btn-ghost"
                                                    title="Vedi pubblico"
                                                >
                                                    <ExternalLink size={15} />
                                                </a>
                                            )}
                                            <Link
                                                to={`/dashboard/admin/blog/${a.id}`}
                                                className="btn-ghost"
                                                title="Modifica"
                                            >
                                                <Edit3 size={15} />
                                            </Link>
                                            <button
                                                onClick={() => eliminaArticolo(a.id, a.titolo)}
                                                className="btn-ghost text-red-600 hover:bg-red-50"
                                                title="Elimina"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    )
}

function formattaData(dataString) {
    if (!dataString) return '—'
    return new Date(dataString).toLocaleDateString('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    })
}