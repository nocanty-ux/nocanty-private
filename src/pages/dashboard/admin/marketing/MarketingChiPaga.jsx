import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { useAggiunte } from '@/lib/aggiunte'

const NOMI = { diretto: 'Diretto (scrive l\'indirizzo)', google: 'Google', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', linkedin: 'LinkedIn', telegram: 'Telegram', whatsapp: 'WhatsApp', youtube: 'YouTube', newsletter: 'Newsletter', passaparola: 'Passaparola', altro: 'Altri siti' }
const euro = n => Number(n || 0).toLocaleString(undefined, { style: 'currency', currency: 'EUR' })
const perc = (a, b) => b ? `${Math.round((a / b) * 100)}%` : '–'

/** Marketing → Chi paga: da dove arrivano le persone del pubblico Imprenditori che pagano (fonte e pagina del primo contatto). Lo legge anche l'IA. */
export default function MarketingChiPaga() {
  const [giorni, setGiorni] = useState(90)
  const { data: d, isLoading } = useQuery({ queryKey: ['chi-paga', giorni], queryFn: async () => (await supabase.rpc('mkt_chi_paga', { p_giorni: giorni })).data })
  const tot = d?.totale || {}
  const aggiunte = useAggiunte() || []
  return (
    <div className="space-y-6">
      <PageHeader title="Chi paga" subtitle="Da dove arrivano le persone del pubblico Imprenditori che pagano, non solo le visite. Ogni settimana lo legge anche l'IA per decidere su cosa puntare." />
      <div className="flex gap-2">
        {[[30, '30 giorni'], [90, '3 mesi'], [365, '1 anno']].map(([g, l]) => (
          <button key={g} onClick={() => setGiorni(g)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${giorni === g ? 'bg-bordeaux-700 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200'}`}>{l}</button>
        ))}
      </div>
      {d && d.collegato === false && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Il modulo non è ancora agganciato agli iscritti e ai pagamenti del prodotto: questi numeri arrivano dopo l'aggancio (manuale, «Aggancio al prodotto»).</p>}
      {isLoading ? <p className="text-sm text-gray-400">…</p> : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            {[['Iscritti', tot.iscritte ?? 0], ['Hanno pagato', tot.paganti ?? 0], ['Diventano clienti', perc(tot.paganti, tot.iscritte)], ['Incasso', euro(tot.incasso)]].map(([l, v]) => (
              <div key={l} className="card p-5"><p className="text-sm text-gray-500">{l}</p><p className="mt-1 text-2xl font-semibold text-gray-900">{v}</p></div>
            ))}
          </div>
          <Tabella titolo="Per provenienza" righe={d?.per_fonte || []} prima={r => NOMI[r.fonte] || r.fonte} intestazione="Da dove arriva" />
          <Tabella titolo="Per pagina d'ingresso (la prima pagina vista)" righe={d?.per_pagina || []} prima={r => <code className="text-xs">{r.pagina}</code>} intestazione="Pagina" />
          <div className="grid gap-4 md:grid-cols-2">
            {aggiunte.includes('passaparola') && <div className="card p-5">
              <h2 className="font-semibold text-gray-900">Passaparola</h2>
              <p className="mt-2 text-sm text-gray-600">Iscritti con un codice invito: <strong>{d?.passaparola?.invitate ?? 0}</strong> · hanno pagato: <strong>{d?.passaparola?.paganti ?? 0}</strong></p>
            </div>}
            {aggiunte.includes('secondo_pubblico') && <div className="card p-5">
              <h2 className="font-semibold text-gray-900">{'Academy'}</h2>
              {!(d?.secondo || []).length ? <p className="mt-2 text-sm text-gray-400">Nessun iscritto al pubblico Academy nel periodo.</p> : (
                <ul className="mt-2 space-y-1 text-sm text-gray-700">{d.secondo.map(p => <li key={p.fonte}>{NOMI[p.fonte] || p.fonte}: {p.iscritti} iscritti, {p.abbonati} paganti</li>)}</ul>
              )}
            </div>}
          </div>
        </>
      )}
    </div>
  )
}

function Tabella({ titolo, righe, prima, intestazione }) { // eslint-disable-line react/prop-types
  return (
    <div className="card overflow-hidden">
      <h2 className="border-b border-gray-100 px-5 py-3 font-semibold text-gray-900">{titolo}</h2>
      {!righe.length ? <p className="px-5 py-6 text-sm text-gray-400">Ancora nessun dato nel periodo.</p> : (
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500"><tr><th className="px-5 py-2">{intestazione}</th><th className="px-5 py-2 text-right">Iscritti</th><th className="px-5 py-2 text-right">Hanno pagato</th><th className="px-5 py-2 text-right">%</th><th className="px-5 py-2 text-right">Incasso</th></tr></thead>
          <tbody className="divide-y divide-gray-100">
            {righe.map((r, i) => (
              <tr key={i}><td className="px-5 py-2.5 text-gray-900">{prima(r)}</td><td className="px-5 py-2.5 text-right">{r.iscritte}</td><td className="px-5 py-2.5 text-right font-medium">{r.paganti}</td><td className="px-5 py-2.5 text-right text-gray-500">{perc(r.paganti, r.iscritte)}</td><td className="px-5 py-2.5 text-right">{euro(r.incasso)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
