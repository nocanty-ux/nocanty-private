import { useState } from 'react'
import { perCampo } from '@/lib/fuso'
import { useQuery } from '@tanstack/react-query'
import { PageHeader } from '@/components/shared'
import { FONTI, fetchVisite, fetchIscrizioni } from '@/lib/marketing'
import { Barre, Quote, Riquadro, giorniTra, giornoBreve, COLORI } from '@/components/admin/Grafici'

/** Statistiche: contatore interno senza cookie (giorno, pagina, provenienza). */
export default function MarketingStatistiche() {
  const [giorni, setGiorni] = useState(30)
  const { data: visite = [] } = useQuery({ queryKey: ['mkt-visite', giorni], queryFn: () => fetchVisite(giorni) })
  const { data: iscrizioni = [] } = useQuery({ queryKey: ['mkt-iscrizioni', giorni], queryFn: () => fetchIscrizioni(giorni) })

  const tot = visite.reduce((s, v) => s + v.visite, 0)
  const somma = chiave => Object.entries(visite.reduce((a, v) => ({ ...a, [v[chiave]]: (a[v[chiave]] || 0) + v.visite }), {})).sort((a, b) => b[1] - a[1])
  const perGiorno = somma('giorno').sort((a, b) => a[0].localeCompare(b[0]))
  const perPagina = somma('pagina')
  const perFonte = somma('fonte')
  const blog = perPagina.filter(([p]) => p.startsWith('/blog/')).reduce((s, [, n]) => s + n, 0)
  const conta = (lista, f) => Object.entries(lista.reduce((acc, x) => { const k = f(x); acc[k] = (acc[k] || 0) + 1; return acc }, {})).sort((a, b) => b[1] - a[1])
  const clienti = iscrizioni.filter(i => i.tipo === 'principale').length
  const isPerFonte = conta(iscrizioni, i => i.fonte)
  const isPerPagina = conta(iscrizioni.filter(i => i.pagina), i => i.campagna && !i.pagina.includes(i.campagna) ? `${i.pagina} · ${i.campagna}` : i.pagina)
  const visitePerFonte = Object.fromEntries(perFonte)
  const giornoDi = x => perCampo(new Date(x).toISOString()).slice(0, 10) // giorno nel fuso del cliente
  const oggi = giornoDi(Date.now())
  const vg = Object.fromEntries(perGiorno)
  const giornate = giorniTra(giornoDi(Date.now() - (giorni - 1) * 864e5), oggi).map(g => ({
    g, visite: vg[g] || 0,
    principale: iscrizioni.filter(i => i.tipo === 'principale' && giornoDi(i.created_at) === g).length,
    secondo: iscrizioni.filter(i => i.tipo !== 'principale' && giornoDi(i.created_at) === g).length,
  }))
  const etG = d => giornoBreve(d.g)
  const etGl = (d, lungo) => giornoBreve(d.g, lungo)
  const sIsc = [{ k: 'principale', label: 'Imprenditori', colore: COLORI.bordeaux }, { k: 'secondo', label: 'Academy', colore: COLORI.viola }]

  return (
    <div className="space-y-6">
      <PageHeader title="Statistiche" subtitle="Visite e iscrizioni contate dal sito, senza cookie: nessun banner da accettare"
        action={<select className="input w-auto text-sm" value={giorni} onChange={e => setGiorni(Number(e.target.value))}>
          {[7, 30, 90].map(g => <option key={g} value={g}>Ultimi {g} giorni</option>)}
        </select>} />

      <div className="grid gap-4 sm:grid-cols-3">
        {[['Visite totali', tot], ['Visite al blog', blog], ['Media al giorno', Math.round(tot / giorni)]].map(([l, v]) => (
          <div key={l} className="card p-5"><p className="text-sm text-gray-500">{l}</p><p className="mt-2 text-2xl font-bold text-gray-900">{v.toLocaleString('it-IT')}</p></div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        {[['Iscrizioni', iscrizioni.length], ['Imprenditori', clienti], ['Academy', iscrizioni.length - clienti], ['Visite per iscrizione', iscrizioni.length ? Math.round(tot / iscrizioni.length) : '—']].map(([l, v]) => (
          <div key={l} className="card p-5"><p className="text-sm text-gray-500">{l}</p><p className="mt-2 text-2xl font-bold text-gray-900">{typeof v === 'number' ? v.toLocaleString('it-IT') : v}</p></div>
        ))}
      </div>

      <Riquadro titolo="Visite per giorno" sotto={`Ultimi ${giorni} giorni · ${tot.toLocaleString('it-IT')} visite`}>
        <Barre dati={giornate} serie={[{ k: 'visite', label: 'Visite', colore: COLORI.bordeaux }]} etichetta={(d, l) => l ? etGl(d, l) : etG(d)} />
      </Riquadro>

      <div className="grid gap-6 lg:grid-cols-2">
        <Riquadro titolo="Iscrizioni per giorno" sotto={`${iscrizioni.length} nel periodo`} legenda={sIsc}>
          <Barre dati={giornate} serie={sIsc} etichetta={(d, l) => l ? etGl(d, l) : etG(d)} altezza={180} />
        </Riquadro>
        <Riquadro titolo="Provenienza delle iscrizioni" sotto="Primo ingresso sul sito di chi poi si è iscritto">
          {isPerFonte.length ? <Quote voci={isPerFonte.map(([f, n]) => ({ label: FONTI[f]?.label || f, valore: n, colore: FONTI[f]?.colore || COLORI.grigio }))} />
            : <p className="py-14 text-center text-sm text-gray-400">Nessuna iscrizione nel periodo</p>}
        </Riquadro>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <p className="text-sm font-semibold text-gray-900 px-5 pt-5 pb-1">Da dove arrivano le iscrizioni</p>
          <p className="text-xs text-gray-500 px-5 pb-3">Provenienza del primo ingresso sul sito di chi poi si è iscritto</p>
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-gray-500"><th className="text-left px-5 py-2">Provenienza</th><th className="text-right px-5 py-2">Iscrizioni</th><th className="text-right px-5 py-2">Conversione</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {isPerFonte.length === 0 && <tr><td colSpan={3} className="px-5 py-4 text-gray-400">Nessuna iscrizione nel periodo</td></tr>}
              {isPerFonte.map(([f, n]) => (
                <tr key={f}><td className="px-5 py-2.5 text-gray-700">{FONTI[f]?.label || f}</td><td className="px-5 py-2.5 text-right font-medium text-gray-900">{n}</td>
                  <td className="px-5 py-2.5 text-right text-gray-500">{visitePerFonte[f] ? `${((n / visitePerFonte[f]) * 100).toFixed(1)}%` : '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card overflow-hidden">
          <p className="text-sm font-semibold text-gray-900 px-5 pt-5 pb-1">Pagine che portano iscrizioni</p>
          <p className="text-xs text-gray-500 px-5 pb-3">La prima pagina vista (articolo o post di provenienza)</p>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-gray-100">
              {isPerPagina.length === 0 && <tr><td className="px-5 py-4 text-gray-400">Nessuna iscrizione nel periodo</td></tr>}
              {isPerPagina.slice(0, 10).map(([p, n]) => (
                <tr key={p}><td className="px-5 py-2.5 text-gray-700 truncate max-w-0 w-full">{p}</td><td className="px-5 py-2.5 text-right font-medium text-gray-900">{n}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <p className="text-sm font-semibold text-gray-900 mb-4">Provenienza delle visite</p>
          <div className="space-y-3">
            {perFonte.map(([f, n]) => (
              <div key={f}>
                <div className="flex justify-between text-sm"><span className="text-gray-700">{FONTI[f]?.label || f}</span><span className="text-gray-900 font-medium">{n.toLocaleString('it-IT')} <span className="text-gray-400 font-normal">· {Math.round((n / (tot || 1)) * 100)}%</span></span></div>
                <div className="mt-1 h-1.5 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(n / (perFonte[0]?.[1] || 1)) * 100}%`, backgroundColor: FONTI[f]?.colore || '#9ca3af' }} /></div>
              </div>
            ))}
          </div>
        </div>
        <div className="card overflow-hidden">
          <p className="text-sm font-semibold text-gray-900 px-5 pt-5 pb-3">Pagine più viste</p>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-gray-100">
              {perPagina.slice(0, 10).map(([p, n]) => (
                <tr key={p}><td className="px-5 py-2.5 text-gray-700 truncate max-w-0 w-full">{p}</td><td className="px-5 py-2.5 text-right font-medium text-gray-900">{n.toLocaleString('it-IT')}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
