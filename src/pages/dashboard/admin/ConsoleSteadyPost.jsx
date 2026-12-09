// SteadyPost — Console: pagina per collegare il CRM al progetto Supabase di SteadyPost.
// Chiede indirizzo + chiave pubblica (anon o publishable), prova il collegamento, lo salva e mostra «Collegato».
// Richiede: React, Tailwind, lucide-react, un client Supabase del CRM (passalo come prop o cambia l'import qui sotto).
import { useEffect, useState } from 'react'
import { CheckCircle2, AlertTriangle, Link2, ExternalLink, Settings2 } from 'lucide-react'
import { supabase as supabaseCrm } from '@/lib/supabase' // ← il client Supabase del CRM

const TABELLA = 'steadypost_collegamento'
// Il pannello di SteadyPost: si vede qui dentro dopo il collegamento
const APP = 'https://app.steadypost.ch'

async function provaCollegamento(url, chiave) {
  const r = await fetch(`${url}/auth/v1/health`, { headers: { apikey: chiave } })
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'La chiave non è valida per questo progetto' : `Il progetto risponde con errore ${r.status}`)
}

function eChiaveSegreta(k) {
  if (/service_role|^sb_secret_/i.test(k)) return true
  try { return JSON.parse(atob((k.split('.')[1] || '').replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role' } catch { return false }
}

export default function ConsoleSteadyPost({ supabase = supabaseCrm, nomeCrm = '' }) {
  const [url, setUrl] = useState('')
  const [chiave, setChiave] = useState('')
  const [salvato, setSalvato] = useState(null)
  const [stato, setStato] = useState({ caricamento: true })
  const [modifica, setModifica] = useState(false)

  useEffect(() => {
    supabase.from(TABELLA).select('url, chiave, collegato_il').eq('id', 1).maybeSingle().then(({ data }) => {
      if (data) { setSalvato(data); setUrl(data.url || ''); setChiave(data.chiave || '') }
      setStato({})
    })
  }, [supabase])

  async function salva(e) {
    e.preventDefault()
    const u = url.trim().replace(/\/+$/, ''), k = chiave.trim()
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(u)) return setStato({ errore: 'L’indirizzo deve essere del tipo https://xxxx.supabase.co' })
    if (k.length < 20) return setStato({ errore: 'Incolla la chiave pubblica (anon o publishable) del progetto' })
    if (eChiaveSegreta(k)) return setStato({ errore: 'Questa è la chiave segreta: qui va solo la chiave pubblica (anon o publishable)' })
    setStato({ invio: true })
    try {
      await provaCollegamento(u, k)
      const riga = { id: 1, url: u, chiave: k, collegato_il: new Date().toISOString() }
      const { error } = await supabase.from(TABELLA).upsert(riga)
      if (error) throw error
      setSalvato(riga); setStato({}); setModifica(false)
    } catch (err) {
      setStato({ errore: err.message || 'Collegamento non riuscito' })
    }
  }

  const quando = salvato?.collegato_il && new Date(salvato.collegato_il).toLocaleString('it-CH', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const campo = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none'

  const modulo = !salvato || modifica

  return (
    <div className={salvato ? 'space-y-4' : 'max-w-2xl space-y-6'}>
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Console</h1>
        <p className="mt-1 text-sm text-gray-500">Il marketing{nomeCrm ? ` di ${nomeCrm}` : ''} è gestito da SteadyPost.{salvato ? '' : ' Collega qui il suo progetto Supabase.'}</p>
      </div>

      {salvato && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-gray-900">Collegato</p>
            <p className="truncate text-sm text-gray-500">{salvato.url.replace('https://', '')}{quando ? ` · dal ${quando}` : ''}</p>
          </div>
          <a href={`${APP}/console`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"><ExternalLink className="h-4 w-4" />Apri in una scheda</a>
          <button type="button" onClick={() => setModifica(m => !m)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"><Settings2 className="h-4 w-4" />{modifica ? 'Chiudi' : 'Cambia collegamento'}</button>
        </div>
      )}

      {salvato && !modifica && (
        <iframe title="Console SteadyPost" src={`${APP}/console`} className="block h-[calc(100vh-13rem)] min-h-[560px] w-full rounded-xl border border-gray-200 bg-white" />
      )}

      {modulo && (
      <form onSubmit={salva} className="max-w-2xl space-y-4 rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-gray-500" />
          <p className="font-semibold text-gray-900">Inserisci API Supabase</p>
        </div>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Indirizzo del progetto</span>
          <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" className={campo} autoComplete="off" spellCheck={false} />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Chiave pubblica (anon o publishable)</span>
          <input value={chiave} onChange={e => setChiave(e.target.value)} placeholder="eyJ… oppure sb_publishable_…" className={`${campo} font-mono text-xs`} autoComplete="off" spellCheck={false} />
          <span className="mt-1 block text-xs text-gray-400">In Supabase: Project Settings → API. Mai la chiave segreta (service_role).</span>
        </label>
        {stato.errore && <p className="flex items-center gap-2 text-sm text-red-600"><AlertTriangle className="h-4 w-4" />{stato.errore}</p>}
        <button type="submit" disabled={stato.invio || stato.caricamento} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50">
          {stato.invio ? 'Verifico…' : salvato ? 'Aggiorna collegamento' : 'Collega'}
        </button>
      </form>
      )}
    </div>
  )
}
