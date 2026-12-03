import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CheckCircle2, Circle, AlertTriangle, Unplug, Sparkles, Hourglass } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { CANALI, LINGUE_CONTENUTI, fetchCanali, fetchPostSocial, fetchVisite } from '@/lib/marketing'
import { useLingueAttive } from '@/lib/lingue'
import { usaPubblico } from '@/components/admin/SchedeMarketing'

// Cosa serve per collegare ogni social tramite le sue API ufficiali
const REQUISITI = {
  facebook: ['Pagina Facebook di Nocanty', 'App sviluppatore Meta verificata (permesso pages_manage_posts)'],
  instagram: ['Account Instagram professionale collegato alla Pagina Facebook', 'Stessa app Meta (permesso instagram_content_publish)'],
  tiktok: ['Account TikTok Business', 'App TikTok for Developers con Content Posting API approvata', 'Pubblica video o caroselli di foto: niente post di solo testo'],
  linkedin: ['Pagina aziendale LinkedIn', 'App LinkedIn con accesso Community Management API'],
}
// Campi da inserire quando lo sviluppatore ha ottenuto le chiavi (vedi guida)
const CAMPI = {
  facebook: { id: 'ID della Pagina', token: 'Page access token (lunga durata)' },
  instagram: { id: 'ID account Instagram Business', token: 'Access token (lo stesso della Pagina va bene)' },
  tiktok: { id: 'Open ID dell\'account', token: 'Access token', refresh: 'Refresh token', scade: true },
  linkedin: { id: 'ID organizzazione (solo il numero)', token: 'Access token', scade: true },
}

function FormCollega({ canale, pubblico = 'clienti', onFatto }) {
  const c = CAMPI[canale]
  const [v, setV] = useState({ id: '', nome: '', token: '', refresh: '', scade: '' })
  const salva = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('salva_credenziali_canale', {
        p_canale: canale, p_account_id: v.id.trim(), p_account_nome: v.nome.trim() || null,
        p_access_token: v.token.trim(), p_refresh_token: v.refresh.trim() || null,
        p_scade_il: v.scade ? new Date(v.scade).toISOString() : null, p_pubblico: pubblico,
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
  const pubblico = usaPubblico() === 'professionisti' ? 'professionisti' : 'clienti'
  const qc = useQueryClient()
  const { data: socialAcademy = 'stessi', refetch: rileggiScelta } = useQuery({
    queryKey: ['social-academy'],
    queryFn: async () => (await supabase.from('impostazioni_sito').select('valore').eq('chiave', 'social_academy').maybeSingle()).data?.valore || 'stessi',
  })
  const scegli = useMutation({
    mutationFn: async valore => { const { error } = await supabase.from('impostazioni_sito').upsert({ chiave: 'social_academy', valore, aggiornato_il: new Date().toISOString() }); if (error) throw error },
    onSuccess: () => { toast.success('Scelta salvata'); rileggiScelta() },
    onError: e => toast.error(e.message),
  })
  const propri = pubblico === 'professionisti' && socialAcademy === 'propri'
  const pubCanali = propri ? 'professionisti' : 'clienti'
  const [aperto, setAperto] = useState(null)
  const { data: canali = [] } = useQuery({ queryKey: ['mkt-canali'], queryFn: fetchCanali })
  const { data: post = [] } = useQuery({ queryKey: ['mkt-post'], queryFn: fetchPostSocial })
  const { data: visite = [] } = useQuery({ queryKey: ['mkt-visite', 30], queryFn: () => fetchVisite(30) })
  const da30 = Date.now() - 30 * 864e5
  const domenica = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Zurich' })).getDay() === 0
  const { data: richieste = [] } = useQuery({
    queryKey: ['richieste-ia'],
    queryFn: async () => (await supabase.from('richieste_ia').select('id, canale, stato, esito, created_at, fatta_il').eq('tipo', 'post_canale').order('created_at', { ascending: false }).limit(20)).data || [],
    refetchInterval: 60000,
  })
  const richiedi = useMutation({
    mutationFn: async canale => { const { error } = await supabase.rpc('richiedi_post_canale', { p_canale: canale }); if (error) throw error },
    onSuccess: () => { toast.success("Richiesta inviata: i post arrivano in Da approvare entro un'ora"); qc.invalidateQueries({ queryKey: ['richieste-ia'] }) },
    onError: e => toast.error(e.message),
  })

  const aggiorna = useMutation({
    mutationFn: async ({ canale, campi }) => {
      const { error } = await supabase.from('canali_social').update(campi).eq('canale', canale).eq('pubblico', pubCanali)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mkt-canali'] }),
    onError: e => toast.error(e.message),
  })
  const scollega = useMutation({
    mutationFn: async canale => { const { error } = await supabase.rpc('scollega_canale', { p_canale: canale, p_pubblico: pubCanali }); if (error) throw error },
    onSuccess: () => { toast.success('Canale scollegato'); qc.invalidateQueries({ queryKey: ['mkt-canali'] }) },
    onError: e => toast.error(e.message),
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Canali social" subtitle="Collegamenti diretti con le API ufficiali: una volta attivi, i post approvati escono da soli" />
      {pubblico === 'professionisti' && (
        <div className="card p-5 space-y-3">
          <p className="text-sm font-semibold text-gray-900">Profili social dell'Academy</p>
          <div className="inline-flex rounded-lg bg-gray-100 p-1">
            {[['stessi', 'Stessi profili degli Imprenditori'], ['propri', "Profili propri dell'Academy"]].map(([v, l]) => (
              <button key={v} onClick={() => scegli.mutate(v)} disabled={scegli.isPending}
                className={`rounded-md px-3 py-1.5 text-sm ${socialAcademy === v ? 'bg-white shadow-sm font-medium text-gray-900' : 'text-gray-500'}`}>{l}</button>
            ))}
          </div>
          <p className="text-xs text-gray-500">{propri ? "I post dell'Academy escono sui profili collegati qui sotto, separati da quelli degli Imprenditori." : "I post dell'Academy escono sugli stessi profili degli Imprenditori (quelli collegati nella scheda Imprenditori), sempre ad almeno 2 ore di distanza."}</p>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(CANALI).map(([k, c]) => {
          const stato = canali.find(x => x.canale === k && (x.pubblico || 'clienti') === pubCanali) || {}
          const scade = stato.token_scade_il && new Date(stato.token_scade_il)
          const inScadenza = scade && scade.getTime() - Date.now() < 14 * 864e5
          const lingue = stato.lingue || ['it']
          const numeri = [
            ['Follower', stato.follower],
            ['Post 30 gg', post.filter(p => p.canale === k && p.stato === 'pubblicato' && new Date(p.pubblicato_il || p.programmato_il).getTime() > da30).length],
            ['Visite dal social', visite.filter(v => v.fonte === k).reduce((s, v) => s + v.visite, 0)],
          ]
          return (
            <div key={k} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ backgroundColor: c.sfondo }}><c.icona className="w-5 h-5" style={{ color: c.colore }} /></div>
                  <div>
                    <p className="font-semibold text-gray-900">{c.label}</p>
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

              <div className="mt-4">
                <p className="text-xs font-medium text-gray-500 mb-1.5">Lingue pubblicate su questo canale</p>
                <div className="flex gap-1.5">
                  {lingueAttive.map(l => [l, LINGUE_CONTENUTI[l]]).map(([l, et]) => {
                    const on = lingue.includes(l)
                    return (
                      <button key={l} onClick={() => aggiorna.mutate({ canale: k, campi: { lingue: on ? lingue.filter(x => x !== l) : [...lingue, l] } })}
                        className={`rounded-full px-2.5 py-1 text-xs border ${on ? 'border-transparent text-white' : 'border-gray-200 text-gray-500 bg-white'}`}
                        style={on ? { backgroundColor: c.colore } : {}}>{et}</button>
                    )
                  })}
                </div>
              </div>

              {inScadenza && <p className="mt-3 flex items-center gap-1.5 text-xs text-amber-700"><AlertTriangle className="w-3.5 h-3.5" />L'accesso scade il {scade.toLocaleDateString('it-IT')}: ricollega l'account</p>}
              {stato.ultimo_errore && <p className="mt-3 flex items-start gap-1.5 text-xs text-red-600"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{stato.ultimo_errore}</p>}

              {stato.collegato && aperto !== k && (() => {
                const r = richieste.find(x => x.canale === k)
                const inCoda = r && ['in_coda', 'in_corso'].includes(r.stato)
                const oggi = r && r.stato === 'fatta' && new Date(r.fatta_il).toDateString() === new Date().toDateString()
                return (
                  <div className="mt-4 rounded-lg bg-gray-50 p-3 text-sm">
                    {inCoda ? <p className="flex items-center gap-1.5 text-gray-700"><Hourglass className="w-4 h-4 text-amber-500" />Richiesta in corso: i post di questa settimana arrivano in Contenuti → Da approvare entro un'ora.</p>
                      : domenica ? <p className="text-gray-600">Oggi è domenica: i post di questo social li prepara il giro di venerdì.</p>
                      : (
                        <div className="flex items-center gap-3">
                          <p className="flex-1 text-gray-600">{oggi ? `Fatto oggi: ${r.esito}.` : r?.stato === 'errore' ? `Ultima richiesta non riuscita: ${r.esito}` : 'Appena collegato? Non serve aspettare venerdì.'}</p>
                          <button onClick={() => richiedi.mutate(k)} disabled={richiedi.isPending} className="btn-primary shrink-0 text-xs px-3 py-2 inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" />Crea i post di questa settimana</button>
                        </div>
                      )}
                  </div>
                )
              })()}

              {aperto === k
                ? <FormCollega canale={k} pubblico={pubCanali} onFatto={() => { setAperto(null); qc.invalidateQueries({ queryKey: ['mkt-canali'] }) }} />
                : (
                  <div className="mt-4 flex gap-2">
                    <button onClick={() => setAperto(k)} className={`flex-1 text-sm ${stato.collegato ? 'btn-secondary' : 'btn-primary'}`}>{stato.collegato ? 'Aggiorna chiavi' : `Collega ${c.label}`}</button>
                    {stato.collegato && <button onClick={() => window.confirm(`Scollegare ${c.label}? I post restano in attesa.`) && scollega.mutate(k)} className="btn-secondary text-sm px-3" title="Scollega"><Unplug className="w-4 h-4" /></button>}
                  </div>
                )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
