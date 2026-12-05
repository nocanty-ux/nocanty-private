import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { UserPlus, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/shared'
import { SEZIONI } from '@/lib/permessi'
import { useAuth } from '@/context/AuthContext'
import { puo } from '@/lib/permessi'
import MioCanale, { CanaliDirettore } from '@/components/admin/MioCanale'

/** Team del marketing: chi entra nel pannello, con quale ruolo e quali sezioni (tabella mkt_staff del modulo). */
export default function MarketingTeam() {
  const qc = useQueryClient()
  const { profile, isAdmin } = useAuth()
  const { data: team = [], error } = useQuery({
    queryKey: ['mkt-team'],
    queryFn: async () => { const { data, error } = await supabase.rpc('mkt_team_elenco'); if (error) throw error; return data || [] },
  })
  const [nuovo, setNuovo] = useState({ email: '', nome: '', cognome: '', ruolo: 'manager', permessi: ['marketing'] })
  const ricarica = () => qc.invalidateQueries({ queryKey: ['mkt-team'] })
  const invita = async () => {
    const { data, error } = await supabase.rpc('mkt_team_invita', { p_email: nuovo.email, p_ruolo: nuovo.ruolo, p_permessi: nuovo.ruolo === 'admin' ? null : nuovo.permessi, p_nome: nuovo.nome || null, p_cognome: nuovo.cognome || null })
    if (error) return toast.error(error.message)
    toast.success(data === 'aggiunto' ? 'Aggiunto al team' : 'Invitato: entra nel team appena si registra con questa email')
    setNuovo({ email: '', nome: '', cognome: '', ruolo: 'manager', permessi: ['marketing'] }); ricarica()
  }
  const modifica = async (p, ruolo, permessi) => {
    const { error } = await supabase.rpc('mkt_team_modifica', { p_utente: p.id, p_ruolo: ruolo, p_permessi: permessi })
    if (error) return toast.error(error.message); ricarica()
  }
  // Chi riceve gli avvisi dello staff (contenuti da approvare, guasti…): domanda F5
  const avvisi = async (p, si) => {
    const { error } = await supabase.rpc('mkt_team_avvisi', { p_utente: p.id || null, p_email: p.invito ? p.email : null, p_si: si })
    if (error) return toast.error(error.message); ricarica()
  }
  const rimuovi = async p => {
    if (!confirm(`Togliere ${p.email} dal team?`)) return
    const { error } = await supabase.rpc('mkt_team_rimuovi', { p_utente: p.id, p_email: p.invito ? p.email : null })
    if (error) return toast.error(error.message); ricarica()
  }
  // Un amministratore vede sempre tutto: le sezioni si scelgono solo per i collaboratori.
  // «Impostazioni» e «Team» li dà (o li toglie) solo un amministratore.
  const sezioni = (ruolo, permessi, onCambio) => ruolo === 'admin' ? <span className="text-xs text-gray-500">Vede tutto</span> : (
    <div className="flex flex-wrap gap-2">{SEZIONI.map(s => (
      <label key={s.id} className={`inline-flex items-center gap-1.5 text-xs ${!isAdmin && s.id !== 'marketing' ? 'text-gray-400' : 'text-gray-700'}`} title={!isAdmin && s.id !== 'marketing' ? 'Solo un amministratore può dare o togliere questa sezione' : undefined}>
        <input type="checkbox" disabled={!isAdmin && s.id !== 'marketing'} checked={!permessi || permessi.includes(s.id)} onChange={e => {
          const base = permessi || SEZIONI.map(x => x.id)
          onCambio(e.target.checked ? [...new Set([...base, s.id])] : base.filter(x => x !== s.id))
        }} />{s.label}
      </label>))}</div>
  )
  return (
    <div className="space-y-5">
      <PageHeader title="Ruoli e notifiche" subtitle="Chi lavora nel pannello marketing, cosa può vedere, e da dove parla con il direttore" />
      <div className="grid gap-5 lg:grid-cols-2">
        <MioCanale />
        {puo(profile, 'impostazioni') && <CanaliDirettore />}
      </div>
      {error && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{error.message}</p>}
      <div className="card divide-y divide-gray-50">
        {team.map(p => (
          <div key={p.id || p.email} className="flex flex-wrap items-center gap-4 p-4">
            <div className="min-w-[200px] flex-1">
              <p className="font-medium text-gray-900">{[p.nome, p.cognome].filter(Boolean).join(' ') || p.email}{p.invito && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">invitato</span>}</p>
              <p className="text-xs text-gray-500">{p.email}{p.ultimo_accesso ? ` · ultimo accesso ${new Date(p.ultimo_accesso).toLocaleString()}` : ''}</p>
            </div>
            {!p.invito ? <>
              <select value={p.ruolo} disabled={p.id === profile?.id} onChange={e => modifica(p, e.target.value, e.target.value === 'admin' ? null : (p.permessi || ['marketing']))} className="input w-auto text-sm"><option value="admin">Amministratore</option><option value="manager">Collaboratore</option></select>
              {p.id === profile?.id ? <span className="text-xs text-gray-400">I tuoi permessi li cambia un altro amministratore</span> : sezioni(p.ruolo, p.permessi, perm => modifica(p, p.ruolo, perm))}
            </> : <span className="text-xs text-gray-500">{p.ruolo === 'admin' ? 'Amministratore' : 'Collaboratore'}</span>}
            <label className="inline-flex items-center gap-1.5 text-xs text-gray-700" title="Riceve gli avvisi: contenuti da approvare, guasti, novità">
              <input type="checkbox" checked={!!p.riceve_avvisi} onChange={e => avvisi(p, e.target.checked)} />Riceve gli avvisi{p.telegram && <span className="ml-1 rounded-full bg-sky-50 px-1.5 py-px text-[10px] text-sky-700">Telegram</span>}
            </label>
            {p.id !== profile?.id && <button onClick={() => rimuovi(p)} className="text-gray-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
          </div>
        ))}
      </div>
      <div className="card space-y-3 p-5">
        <p className="font-semibold text-gray-900">Aggiungi una persona</p>
        <div className="grid gap-3 md:grid-cols-4">
          <input value={nuovo.email} onChange={e => setNuovo(x => ({ ...x, email: e.target.value }))} placeholder="Email" className="input" />
          <input value={nuovo.nome} onChange={e => setNuovo(x => ({ ...x, nome: e.target.value }))} placeholder="Nome" className="input" />
          <input value={nuovo.cognome} onChange={e => setNuovo(x => ({ ...x, cognome: e.target.value }))} placeholder="Cognome" className="input" />
          <select value={nuovo.ruolo} onChange={e => setNuovo(x => ({ ...x, ruolo: e.target.value }))} className="input"><option value="manager">Collaboratore</option><option value="admin">Amministratore</option></select>
        </div>
        {sezioni(nuovo.ruolo, nuovo.permessi, perm => setNuovo(x => ({ ...x, permessi: perm })))}
        <div className="flex justify-end"><button disabled={!/@/.test(nuovo.email)} onClick={invita} className="btn-primary inline-flex items-center gap-2 disabled:opacity-50"><UserPlus className="h-4 w-4" />Aggiungi</button></div>
        <p className="text-xs text-gray-500">Se la persona non ha ancora un account, entra nel team appena si registra al pannello con questa email.</p>
      </div>
    </div>
  )
}
