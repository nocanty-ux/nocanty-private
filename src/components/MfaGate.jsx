import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'
import { useLingua } from '@/i18n'

const STAFF = ['admin', 'manager']

/**
 * Verifica in due passaggi:
 *  - chi l'ha attivata, dopo la password inserisce il codice dell'app di autenticazione;
 *  - lo staff (admin e manager) deve attivarla: finché non lo fa vede solo la schermata per attivarla.
 */
export default function MfaGate({ children }) { // eslint-disable-line react/prop-types
  const { profile } = useAuth()
  const [stato, setStato] = useState('controllo') // controllo | codice | attiva | ok
  const staff = STAFF.includes(profile?.role)
  useEffect(() => {
    let vivo = true
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (!vivo) return
      if (data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2') return setStato('codice')
      if (staff && data?.currentLevel !== 'aal2') return setStato('attiva')
      setStato('ok')
    }, () => vivo && setStato('ok'))
    return () => { vivo = false }
  }, [staff])
  if (stato === 'ok') return children
  if (stato === 'controllo') return <div className="min-h-screen bg-gray-50" />
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      {stato === 'codice' ? <Codice fatto={() => setStato('ok')} /> : <Attiva fatto={() => setStato('ok')} />}
    </div>
  )
}

function Codice({ fatto }) { // eslint-disable-line react/prop-types
  const { t } = useLingua()
  const { signOut } = useAuth()
  const [codice, setCodice] = useState(''), [errore, setErrore] = useState(''), [inCorso, setInCorso] = useState(false)
  const verifica = async e => {
    e.preventDefault(); setInCorso(true); setErrore('')
    const { data } = await supabase.auth.mfa.listFactors()
    const f = (data?.totp || []).find(x => x.status === 'verified')
    const { error } = f ? await supabase.auth.mfa.challengeAndVerify({ factorId: f.id, code: codice.replace(/\s/g, '') }) : { error: new Error('x') }
    setInCorso(false)
    if (error) return setErrore(t('acc.2fa.errato'))
    fatto()
  }
  return (
    <form onSubmit={verifica} className="card w-full max-w-sm p-8 space-y-4 text-center">
      <ShieldCheck className="mx-auto h-10 w-10 text-bordeaux-700" />
      <h1 className="text-xl font-semibold text-gray-900">{t('acc.2fa')}</h1>
      <p className="text-sm text-gray-600">{t('acc.2fa.login')}</p>
      <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={8} className="input text-center tracking-[0.4em] text-lg" placeholder="123456" value={codice} onChange={e => setCodice(e.target.value)} />
      {errore && <p className="text-sm text-red-600">{errore}</p>}
      <button disabled={inCorso || codice.replace(/\s/g, '').length < 6} className="btn-primary w-full">{inCorso ? '…' : t('acc.2fa.conferma')}</button>
      <button type="button" onClick={() => signOut()} className="text-xs text-gray-500 underline">{t('acc.esci')}</button>
    </form>
  )
}

// Schermata obbligatoria per lo staff: attivare la verifica in due passaggi prima di entrare
function Attiva({ fatto }) { // eslint-disable-line react/prop-types
  const { t } = useLingua()
  const { signOut } = useAuth()
  const [nuovo, setNuovo] = useState(null)
  const [codice, setCodice] = useState(''), [errore, setErrore] = useState(''), [inCorso, setInCorso] = useState(false)
  const inizia = async () => {
    setErrore('')
    const { data: lista } = await supabase.auth.mfa.listFactors()
    for (const f of (lista?.all || []).filter(f => f.status === 'unverified')) await supabase.auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Divorzio Facile ' + new Date().toISOString().slice(0, 10) })
    if (error) return setErrore(error.message)
    setNuovo({ id: data.id, qr: data.totp.qr_code, segreto: data.totp.secret })
  }
  const conferma = async e => {
    e.preventDefault(); setInCorso(true); setErrore('')
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: nuovo.id, code: codice.replace(/\s/g, '') })
    setInCorso(false)
    if (error) return setErrore(t('acc.2fa.errato'))
    fatto()
  }
  return (
    <div className="card w-full max-w-md p-8 space-y-4">
      <ShieldCheck className="mx-auto h-10 w-10 text-bordeaux-700" />
      <h1 className="text-center text-xl font-semibold text-gray-900">{t('acc.2fa')}</h1>
      <p className="text-sm text-gray-600">{t('acc.2fa.obbligo')}</p>
      {!nuovo ? <button onClick={inizia} className="btn-primary w-full">{t('acc.2fa.inizia')}</button> : (
        <form onSubmit={conferma} className="space-y-3">
          <p className="text-sm text-gray-700">{t('acc.2fa.passo1')}</p>
          <img src={nuovo.qr} alt="QR" className="mx-auto h-44 w-44 rounded-lg border border-gray-200 bg-white p-2" />
          <p className="text-center text-xs text-gray-500">{t('acc.2fa.codice_manuale')} <code className="select-all break-all">{nuovo.segreto}</code></p>
          <p className="text-sm text-gray-700">{t('acc.2fa.passo2')}</p>
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={8} className="input text-center tracking-[0.4em] text-lg" placeholder="123456" value={codice} onChange={e => setCodice(e.target.value)} />
          <button disabled={inCorso || codice.replace(/\s/g, '').length < 6} className="btn-primary w-full">{inCorso ? '…' : t('acc.2fa.conferma')}</button>
        </form>
      )}
      {errore && <p className="text-sm text-red-600">{errore}</p>}
      <button type="button" onClick={() => signOut()} className="block w-full text-center text-xs text-gray-500 underline">{t('acc.esci')}</button>
    </div>
  )
}
