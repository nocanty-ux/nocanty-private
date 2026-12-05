import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CheckCircle2, Circle, AlertTriangle, Unplug, Sparkles, Hourglass, LogIn, KeyRound } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { CANALI, LINGUE_CONTENUTI, fetchCanali, fetchPostSocial, fetchVisite } from '@/lib/marketing'
import { useLingueAttive, lp } from '@/lib/lingue'
import { usePubblico } from '@/components/admin/SchedeMarketing'

// Cosa serve per collegare ogni social tramite le sue API ufficiali
const REQUISITI = {
  facebook: ['Pagina Facebook di Nocanty', 'App sviluppatore Meta verificata (permessi pages_manage_posts, e per imparare gli orari migliori pages_read_engagement e read_insights)'],
  instagram: ['Account Instagram professionale collegato alla Pagina Facebook', 'Stessa app Meta (permessi instagram_content_publish, e per imparare gli orari migliori instagram_manage_insights)'],
  tiktok: ['Account TikTok Business', 'App TikTok for Developers con Content Posting API approvata', 'Pubblica video o caroselli di foto: niente post di solo testo', 'Per imparare gli orari migliori: permesso video.list'],
  linkedin: ['Pagina aziendale LinkedIn', 'App LinkedIn con accesso Community Management API (per imparare gli orari migliori anche r_organization_social)'],
}
// Campi da inserire quando lo sviluppatore ha ottenuto le chiavi (vedi guida)
const CAMPI = {
  facebook: { id: 'ID della Pagina', token: 'Page access token (lunga durata)' },
  instagram: { id: 'ID account Instagram Business', token: 'Access token (lo stesso della Pagina va bene)' },
  tiktok: { id: 'Open ID dell\'account', token: 'Access token', refresh: 'Refresh token', scade: true },
  linkedin: { id: 'ID organizzazione (solo il numero)', token: 'Access token', scade: true },
}

// Collegamento guidato: si apre la pagina di accesso del social e si torna qui già collegati
async function collegaGuidato({ canale, pubblico = 'principale', profilo = 'tutte' }) {
  const { data, error } = await supabase.functions.invoke('mkt-social-collega', { body: { azione: 'inizia', canale, pubblico, profilo } })
  if (error || !data?.url) {
    let motivo = error?.message
    try { motivo = (await error?.context?.json())?.errore || motivo } catch { /* niente corpo */ }
    throw new Error(motivo || 'Collegamento guidato non disponibile')
  }
  window.location.href = data.url
}

// Più pagine o organizzazioni sullo stesso account: si sceglie quale collegare
function SceltaAccount({ stato, onFatto }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['mkt-social-scelte', stato],
    queryFn: async () => { const { data, error } = await supabase.functions.invoke('mkt-social-collega', { body: { azione: 'scelte', stato } }); if (error) throw error; return data },
  })
  const scegli = useMutation({
    mutationFn: async id => { const { data, error } = await supabase.functions.invoke('mkt-social-collega', { body: { azione: 'scegli', stato, id } }); if (error) throw error; return data },
    onSuccess: d => { toast.success(`Collegato: ${String(d?.collegato || '').replace(',', ' e ')}`); onFatto() },
    onError: e => toast.error(e.message),
  })
  return (
    <div className="card p-5 ring-2 ring-amber-300">
      <p className="font-semibold text-gray-900">Quale vuoi collegare?</p>
      <p className="text-sm text-gray-500">Questo account gestisce più {data?.canale === 'linkedin' ? 'pagine aziendali' : 'Pagine'}: scegli quella di Nocanty.</p>
      {isLoading ? <p className="mt-3 text-sm text-gray-400">Carico…</p> : error ? <p className="mt-3 text-sm text-red-600">Accesso scaduto: premi di nuovo Collega.</p> : (
        <div className="mt-3 space-y-2">
          {(data?.scelte || []).map(s => (
            <button key={s.id} onClick={() => scegli.mutate(s.id)} disabled={scegli.isPending} className="w-full rounded-lg border border-gray-200 px-4 py-3 text-left hover:bg-gray-50">
              <span className="font-medium text-gray-900">{s.nome}</span>
              {s.instagram && <span className="ml-2 text-xs text-gray-500">+ Instagram @{s.instagram}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function FormCollega({ canale, pubblico = 'principale', profilo = 'tutte', onFatto }) {
  const c = CAMPI[canale]
  const [v, setV] = useState({ id: '', nome: '', token: '', refresh: '', scade: '' })
  const salva = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('mkt_salva_credenziali_canale', {
        p_canale: canale, p_account_id: v.id.trim(), p_account_nome: v.nome.trim() || null,
        p_access_token: v.token.trim(), p_refresh_token: v.refresh.trim() || null,
        p_scade_il: v.scade ? new Date(v.scade).toISOString() : null,
        // Il pubblico: «secondo» per i profili propri del secondo pubblico (B7 = «propri»)
        p_pubblico: pubblico,
        // Il profilo: «tutte» (un profilo per social) o la lingua (un profilo per lingua, D9)
        p_profilo: profilo,
      })
      if (error) throw error
    },
    onSuccess: () => { toast.success('Canale collegato'); onFatto() },
    onError: e => toast.error(e.message),
  })
  const campo = (k, label, tipo = 'text') => (
    <div><label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
      <input type={tipo} className="input text-sm" value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} /></div>
  )
  return (
    <div className="mt-4 space-y-3 rounded-lg bg-gray-50 p-4">
      {campo('id', c.id)}
      {campo('nome', 'Nome da mostrare (es. @nocanty)')}
      {campo('token', c.token, 'password')}
      {c.refresh && campo('refresh', c.refresh, 'password')}
      {c.scade && campo('scade', 'Scadenza dell\'accesso', 'date')}
      <p className="text-[11px] text-gray-500">Le chiavi vengono salvate sul server e non sono più visibili dal pannello.</p>
      <button disabled={!v.id || !v.token || salva.isPending} onClick={() => salva.mutate()} className="btn-primary w-full text-sm">Salva e collega</button>
    </div>
  )
}

/** Stato dei collegamenti con i 4 social (API dirette), lingue pubblicate per canale. */
export default function MarketingCanali() {
  const lingueAttive = useLingueAttive()
  const pubblico = usePubblico() === 'secondo' ? 'secondo' : 'principale'
  const qc = useQueryClient()
  const { data: socialPubblico2 = 'stessi', refetch: rileggiScelta } = useQuery({
    queryKey: ['social-pubblico_2'],
    queryFn: async () => (await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'social_pubblico_2').maybeSingle()).data?.valore || 'stessi',
  })
  const scegli = useMutation({
    mutationFn: async valore => { const { error } = await supabase.from('mkt_impostazioni').upsert({ chiave: 'social_pubblico_2', valore, aggiornato_il: new Date().toISOString() }); if (error) throw error },
    onSuccess: () => { toast.success('Scelta salvata'); rileggiScelta() },
    onError: e => toast.error(e.message),
  })
  // Domanda D9: un profilo per social («tutte») o un profilo per ogni lingua attiva
  const { data: perLingua = false } = useQuery({
    queryKey: ['social-profili'],
    queryFn: async () => (await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'social_profili').maybeSingle()).data?.valore === 'per_lingua',
  })
  const propri = pubblico === 'secondo' && socialPubblico2 === 'propri'
  const pubCanali = propri ? 'secondo' : 'principale'
  // I post che escono su questo profilo: con i profili propri, quelli del secondo pubblico vanno sui suoi profili
  const delProfilo = p => pubCanali === 'secondo' ? p.pubblico === 'secondo' : !(socialPubblico2 === 'propri' && p.pubblico === 'secondo')
  const [aperto, setAperto] = useState(null)
  // Ritorno dal collegamento guidato: ?collegato=…, ?errore=…, ?scegli=<stato>
  const [params, setParams] = useSearchParams()
  const daScegliere = params.get('scegli')
  useEffect(() => {
    const ok = params.get('collegato'), err = params.get('errore')
    if (!ok && !err) return
    if (ok) { toast.success(`Collegato: ${ok.replace(',', ' e ')}`); qc.invalidateQueries({ queryKey: ['mkt-canali'] }) }
    if (err) toast.error(err)
    const p = new URLSearchParams(params); p.delete('collegato'); p.delete('errore'); setParams(p, { replace: true })
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps
  const guidato = useMutation({ mutationFn: collegaGuidato, onError: e => toast.error(e.message) })
  const { data: canali = [] } = useQuery({ queryKey: ['mkt-canali'], queryFn: fetchCanali })
  const { data: post = [] } = useQuery({ queryKey: ['mkt-post'], queryFn: fetchPostSocial })
  const { data: visite = [] } = useQuery({ queryKey: ['mkt-visite', 30], queryFn: () => fetchVisite(30) })
  const da30 = Date.now() - 30 * 864e5
  const domenica = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Zurich' })).getDay() === 0
  const { data: richieste = [] } = useQuery({
    queryKey: ['richieste-ia'],
    queryFn: async () => (await supabase.from('mkt_richieste_ia').select('id, canale, stato, esito, created_at, fatta_il').eq('tipo', 'post_canale').order('created_at', { ascending: false }).limit(20)).data || [],
    refetchInterval: 60000,
  })
  const richiedi = useMutation({
    mutationFn: async canale => { const { error } = await supabase.rpc('mkt_richiedi_post_canale', { p_canale: canale, p_pubblico: pubblico }); if (error) throw error },
    onSuccess: () => { toast.success("Richiesta inviata: i post arrivano in Da approvare entro un'ora"); qc.invalidateQueries({ queryKey: ['richieste-ia'] }) },
    onError: e => toast.error(e.message),
  })

  const aggiorna = useMutation({
    mutationFn: async ({ canale, profilo = 'tutte', campi }) => {
      // upsert: il rigo dei profili propri del secondo pubblico può non esserci ancora (con update non cambierebbe niente, senza errore)
      const { error } = await supabase.from('mkt_canali_social').upsert({ canale, pubblico: pubCanali, profilo, ...campi, aggiornato_il: new Date().toISOString() }, { onConflict: 'canale,pubblico,profilo' })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mkt-canali'] }),
    onError: e => toast.error(e.message),
  })
  const scollega = useMutation({
    mutationFn: async ({ canale, profilo = 'tutte' }) => { const { error } = await supabase.rpc('mkt_scollega_canale', { p_canale: canale, p_pubblico: pubCanali, p_profilo: profilo }); if (error) throw error },
    onSuccess: () => { toast.success('Canale scollegato'); qc.invalidateQueries({ queryKey: ['mkt-canali'] }) },
    onError: e => toast.error(e.message),
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Canali social" subtitle="Collegamenti diretti con le API ufficiali: una volta attivi, i post approvati escono da soli" />
      {daScegliere && <SceltaAccount stato={daScegliere} onFatto={() => { const p = new URLSearchParams(params); p.delete('scegli'); setParams(p, { replace: true }); qc.invalidateQueries({ queryKey: ['mkt-canali'] }) }} />}
      {pubblico === 'secondo' && (
        <div className="card p-5 space-y-3">
          <p className="text-sm font-semibold text-gray-900">Profili social del pubblico Academy</p>
          <div className="inline-flex rounded-lg bg-gray-100 p-1">
            {[['stessi', 'Stessi profili del pubblico Imprenditori'], ['propri', "Profili propri del pubblico Academy"]].map(([v, l]) => (
              <button key={v} onClick={() => scegli.mutate(v)} disabled={scegli.isPending}
                className={`rounded-md px-3 py-1.5 text-sm ${socialPubblico2 === v ? 'bg-white shadow-sm font-medium text-gray-900' : 'text-gray-500'}`}>{l}</button>
            ))}
          </div>
          <p className="text-xs text-gray-500">{propri ? "I post del pubblico Academy escono sui profili collegati qui sotto, separati da quelli del pubblico Imprenditori." : "I post del pubblico Academy escono sugli stessi profili del pubblico Imprenditori (quelli collegati nella scheda Imprenditori), sempre alla distanza minima scelta in Impostazioni → Basi → Ritmo e regole."}</p>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(CANALI).flatMap(([k, c]) => (perLingua ? lingueAttive : ['tutte']).map(pr => [k, c, pr])).map(([k, c, pr]) => {
          const chiave = `${k}:${pr}`
          const stato = canali.find(x => x.canale === k && (x.pubblico || 'principale') === pubCanali && (x.profilo || 'tutte') === pr) || {}
          const scade = stato.token_scade_il && new Date(stato.token_scade_il)
          const inScadenza = scade && scade.getTime() - Date.now() < 10 * 864e5
          const lingue = pr !== 'tutte' ? [pr] : stato.lingue || [lp()]
          const numeri = [
            ['Follower', stato.follower],
            ['Post 30 gg', post.filter(p => p.canale === k && delProfilo(p) && (pr === 'tutte' || p.lingua === pr) && p.stato === 'pubblicato' && new Date(p.pubblicato_il || p.programmato_il).getTime() > da30).length],
            ['Visite dal social', visite.filter(v => v.fonte === k).reduce((s, v) => s + v.visite, 0)],
          ]
          return (
            <div key={chiave} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ backgroundColor: c.sfondo }}><c.icona className="w-5 h-5" style={{ color: c.colore }} /></div>
                  <div>
                    <p className="font-semibold text-gray-900">{c.label}{pr !== 'tutte' && <span className="ml-1.5 text-sm font-normal text-gray-500">· {LINGUE_CONTENUTI[pr] || pr}</span>}</p>
                    <p className="text-xs text-gray-500">{stato.collegato ? (stato.account_nome || stato.account_id) : 'Non collegato'}</p>
                  </div>
                </div>
                {stato.collegato
                  ? <span className="badge badge-green inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Attivo</span>
                  : <span className="badge badge-gray">Da collegare</span>}
              </div>

              {stato.collegato ? (
                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  {numeri.map(([l, v]) => (
                    <div key={l} className="rounded-lg bg-gray-50 py-2"><p className="text-lg font-bold text-gray-900">{v == null ? '—' : v.toLocaleString('it-IT')}</p><p className="text-[11px] text-gray-500">{l}</p></div>
                  ))}
                </div>
              ) : (
                <ul className="mt-4 space-y-1.5">
                  {REQUISITI[k].map(r => <li key={r} className="flex items-start gap-2 text-sm text-gray-600"><Circle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-gray-300" />{r}</li>)}
                </ul>
              )}

              {pr === 'tutte' && <div className="mt-4">
                <p className="text-xs font-medium text-gray-500 mb-1.5">Lingue pubblicate su questo canale</p>
                <div className="flex gap-1.5">
                  {lingueAttive.map(l => [l, LINGUE_CONTENUTI[l]]).map(([l, et]) => {
                    const on = lingue.includes(l)
                    return (
                      <button key={l} onClick={() => aggiorna.mutate({ canale: k, profilo: pr, campi: { lingue: on ? lingue.filter(x => x !== l) : [...lingue, l] } })}
                        className={`rounded-full px-2.5 py-1 text-xs border ${on ? 'border-transparent text-white' : 'border-gray-200 text-gray-500 bg-white'}`}
                        style={on ? { backgroundColor: c.colore } : {}}>{et}</button>
                    )
                  })}
                </div>
              </div>}

              {inScadenza && <p className="mt-3 flex items-center gap-1.5 text-xs text-amber-700"><AlertTriangle className="w-3.5 h-3.5" />L'accesso scade il {scade.toLocaleDateString('it-IT')}: ricollega l'account</p>}
              {stato.ultimo_errore && <p className="mt-3 flex items-start gap-1.5 text-xs text-red-600"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{stato.ultimo_errore}</p>}

              {stato.collegato && aperto !== chiave && (() => {
                const r = richieste.find(x => x.canale === k)
                const inCoda = r && ['in_coda', 'in_corso'].includes(r.stato)
                const oggi = r && r.stato === 'fatta' && new Date(r.fatta_il).toDateString() === new Date().toDateString()
                return (
                  <div className="mt-4 rounded-lg bg-gray-50 p-3 text-sm">
                    {inCoda ? <p className="flex items-center gap-1.5 text-gray-700"><Hourglass className="w-4 h-4 text-amber-500" />Richiesta in corso: i post di questa settimana arrivano in Da approvare entro un'ora.</p>
                      : domenica ? <p className="text-gray-600">Oggi è domenica: i post di questo social arrivano con la preparazione settimanale dell'IA.</p>
                      : (
                        <div className="flex items-center gap-3">
                          <p className="flex-1 text-gray-600">{oggi ? `Fatto oggi: ${r.esito}.` : r?.stato === 'errore' ? `Ultima richiesta non riuscita: ${r.esito}` : 'Appena collegato? Non serve aspettare la preparazione settimanale.'}</p>
                          <button onClick={() => richiedi.mutate(k)} disabled={richiedi.isPending} className="btn-primary shrink-0 text-xs px-3 py-2 inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" />Crea i post di questa settimana</button>
                        </div>
                      )}
                  </div>
                )
              })()}

              {aperto === chiave
                ? <FormCollega canale={k} pubblico={pubCanali} profilo={pr} onFatto={() => { setAperto(null); qc.invalidateQueries({ queryKey: ['mkt-canali'] }) }} />
                : (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button onClick={() => guidato.mutate({ canale: k === 'instagram' ? 'facebook' : k, pubblico: pubCanali, profilo: pr })} disabled={guidato.isPending}
                      title={k === 'instagram' ? 'Instagram si collega insieme alla Pagina Facebook a cui è collegato' : undefined}
                      className={`flex-1 text-sm inline-flex items-center justify-center gap-1.5 ${stato.collegato ? 'btn-secondary' : 'btn-primary'}`}>
                      <LogIn className="w-4 h-4" />{stato.collegato ? 'Ricollega' : k === 'instagram' ? 'Collega con Facebook' : `Collega con ${c.label}`}
                    </button>
                    <button onClick={() => setAperto(chiave)} className="btn-secondary text-sm px-3 inline-flex items-center gap-1" title="Collega a mano incollando le chiavi"><KeyRound className="w-4 h-4" />A mano</button>
                    {stato.collegato && <button onClick={() => window.confirm(`Scollegare ${c.label}? I post restano in attesa.`) && scollega.mutate({ canale: k, profilo: pr })} className="btn-secondary text-sm px-3" title="Scollega"><Unplug className="w-4 h-4" /></button>}
                  </div>
                )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
