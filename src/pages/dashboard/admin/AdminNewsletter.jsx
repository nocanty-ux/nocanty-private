import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Mail, UserCheck, AtSign, Download, FileDown } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader, SearchInput } from '@/components/shared'
import { formatDate } from '@/lib/utils'

const LINGUA = { it: '🇮🇹', en: '🇬🇧', fr: '🇫🇷', ru: '🇷🇺' }
const GUIDE = { documenti: 'Documenti', errori: '7 errori', 'domande-avvocato': 'Domande avvocato', budget: 'Budget', figli: 'Figli', sicurezza: 'Sicurezza', glossario: 'Glossario' }

// Iscritte alla newsletter (con account + solo email) e contatti arrivati dalle guide gratuite
async function fetchTutto() {
  const [{ data: profili }, { data: contatti }, { data: richieste }] = await Promise.all([
    supabase.from('profiles').select('id, nome, cognome, email, role, lingua, newsletter, newsletter_consenso_il, created_at').eq('newsletter', true).in('role', ['cliente', 'utente', 'professionista']),
    supabase.from('contatti_email').select('id, nome, email, lingua, newsletter, newsletter_consenso_il, fonte, created_at'),
    supabase.from('richieste_guide').select('contatto_id, guida'),
  ])
  const conAccount = new Set((profili || []).map(p => (p.email || '').toLowerCase()))
  const guideDi = {}
  for (const r of richieste || []) (guideDi[r.contatto_id] ||= new Set()).add(r.guida)
  return [
    ...(profili || []).map(p => ({ chiave: 'p' + p.id, nome: [p.nome, p.cognome].filter(Boolean).join(' '), email: p.email, tipo: p.role === 'professionista' ? 'Professionista' : 'Cliente con account',
      account: true, newsletter: true, lingua: p.lingua, dal: p.newsletter_consenso_il || p.created_at, guide: [] })),
    ...(contatti || []).filter(c => !conAccount.has(c.email)).map(c => ({ chiave: 'c' + c.id, nome: c.nome || '', email: c.email, tipo: 'Solo email', account: false,
      newsletter: c.newsletter, lingua: c.lingua, dal: c.newsletter_consenso_il || c.created_at, guide: [...(guideDi[c.id] || [])], fonte: c.fonte })),
  ].sort((a, b) => new Date(b.dal) - new Date(a.dal))
}

function csv(righe) {
  const testa = ['Nome', 'Email', 'Tipo', 'Newsletter', 'Lingua', 'Dal', 'Guide richieste']
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`
  const testo = [testa, ...righe.map(r => [r.nome, r.email, r.tipo, r.newsletter ? 'sì' : 'no', r.lingua, r.dal?.slice(0, 10), r.guide.map(g => GUIDE[g] || g).join(', ')])].map(r => r.map(q).join(';')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + testo], { type: 'text/csv;charset=utf-8' }))
  a.download = `iscritti-newsletter-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
}

/** Persone → Iscritti alla newsletter: chi riceve la newsletter (con account o solo email) e chi ha chiesto solo una guida. */
export default function AdminNewsletter() {
  const { data = [], isLoading } = useQuery({ queryKey: ['admin-newsletter'], queryFn: fetchTutto })
  const [filtro, setFiltro] = useState('newsletter')
  const [cerca, setCerca] = useState('')
  const iscritte = data.filter(r => r.newsletter)
  const schede = [
    ['newsletter', 'Ricevono la newsletter', iscritte.length],
    ['account', 'Con account', iscritte.filter(r => r.account).length],
    ['email', 'Solo email', iscritte.filter(r => !r.account).length],
    ['guide', 'Solo guide (senza newsletter)', data.filter(r => !r.newsletter).length],
  ]
  const righe = useMemo(() => {
    let r = filtro === 'guide' ? data.filter(x => !x.newsletter) : iscritte
    if (filtro === 'account') r = r.filter(x => x.account)
    if (filtro === 'email') r = r.filter(x => !x.account)
    const c = cerca.trim().toLowerCase()
    return c ? r.filter(x => `${x.nome} ${x.email}`.toLowerCase().includes(c)) : r
  }, [data, filtro, cerca]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-6">
      <PageHeader title="Iscritti alla newsletter" subtitle="Chi riceve la newsletter, con un account o solo con l'email lasciata per una guida gratuita."
        action={<button onClick={() => csv(righe)} className="btn-secondary inline-flex items-center gap-2"><FileDown className="w-4 h-4" />Esporta CSV</button>} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4"><p className="text-xs text-gray-500 inline-flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" />Ricevono la newsletter</p><p className="mt-1 text-2xl font-semibold text-gray-900">{iscritte.length}</p></div>
        <div className="card p-4"><p className="text-xs text-gray-500 inline-flex items-center gap-1.5"><UserCheck className="w-3.5 h-3.5" />Con account</p><p className="mt-1 text-2xl font-semibold text-gray-900">{iscritte.filter(r => r.account).length}</p></div>
        <div className="card p-4"><p className="text-xs text-gray-500 inline-flex items-center gap-1.5"><AtSign className="w-3.5 h-3.5" />Solo email (dalle guide)</p><p className="mt-1 text-2xl font-semibold text-gray-900">{iscritte.filter(r => !r.account).length}</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {schede.map(([id, label, n]) => (
            <button key={id} onClick={() => setFiltro(id)} className={`rounded-full px-3.5 py-1.5 text-sm ${filtro === id ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'}`}>{label} <span className="opacity-70">{n}</span></button>
          ))}
        </div>
        <div className="w-full sm:w-72"><SearchInput value={cerca} onChange={setCerca} placeholder="Cerca nome o email" /></div>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-gray-100 text-left text-xs text-gray-500"><th className="px-4 py-3 font-medium">Persona</th><th className="px-4 py-3 font-medium">Tipo</th><th className="px-4 py-3 font-medium">Lingua</th><th className="px-4 py-3 font-medium">Dal</th><th className="px-4 py-3 font-medium">Guide richieste</th></tr></thead>
          <tbody>
            {isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">Caricamento…</td></tr>}
            {!isLoading && righe.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">Nessuno, per ora.</td></tr>}
            {righe.map(r => (
              <tr key={r.chiave} className="border-b border-gray-50">
                <td className="px-4 py-3"><p className="font-medium text-gray-900">{r.nome || '—'}</p><p className="text-gray-500">{r.email}</p></td>
                <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${r.account ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{r.tipo}</span></td>
                <td className="px-4 py-3">{LINGUA[r.lingua] || r.lingua || '—'}</td>
                <td className="px-4 py-3 text-gray-600">{r.dal ? formatDate(r.dal) : '—'}</td>
                <td className="px-4 py-3 text-gray-600">{r.guide.length ? <span className="inline-flex flex-wrap gap-1">{r.guide.map(g => <span key={g} className="inline-flex items-center gap-1 rounded bg-gray-100 px-1.5 py-0.5 text-xs"><Download className="w-3 h-3" />{GUIDE[g] || g}</span>)}</span> : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
