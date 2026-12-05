import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { KeyRound, ShieldCheck, Sun, Moon, Monitor, LogOut, X, Check, Send } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'
import { useLingua } from '@/i18n'
import { leggiTema, salvaTema } from '@/lib/tema'
import { getInitials } from '@/lib/utils'

/** L'omino in alto a destra: password, verifica in due passaggi, tema chiaro/scuro, uscita. */
export default function MenuAccount() {
  const { t } = useLingua()
  const { profile, user, signOut } = useAuth()
  const navigate = useNavigate()
  const [aperto, setAperto] = useState(false)
  const [finestra, setFinestra] = useState(null) // 'password' | '2fa' | 'telegram'
  // Avvisi su Telegram (domanda F7): la voce c'è solo se gli avvisi vanno su Telegram
  const { data: canaleAvvisi } = useQuery({
    queryKey: ['mkt-avvisi-canale'],
    queryFn: async () => (await supabase.from('mkt_impostazioni').select('valore').eq('chiave', 'avvisi_canale').maybeSingle()).data?.valore || 'email',
    staleTime: 5 * 60_000,
  })
  const [tema, setTema] = useState(leggiTema())
  const rif = useRef(null)
  useEffect(() => {
    const chiudi = e => { if (rif.current && !rif.current.contains(e.target)) setAperto(false) }
    document.addEventListener('mousedown', chiudi)
    return () => document.removeEventListener('mousedown', chiudi)
  }, [])
  const scegliTema = v => { setTema(v); salvaTema(v) }
  const esci = async () => { await signOut(); navigate('/login') }
  const nome = [profile?.nome, profile?.cognome].filter(Boolean).join(' ') || profile?.email || ''

  return (
    <div className="relative" ref={rif}>
      <button type="button" onClick={() => setAperto(a => !a)} aria-label={t('acc.menu')}
        className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-rose-100 text-sm font-semibold text-bordeaux-700 hover:ring-2 hover:ring-rose-200">
        {getInitials(profile?.nome, profile?.cognome) || '?'}
      </button>
      {aperto && (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-gray-200 bg-white p-2 shadow-lg">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-gray-900">{nome}</p>
            <p className="truncate text-xs text-gray-500">{user?.email}</p>
          </div>
          <div className="my-1 border-t border-gray-100" />
          <button onClick={() => { setFinestra('password'); setAperto(false) }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"><KeyRound className="h-4 w-4" />{t('acc.password')}</button>
          <button onClick={() => { setFinestra('2fa'); setAperto(false) }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"><ShieldCheck className="h-4 w-4" />{t('acc.2fa')}</button>
          {canaleAvvisi === 'telegram' && <button onClick={() => { setFinestra('telegram'); setAperto(false) }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"><Send className="h-4 w-4" />Avvisi su Telegram</button>}
          <div className="my-1 border-t border-gray-100" />
          <p className="px-3 pt-1 text-xs text-gray-400">{t('acc.tema')}</p>
          <div className="m-2 grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-1">
            {[['chiaro', Sun, t('acc.chiaro')], ['scuro', Moon, t('acc.scuro')], ['auto', Monitor, t('acc.auto')]].map(([v, I, l]) => (
              <button key={v} onClick={() => scegliTema(v)} className={`flex flex-col items-center gap-0.5 rounded-md py-1.5 text-xs ${tema === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}><I className="h-4 w-4" />{l}</button>
            ))}
          </div>
          <div className="my-1 border-t border-gray-100" />
          <button onClick={esci} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"><LogOut className="h-4 w-4" />{t('acc.esci')}</button>
        </div>
      )}
      {finestra === 'password' && <Password chiudi={() => setFinestra(null)} />}
      {finestra === '2fa' && <DuePassaggi chiudi={() => setFinestra(null)} />}
      {finestra === 'telegram' && <AvvisiTelegram chiudi={() => setFinestra(null)} />}
    </div>
  )
}

function Finestra({ titolo, chiudi, children }) { // eslint-disable-line react/prop-types
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={chiudi}>
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={e => e.stopPropagation()}>
        <button onClick={chiudi} className="absolute right-3 top-3 rounded-full p-1.5 text-gray-400 hover:bg-gray-100"><X className="h-4 w-4" /></button>
        <h2 className="mb-4 text-lg font-semibold text-gray-900">{titolo}</h2>
        {children}
      </div>
    </div>
  )
}

function Password({ chiudi }) { // eslint-disable-line react/prop-types
  const { t } = useLingua()
  const [p1, setP1] = useState(''), [p2, setP2] = useState(''), [inCorso, setInCorso] = useState(false), [errore, setErrore] = useState('')
  const salva = async e => {
    e.preventDefault()
    if (p1.length < 8) return setErrore(t('acc.pw.corta'))
    if (p1 !== p2) return setErrore(t('acc.pw.diverse'))
    setInCorso(true); setErrore('')
    const { error } = await supabase.auth.updateUser({ password: p1 })
    setInCorso(false)
    if (error) return setErrore(/aal2|AAL2|mfa/i.test(error.message) ? t('acc.pw.serve2fa') : error.message)
    toast.success(t('acc.pw.ok')); chiudi()
  }
  return (
    <Finestra titolo={t('acc.password')} chiudi={chiudi}>
      <form onSubmit={salva} className="space-y-3">
        <input type="password" autoComplete="new-password" className="input" placeholder={t('acc.pw.nuova')} value={p1} onChange={e => setP1(e.target.value)} />
        <input type="password" autoComplete="new-password" className="input" placeholder={t('acc.pw.ripeti')} value={p2} onChange={e => setP2(e.target.value)} />
        {errore && <p className="text-sm text-red-600">{errore}</p>}
        <button disabled={inCorso} className="btn-primary w-full">{inCorso ? '…' : t('acc.salva')}</button>
      </form>
    </Finestra>
  )
}

function DuePassaggi({ chiudi }) { // eslint-disable-line react/prop-types
  const { t } = useLingua()
  const { profile } = useAuth()
  const staff = ['admin', 'manager'].includes(profile?.role)
  const [fattori, setFattori] = useState(null)
  const [nuovo, setNuovo] = useState(null) // { id, qr, segreto }
  const [codice, setCodice] = useState(''), [errore, setErrore] = useState(''), [inCorso, setInCorso] = useState(false)
  const carica = async () => { const { data } = await supabase.auth.mfa.listFactors(); setFattori((data?.totp || []).filter(f => f.status === 'verified')) }
  useEffect(() => { carica() }, [])
  const attiva = async () => {
    setErrore('')
    const { data: lista } = await supabase.auth.mfa.listFactors()
    for (const f of (lista?.all || []).filter(f => f.status === 'unverified')) await supabase.auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Nocanty ' + new Date().toISOString().slice(0, 10) })
    if (error) return setErrore(error.message)
    setNuovo({ id: data.id, qr: data.totp.qr_code, segreto: data.totp.secret })
  }
  const conferma = async e => {
    e.preventDefault(); setInCorso(true); setErrore('')
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: nuovo.id, code: codice.replace(/\s/g, '') })
    setInCorso(false)
    if (error) return setErrore(t('acc.2fa.errato'))
    toast.success(t('acc.2fa.attivata')); setNuovo(null); setCodice(''); carica()
  }
  const disattiva = async id => {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id })
    if (error) return setErrore(/aal2|AAL2/i.test(error.message) ? t('acc.2fa.rientra') : error.message)
    toast.success(t('acc.2fa.disattivata')); carica()
  }
  return (
    <Finestra titolo={t('acc.2fa')} chiudi={chiudi}>
      <p className="mb-4 text-sm text-gray-600">{t('acc.2fa.spiega')}</p>
      {fattori === null ? <p className="text-sm text-gray-400">…</p> : fattori.length > 0 && !nuovo ? (
        <div className="space-y-3">
          <p className="inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1 text-sm font-medium text-green-700"><Check className="h-4 w-4" />{t('acc.2fa.attiva')}</p>
          {staff ? <p className="text-xs text-gray-500">{t('acc.2fa.staff')}</p>
            : <button onClick={() => disattiva(fattori[0].id)} className="block text-sm text-red-600 underline">{t('acc.2fa.togli')}</button>}
        </div>
      ) : !nuovo ? (
        <button onClick={attiva} className="btn-primary w-full">{t('acc.2fa.inizia')}</button>
      ) : (
        <form onSubmit={conferma} className="space-y-3">
          <p className="text-sm text-gray-700">{t('acc.2fa.passo1')}</p>
          <img src={nuovo.qr} alt="QR" className="mx-auto h-44 w-44 rounded-lg border border-gray-200 bg-white p-2" />
          <p className="text-center text-xs text-gray-500">{t('acc.2fa.codice_manuale')} <code className="select-all break-all">{nuovo.segreto}</code></p>
          <p className="text-sm text-gray-700">{t('acc.2fa.passo2')}</p>
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={8} className="input text-center tracking-[0.4em] text-lg" placeholder="123456" value={codice} onChange={e => setCodice(e.target.value)} />
          <button disabled={inCorso || codice.replace(/\s/g, '').length < 6} className="btn-primary w-full">{inCorso ? '…' : t('acc.2fa.conferma')}</button>
        </form>
      )}
      {errore && <p className="mt-3 text-sm text-red-600">{errore}</p>}
    </Finestra>
  )
}

/** Collega il proprio Telegram: si apre il bot con un codice personale, poi «Fatto» */
function AvvisiTelegram({ chiudi }) { // eslint-disable-line react/prop-types
  const [link, setLink] = useState(null)
  const [occupato, setOccupato] = useState(false)
  const chiama = async fase => {
    setOccupato(true)
    try {
      const { data, error } = await supabase.functions.invoke('mkt-telegram', { body: { azione: 'mio_telegram', fase } })
      if (error) { let m = error.message; try { m = (await error.context?.json())?.errore || m } catch { /* niente corpo */ } throw new Error(m) }
      return data
    } catch (e) { toast.error(e.message); return null } finally { setOccupato(false) }
  }
  const inizia = async () => { const d = await chiama('inizia'); if (d?.link) { setLink(d.link); window.open(d.link, '_blank', 'noopener') } }
  const verifica = async () => {
    const d = await chiama('verifica')
    if (d?.collegato) { toast.success('Telegram collegato: gli avvisi arrivano lì'); chiudi() }
    else if (d) toast.error('Non ancora: apri il bot e premi «Avvia», poi riprova')
  }
  const scollega = async () => { if (await chiama('scollega')) { toast.success('Telegram scollegato: gli avvisi tornano per email'); chiudi() } }
  return (
    <Finestra titolo="Avvisi su Telegram" chiudi={chiudi}>
      <p className="text-sm text-gray-600">Gli avvisi del marketing (contenuti da approvare, guasti) ti arrivano su Telegram invece che per email.</p>
      {!link
        ? <button disabled={occupato} onClick={inizia} className="btn-primary mt-4 w-full">Collega Telegram</button>
        : <>
            <p className="mt-4 text-sm text-gray-600">Si è aperto il bot: premi <b>Avvia</b>, poi torna qui.</p>
            <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate text-xs text-bordeaux-700 underline">{link}</a>
            <button disabled={occupato} onClick={verifica} className="btn-primary mt-4 w-full">Fatto</button>
          </>}
      <button disabled={occupato} onClick={scollega} className="btn-secondary mt-2 w-full text-sm">Scollega il mio Telegram</button>
    </Finestra>
  )
}
