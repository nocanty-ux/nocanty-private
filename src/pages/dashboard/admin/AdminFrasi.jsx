import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { PageHeader, SearchInput, EmptyState } from '@/components/shared'
import { Pencil, Check, X, Eye, EyeOff } from 'lucide-react'
import { toast } from 'sonner'
import { useLingueAttive, etichettaLunga, etichettaBreve } from '@/lib/lingue'

async function fetchFrasi() {
    const { data, error } = await supabase
        .from('mkt_frasi')
        .select('*')
        .order('giorno_anno', { ascending: true })
    if (error) throw error
    return data || []
}

export default function AdminFrasi() {
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const [filterCategoria, setFilterCategoria] = useState('Tutte')
    const [editingId, setEditingId] = useState(null)
    const [editForm, setEditForm] = useState({ testo: '', categoria: '', traduzioni: {} })
    const altreLingue = useLingueAttive().slice(1)

    const { data: frasi = [], isLoading } = useQuery({
        queryKey: ['admin-frasi'],
        queryFn: fetchFrasi,
    })

    const filtrate = frasi.filter(f => {
        if (filterCategoria !== 'Tutte' && f.categoria !== filterCategoria) return false
        if (search) {
            const q = search.toLowerCase()
            return f.testo.toLowerCase().includes(q) || f.categoria?.toLowerCase().includes(q)
        }
        return true
    })

    // Le categorie sono quelle delle frasi caricate all'installazione (nessun elenco fisso)
    const categorieUniche = [...new Set(frasi.map(f => f.categoria).filter(Boolean))]
    const CATEGORIE = ['Tutte', ...categorieUniche]

    const salvaFrase = useMutation({
        mutationFn: async (id) => {
            const { error } = await supabase
                .from('mkt_frasi')
                .update({ testo: editForm.testo.trim(), categoria: editForm.categoria.trim(), traduzioni: Object.fromEntries(Object.entries(editForm.traduzioni || {}).map(([l, t]) => [l, String(t || '').trim()]).filter(([, t]) => t)) })
                .eq('id', id)
            if (error) throw error
        },
        onSuccess: () => {
            toast.success('Frase aggiornata!')
            setEditingId(null)
            ['admin-frasi', 'mkt-frasi-da-approvare', 'admin-contatori'].forEach(k => queryClient.invalidateQueries({ queryKey: [k] }))
        },
        onError: () => toast.error('Errore nel salvataggio'),
    })

    const toggleAttiva = useMutation({
        mutationFn: async ({ id, attiva }) => {
            const { error } = await supabase
                .from('mkt_frasi')
                .update({ attiva })
                .eq('id', id)
            if (error) throw error
        },
        onSuccess: () => ['admin-frasi', 'mkt-frasi-da-approvare', 'admin-contatori'].forEach(k => queryClient.invalidateQueries({ queryKey: [k] })),
        onError: () => toast.error('Errore'),
    })

    // Frase di oggi
    const oggi = new Date()
    const giornoAnno = Math.ceil((oggi - new Date(oggi.getFullYear(), 0, 0)) / 86400000)
    const fraseOggi = frasi.find(f => f.giorno_anno === giornoAnno)

    return (
        <div className="space-y-6">
            <PageHeader
                title="Frasi del giorno"
                subtitle={`Le scrive l'IA di SteadyPost per tutto l'anno che viene, in tutte le lingue attive; il sito mostra solo quelle approvate (si approvano a blocchi di 25 in Da approvare). Qui le correggi o le spegni: dopo un anno l'IA riscrive quelle già uscite, mentre quelle che hai corretto o spento restano. ${frasi.length} frasi · ${frasi.filter(f => f.attiva).length} attive`}
            />

            {/* Frase di oggi */}
            {fraseOggi && (
                <div className="card p-5" style={{ backgroundColor: '#8345200d', borderColor: '#8345204d' }}>
                    <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: '#834520' }}>
                        💬 Frase di oggi — Giorno {giornoAnno}
                    </p>
                    <p className="text-base font-medium text-gray-800 italic">"{fraseOggi.testo}"</p>
                    <p className="text-xs text-gray-400 mt-2">{fraseOggi.categoria}</p>
                </div>
            )}

            {/* Filtri */}
            <div className="card p-4 flex flex-wrap items-center gap-3">
                <SearchInput value={search} onChange={setSearch} placeholder="Cerca frase..." />
                <select className="input w-auto text-sm" value={filterCategoria}
                    onChange={e => setFilterCategoria(e.target.value)}>
                    {CATEGORIE.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                {(search || filterCategoria !== 'Tutte') && (
                    <button onClick={() => { setSearch(''); setFilterCategoria('Tutte') }} className="btn-ghost text-sm">Resetta</button>
                )}
                <span className="ml-auto text-sm text-gray-500">{filtrate.length} frasi</span>
            </div>

            {/* Lista */}
            {isLoading ? (
                <div className="card p-8 text-center text-gray-400">Caricamento...</div>
            ) : filtrate.length === 0 ? (
                <div className="card"><EmptyState title="Nessuna frase trovata" description={frasi.length ? undefined : "L'IA comincia a scrivere le frasi dell'anno che viene entro un giorno dall'installazione."} /></div>
            ) : (
                <div className="space-y-2">
                    {filtrate.map(f => (
                        <div key={f.id} className={`card p-4 ${!f.attiva ? 'opacity-50' : ''}`}>
                            {editingId === f.id ? (
                                <div className="space-y-3">
                                    <textarea rows={2} className="input text-sm resize-none w-full"
                                        value={editForm.testo}
                                        onChange={e => setEditForm(v => ({ ...v, testo: e.target.value }))} />
                                    {altreLingue.map(k => [k, etichettaLunga(k)]).map(([k, l]) => (
                                        <textarea key={k} rows={2} className="input text-sm resize-none w-full" placeholder={l}
                                            value={editForm.traduzioni?.[k] || ''} onChange={e => setEditForm(v => ({ ...v, traduzioni: { ...v.traduzioni, [k]: e.target.value } }))} />
                                    ))}
                                    <div className="flex items-center gap-3">
                                        <select className="input text-sm w-auto" value={editForm.categoria}
                                            onChange={e => setEditForm(v => ({ ...v, categoria: e.target.value }))}>
                                            {!editForm.categoria && <option value="">—</option>}
                                            {categorieUniche.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                        <div className="flex gap-2 ml-auto">
                                            <button onClick={() => setEditingId(null)} className="btn-secondary text-sm py-1.5 px-3 flex items-center gap-1">
                                                <X className="w-3 h-3" /> Annulla
                                            </button>
                                            <button onClick={() => salvaFrase.mutate(f.id)}
                                                disabled={salvaFrase.isPending}
                                                className="btn-primary text-sm py-1.5 px-3 flex items-center gap-1">
                                                <Check className="w-3 h-3" /> Salva
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex items-start justify-between gap-4">
                                    <div className="flex items-start gap-3 flex-1">
                                        <span className="text-xs font-bold text-gray-400 shrink-0 w-8 mt-0.5">
                                            {f.giorno_anno}
                                        </span>
                                        <div className="flex-1">
                                            <p className="text-sm text-gray-800">{f.testo}{!f.approvata && f.attiva && <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-700">da approvare</span>}</p>
                                            {Object.keys(f.traduzioni || {}).length > 0 && <p className="mt-0.5 text-xs text-gray-400">{Object.keys(f.traduzioni).map(etichettaBreve).join(' ')} tradotta</p>}
                                            <span className="inline-block mt-1 text-xs px-2 py-0.5 rounded-full"
                                                style={{ backgroundColor: '#8345201a', color: '#834520' }}>
                                                {f.categoria}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        <button onClick={() => toggleAttiva.mutate({ id: f.id, attiva: !f.attiva })}
                                            className="btn-ghost p-1.5" title={f.attiva ? 'Disattiva' : 'Attiva'}>
                                            {f.attiva ? <Eye className="w-4 h-4 text-gray-500" /> : <EyeOff className="w-4 h-4 text-gray-400" />}
                                        </button>
                                        <button onClick={() => { setEditingId(f.id); setEditForm({ testo: f.testo, categoria: f.categoria || '', traduzioni: f.traduzioni || {} }) }}
                                            className="btn-ghost p-1.5">
                                            <Pencil className="w-4 h-4" style={{ color: '#826fdc' }} />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}