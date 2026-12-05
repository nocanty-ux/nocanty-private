import { useQuery } from '@tanstack/react-query'
import { Clock, FlaskConical, Trophy } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { usePubblico } from '@/components/admin/SchedeMarketing'

/** Marketing → Risultati → Orari migliori: quello che SteadyPost ha imparato su quando i post funzionano.
 *  Ogni post viene misurato 1 e 3 giorni dopo l'uscita (persone raggiunte, interazioni, clic al sito).
 *  La griglia mostra, per ogni social, giorni × fasce di 2 ore: verde = rende più della media, rosso = meno. */

const GIORNI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
const FASCE = [6, 8, 10, 12, 14, 16, 18, 20, 22]
const NOMI = { facebook: 'Facebook', instagram: 'Instagram', linkedin: 'LinkedIn', tiktok: 'TikTok' }
const GIORNO_LUNGO = ['', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica']

// Colore della cella: in base all'indice (1 = nella media) e a quanti post ci sono
function colore(c) {
  if (!c) return { bg: '#f3f4f6', fg: '#9ca3af' }
  if (c.post < 3) return { bg: '#eef2ff', fg: '#4338ca' }            // da provare: pochi post
  if (c.indice == null) return { bg: '#f3f4f6', fg: '#6b7280' }      // media del social a zero: nessun confronto possibile
  if (c.indice >= 1.2) return { bg: '#15803d', fg: '#ffffff' }
  if (c.indice >= 1.05) return { bg: '#86efac', fg: '#14532d' }
  if (c.indice >= 0.9) return { bg: '#fef3c7', fg: '#78350f' }
  return { bg: '#fecaca', fg: '#7f1d1d' }
}
// indice null = il social non ha ancora interazioni né clic misurati (media zero): niente percentuale
const percento = i => (i == null ? '—' : `${i >= 1 ? '+' : '−'}${Math.abs(Math.round((i - 1) * 100))}%`)

export default function MarketingOrari() {
  const pubblico = usePubblico()
  const { data = {}, isLoading } = useQuery({
    queryKey: ['mkt-orari-migliori'],
    queryFn: async () => { const { data, error } = await supabase.rpc('mkt_orari_migliori'); if (error) throw error; return data || {} },
  })
  const social = Object.values(data).filter(x => x.pubblico === pubblico).sort((a, b) => b.post_misurati - a.post_misurati)
  // Cosa funziona oltre agli orari: formato, tono, argomento
  const { data: cosa = {} } = useQuery({
    queryKey: ['mkt-cosa-funziona'],
    queryFn: async () => { const { data, error } = await supabase.rpc('mkt_cosa_funziona'); if (error) throw error; return data || {} },
  })

  return (
    <div className="space-y-5">
      <PageHeader title="Cosa funziona" subtitle="Quello che SteadyPost ha imparato per ogni social: in quali orari, con quale formato, tono e argomento i post funzionano meglio (interazioni e clic al sito). In automatico l'IA usa queste scoperte per 4 post su 5 e prova qualcosa di nuovo con 1 su 5, per continuare a imparare." />
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Orari migliori</h2>

      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: '#15803d' }} />molto meglio della media</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: '#86efac' }} />meglio</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: '#fef3c7' }} />nella media</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: '#fecaca' }} />peggio</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: '#eef2ff' }} />da provare (meno di 3 post)</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: '#f3f4f6' }} />nessun post</span>
      </div>

      {isLoading ? <div className="card p-8 text-center text-sm text-gray-400">Carico…</div>
        : !social.length ? (
          <div className="card p-8 text-center">
            <Clock className="mx-auto h-8 w-8 text-gray-300" />
            <p className="mt-3 font-semibold text-gray-900">Ancora niente da mostrare</p>
            <p className="mt-1 text-sm text-gray-500">SteadyPost misura ogni post 1 e 3 giorni dopo l'uscita. Dopo le prime settimane qui compaiono gli orari che funzionano meglio per ogni social.</p>
          </div>
        ) : social.map(s => {
          const cella = (g, f) => s.celle.find(c => c.giorno === g && c.fascia === f)
          return (
            <div key={s.canale + s.pubblico} className="card p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-gray-900">{NOMI[s.canale] || s.canale}</p>
                <p className="text-xs text-gray-500">{s.post_misurati} post misurati negli ultimi 4 mesi</p>
              </div>

              {s.migliori?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {s.migliori.map((m, i) => (
                    <span key={i} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
                      <Trophy className="h-3.5 w-3.5" />{GIORNO_LUNGO[m.giorno]} {m.ora} · {percento(m.indice)}
                    </span>
                  ))}
                </div>
              )}
              {s.post_misurati < 15 && (
                <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-indigo-700"><FlaskConical className="h-3.5 w-3.5" />Sta ancora imparando: con meno di 15 post misurati prova più orari diversi.</p>
              )}

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[560px] border-separate" style={{ borderSpacing: 3 }}>
                  <thead>
                    <tr><th className="w-12" />{FASCE.map(f => <th key={f} className="text-[11px] font-medium text-gray-400">{String(f).padStart(2, '0')}–{String(f + 2).padStart(2, '0')}</th>)}</tr>
                  </thead>
                  <tbody>
                    {GIORNI.map((g, gi) => (
                      <tr key={g}>
                        <td className="pr-2 text-xs font-medium text-gray-500">{g}</td>
                        {FASCE.map(f => {
                          const c = cella(gi + 1, f), col = colore(c)
                          return (
                            <td key={f} title={c ? `${c.post} post · ${c.post < 3 ? 'da provare' : percento(c.indice) + ' rispetto alla media'}` : 'Nessun post in questa fascia'}
                              className="h-9 rounded text-center text-[11px] font-semibold" style={{ background: col.bg, color: col.fg }}>
                              {c ? (c.post < 3 ? c.post : percento(c.indice)) : ''}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })}

      <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-gray-500">Formato, tono e argomento</h2>
      {Object.values(cosa).filter(x => x.pubblico === pubblico).length === 0
        ? <div className="card p-6 text-center text-sm text-gray-500">Servono ancora post misurati: dopo le prime settimane qui vedi quali formati, toni e argomenti rendono di più su ogni social.</div>
        : Object.values(cosa).filter(x => x.pubblico === pubblico).sort((a, b) => b.post_misurati - a.post_misurati).map(s => (
          <div key={'c' + s.canale} className="card p-5">
            <p className="font-semibold text-gray-900">{NOMI[s.canale] || s.canale}</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              {[['formati', 'Formato'], ['toni', 'Tono'], ['argomenti', 'Argomento']].map(([k, titolo]) => (
                <div key={k}>
                  <p className="text-xs font-medium text-gray-500">{titolo}</p>
                  <div className="mt-2 space-y-1.5">
                    {(s[k] || []).slice(0, 6).map(v => {
                      const col = colore({ post: v.post, indice: v.indice })
                      return (
                        <div key={v.valore} className="flex items-center gap-2 text-sm">
                          <span className="flex-1 truncate text-gray-800">{v.valore}</span>
                          <span className="text-[11px] text-gray-400">{v.post} post</span>
                          <span className="min-w-[3.5rem] rounded px-1.5 py-0.5 text-center text-[11px] font-semibold" style={{ background: col.bg, color: col.fg }}>{v.post < 3 ? 'da provare' : percento(v.indice)}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
    </div>
  )
}
